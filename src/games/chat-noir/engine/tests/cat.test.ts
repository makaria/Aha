import { describe, expect, it } from "vite-plus/test";
import {
  INF,
  buildBoardTopology,
  chooseApexCatMove,
  chooseCatMove,
  chooseCatMoveOnTopology,
  chooseDeepSearchMove,
  compute1CutField,
  compute2CutField,
  computeDisjointWitnesses,
  computeHarmonicPotential,
  computeMinVertexCut,
  computeRoi1CutField,
  computeRoi2CutField,
  computeWedgeReachability,
  createFieldWorkspace,
  evaluateCatMove,
  extractRoiWindow,
  findShortestPathChokes,
  proveForcedEscape,
} from "../cat";
import {
  computeEscapeField,
  createChatNoirGame,
  formatChatNoirShareMeta,
  fromIndex,
  getNeighborIndices,
  hexDistance,
  playTurn,
  seekStep,
  toIndex,
  traceCatThought,
  undoTurn,
} from "../index";

describe("chat-noir cat solver and enclosed survival mode", () => {
  it("ends the game immediately with win as soon as the cat has no path to the border", () => {
    const rows = 7;
    const cols = 7;
    const blocked = new Uint8Array(rows * cols);
    const cat = { x: 3, y: 3 };

    // Leave just 1 gap in the distance-2 ring around the cat.
    let gap: { x: number; y: number } | null = null;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (hexDistance(cat, { x, y }) === 2) {
          if (!gap) {
            gap = { x, y };
          } else {
            blocked[toIndex(x, y, cols)] = 1;
          }
        }
      }
    }

    const base = createChatNoirGame({ rows, cols, difficulty: "hard", seed: 12345 });
    const almostTrapped = {
      ...base,
      cat,
      initialBlocked: blocked.slice(),
      blocked: blocked.slice(),
      moves: [],
      cursor: 0,
      history: [],
    };

    // Sealing the final gap immediately ends the game even though inner cells remain open.
    const won = playTurn(almostTrapped, gap!.x, gap!.y);
    expect(won.status).toBe("win");
    expect(won.cat).toEqual(cat);
  });

  it("runs hard AI and O(1) seekStep/undoTurn quickly even on a 100x100 board", () => {
    let state = createChatNoirGame({ rows: 100, cols: 100, difficulty: "hard", seed: 123456 });
    const start = performance.now();
    state = playTurn(state, 50, 49);
    const turnMs = performance.now() - start;

    expect(state.moves).toHaveLength(1);
    expect(turnMs).toBeLessThan(process.env.CI ? 1000 : 300);

    // Play a second turn, then verify scrubbing & undo do not re-run AI.
    const nextTarget = getNeighborIndices(toIndex(state.cat.x, state.cat.y, 100), 100, 100).find(
      (idx) => state.blocked[idx] === 0,
    )!;
    const coord = fromIndex(nextTarget, 100);
    state = playTurn(state, coord.x, coord.y);

    const scrubStart = performance.now();
    const s1 = seekStep(state, 1);
    const s2 = seekStep(s1, 2);
    const undone = undoTurn(s2);
    const scrubMs = performance.now() - scrubStart;

    expect(s1.cursor).toBe(1);
    expect(s2.cursor).toBe(2);
    expect(undone.cursor).toBe(1);
    expect(scrubMs).toBeLessThan(process.env.CI ? 100 : 25);
  });

  it("traces BFS layers and candidate evaluations in traceCatThought", () => {
    const state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "hard", seed: 424242 });
    const trace = traceCatThought(
      state.cat,
      state.rows,
      state.cols,
      state.blocked,
      "hard",
      state.seed,
      0,
    );

    expect(trace.bfsLayers.length).toBeGreaterThanOrEqual(2);
    expect(trace.bfsLayers[0].length).toBeGreaterThan(0);
    expect(trace.candidates.length).toBe(6);
    expect(trace.chosenMove).not.toBeNull();
    expect(trace.candidates.filter((c) => c.chosen)).toHaveLength(1);
    expect(trace.thoughtSteps).toHaveLength(3);
  });

  it("keeps Hard move and Cat's Mind trace in exact parity", () => {
    for (const seed of [101, 202]) {
      const state = createChatNoirGame({ rows: 9, cols: 9, difficulty: "hard", seed });
      const move = chooseCatMove(
        state.cat,
        state.rows,
        state.cols,
        state.blocked,
        "hard",
        state.seed,
        0,
      );
      const evaluation = evaluateCatMove(
        state.cat,
        state.rows,
        state.cols,
        state.blocked,
        "hard",
        state.seed,
        0,
      );
      const trace = traceCatThought(
        state.cat,
        state.rows,
        state.cols,
        state.blocked,
        "hard",
        state.seed,
        0,
      );

      expect(trace.chosenMove).toBe(move);
      expect(evaluation.chosenMove).toBe(move);
      const chosenCandidate = trace.candidates.find((c) => c.chosen);
      expect(chosenCandidate).toBeDefined();
    }
  });

  it("Hard AI advances toward the border instead of ping-ponging (regression: s=190186)", () => {
    let state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "hard", seed: 190186 });
    // Placing unrelated top-row walls repeatedly should let Hard AI escape cleanly.
    for (let x = 0; x < state.cols && state.status === "playing"; x++) {
      const idx = toIndex(x, 0, state.cols);
      if (state.blocked[idx] === 0 && !(state.cat.x === x && state.cat.y === 0)) {
        state = playTurn(state, x, 0);
      }
    }
    expect(state.status).toBe("lose");

    const meta = formatChatNoirShareMeta(state);
    expect(meta.title).toContain("Neko ran free");
    expect(meta.title).toContain("Hard");

    const freshMeta = formatChatNoirShareMeta(
      createChatNoirGame({ difficulty: "easy", seed: 100001 }),
    );
    expect(freshMeta.title).toContain("Easy");
    expect(freshMeta.title).toContain("New Game");
  });

  it("computeMinVertexCut extracts a complete separating cut on open and bottleneck boards", () => {
    const rows = 7;
    const cols = 7;
    const cat = { x: 3, y: 3 };
    const blocked = new Uint8Array(rows * cols);
    const cut = computeMinVertexCut(cat, rows, cols, blocked);

    expect(cut.size).toBe(6);
    expect(cut.cutCells).toHaveLength(6);

    const testBlocked = blocked.slice();
    for (const idx of cut.cutCells) testBlocked[idx] = 1;
    const field = computeEscapeField(rows, cols, testBlocked);
    expect(field.dist[toIndex(cat.x, cat.y, cols)]).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("chat-noir cat solver: 2-cut fields and deep search", () => {
  it("computes linear 2-cut escape field accurately on an open 9x9 board", () => {
    const topo = buildBoardTopology(9, 9);
    const blocked = new Uint8Array(topo.size);
    const ws = createFieldWorkspace(topo.size);

    const f1 = compute1CutField(topo, blocked, ws);
    const f2 = compute2CutField(topo, blocked, ws);

    const center = toIndex(4, 4, 9);
    expect(f1.dist[center]).toBe(4);
    expect(f2.v2[center]).toBe(4);

    // Every open border cell has v2 === 0
    for (let i = 0; i < topo.size; i++) {
      if (topo.isBorder[i] === 1) {
        expect(f2.v2[i]).toBe(0);
      }
    }

    // Blocking a single interior cell leaving a single-exit corridor sets v2 to INF inside it
    const deadEnd = new Uint8Array(topo.size);
    const target = toIndex(4, 4, 9);
    let kept = -1;
    const base = target * 6;
    for (let k = 0; k < topo.neighborCount[target]; k++) {
      const nb = topo.neighbors[base + k];
      if (kept === -1) kept = nb;
      else deadEnd[nb] = 1;
    }
    const deadF2 = compute2CutField(topo, deadEnd, ws);
    expect(deadF2.v2[target]).toBe(INF);
    expect(deadF2.firstMin[target]).toBeLessThan(INF);
  });

  it("runs Hard iterative-deepening Alpha-Beta with trace and supports full gameplay", () => {
    const state = createChatNoirGame({ rows: 9, cols: 9, difficulty: "hard", seed: 319_944 });
    const topo = buildBoardTopology(9, 9);
    const catIdx = toIndex(state.cat.x, state.cat.y, 9);

    const res = chooseDeepSearchMove(topo, state.blocked, catIdx, { nodeBudget: 6_000 });
    expect(res.move).toBeGreaterThanOrEqual(0);
    expect(res.trace).toBeDefined();
    expect(res.trace!.completedDepth).toBeGreaterThanOrEqual(3);
    expect(res.trace!.nodesVisited).toBeGreaterThan(0);

    const next = playTurn(state, 0, 0);
    expect(next.moves).toHaveLength(1);

    const thought = traceCatThought(
      state.cat,
      state.rows,
      state.cols,
      state.blocked,
      "hard",
      state.seed,
      0,
    );
    expect(thought.chosenMove).not.toBeNull();
    expect(thought.thoughtSteps).toHaveLength(3);

    const unified = chooseCatMoveOnTopology(topo, state.blocked, catIdx, {
      difficulty: "hard",
      seed: 319_944,
      turn: 0,
    });
    expect(unified.move).toBeGreaterThanOrEqual(0);
  });

  it("finds 1-cut mandatory choke cells beyond depth 3 (findShortestPathChokes)", () => {
    const topo = buildBoardTopology(11, 11);
    const blocked = new Uint8Array(topo.size);
    const ws = createFieldWorkspace(topo.size);
    // Funnel the cat through a single mandatory choke at (2, 5)
    for (let y = 0; y < 11; y++) {
      if (y !== 5) blocked[toIndex(2, y, 11)] = 1;
    }
    const f1 = compute1CutField(topo, blocked, ws);
    const start = toIndex(7, 5, 11);
    const choke = toIndex(2, 5, 11);
    // Only test when distance to border goes through (2,5)
    for (let x = 3; x < 11; x++) {
      blocked[toIndex(x, 0, 11)] = 1;
      blocked[toIndex(x, 10, 11)] = 1;
    }
    for (let y = 0; y < 11; y++) {
      blocked[toIndex(10, y, 11)] = 1;
    }
    const f1Sealed = compute1CutField(topo, blocked, ws);
    const chokes = findShortestPathChokes(topo, blocked, start, f1Sealed, ws, 6);
    expect(f1.dist[start]).toBeLessThan(INF);
    expect(chokes).toContain(choke);
  });

  it("computes open-wedge reachability favoring unblocked sectors", () => {
    const topo = buildBoardTopology(13, 13);
    const openBlocked = new Uint8Array(topo.size);
    const crowdedBlocked = new Uint8Array(topo.size);
    for (let x = 0; x < 13; x++) {
      crowdedBlocked[toIndex(x, 0, 13)] = 1;
      crowdedBlocked[toIndex(x, 12, 13)] = 1;
    }
    for (let y = 0; y < 13; y++) {
      crowdedBlocked[toIndex(12, y, 13)] = 1;
      if (y > 4 && y < 8) continue;
      crowdedBlocked[toIndex(0, y, 13)] = 1;
    }
    const ws = createFieldWorkspace(topo.size);
    const center = toIndex(6, 6, 13);
    const wOpen = computeWedgeReachability(
      topo,
      openBlocked,
      center,
      compute2CutField(topo, openBlocked, ws),
      ws,
    );
    const wCrowd = computeWedgeReachability(
      topo,
      crowdedBlocked,
      center,
      compute2CutField(topo, crowdedBlocked, ws),
      ws,
    );
    expect(wOpen).toBeGreaterThan(wCrowd);
  });

  it("runs Hard Alpha-Beta directly on 16x16 (no fallback) and prevents ping-pong", () => {
    let state = createChatNoirGame({ rows: 16, cols: 16, difficulty: "hard", seed: 170168 });
    const topo = buildBoardTopology(16, 16);
    for (let i = 0; i < 5 && state.status === "playing"; i++) {
      const openIdx = state.blocked.findIndex(
        (b, idx) => b === 0 && idx !== toIndex(state.cat.x, state.cat.y, state.cols),
      );
      state = playTurn(state, openIdx % state.cols, Math.floor(openIdx / state.cols));
    }
    const catIdx = toIndex(state.cat.x, state.cat.y, 16);
    const res = chooseDeepSearchMove(topo, state.blocked, catIdx, { nodeBudget: 8_000 });
    expect(res.move).toBeGreaterThanOrEqual(0);
    if (res.trace) {
      expect(res.trace.usedRoiWindow).toBe(false);
      expect(res.trace.completedDepth).toBeGreaterThanOrEqual(3);
    } else {
      expect(["immediate_win", "fork_win", "trapped"]).toContain(res.mode);
    }

    // Check no immediate 2-cycle (A -> B -> A) at the tail of the replay.
    const h = state.history;
    if (h.length >= 3) {
      const last = h[h.length - 1];
      const prev = h[h.length - 2];
      const twoBack = h[h.length - 3];
      const isPingPong =
        last.catAfter !== null &&
        prev.catAfter !== null &&
        twoBack.catAfter !== null &&
        last.catAfter.x === twoBack.catBefore.x &&
        last.catAfter.y === twoBack.catBefore.y &&
        prev.catAfter.x === last.catBefore.x &&
        prev.catAfter.y === last.catBefore.y;
      expect(isPingPong).toBe(false);
    }
  });

  it("uses sound ROI windowing on 25x25 and 100x100 boards with fast latency", () => {
    for (const size of [25, 100]) {
      const topo = buildBoardTopology(size, size);
      const blocked = new Uint8Array(topo.size);
      const cat = toIndex(Math.floor(size / 2), Math.floor(size / 2), size);

      const roi = extractRoiWindow(topo, blocked, cat, 8);
      expect(roi.topo.size).toBeLessThanOrEqual(17 * 17);
      const ws = createFieldWorkspace(roi.topo.size);
      const rf1 = computeRoi1CutField(roi, roi.blocked, ws);
      const rf2 = computeRoi2CutField(roi, roi.blocked, ws);
      expect(rf1.dist[roi.cat]).toBeLessThan(INF);
      expect(rf2.v2[roi.cat]).toBeLessThan(INF);

      const t0 = performance.now();
      const res = chooseDeepSearchMove(topo, blocked, cat, { nodeBudget: 6_000 });
      const ms = performance.now() - t0;
      expect(res.move).toBeGreaterThanOrEqual(0);
      expect(res.trace?.usedRoiWindow).toBe(true);
      expect(res.trace?.nodesVisited ?? Infinity).toBeLessThanOrEqual(6_001);
      expect(ms).toBeLessThan(process.env.CI ? 1000 : 250);
    }
  });
});

describe("chat-noir Apex Cat (Hard tier)", () => {
  it("finds disjoint escape witnesses and proves forced escape on an open 7x7 board", () => {
    const topo = buildBoardTopology(7, 7);
    const blocked = new Uint8Array(topo.size);
    const cat = toIndex(3, 3, 7);

    const witnesses = computeDisjointWitnesses(topo, blocked);
    let neighborHasWitness = false;
    for (let k = 0; k < topo.neighborCount[cat]; k++) {
      const nb = topo.neighbors[cat * 6 + k];
      if (witnesses.tier[nb] < 99) neighborHasWitness = true;
    }
    expect(neighborHasWitness).toBe(true);

    const proof = proveForcedEscape(topo, blocked, cat, 2500, 5);
    expect(proof.proven).toBe(true);
    expect(proof.winningMove).toBeGreaterThanOrEqual(0);

    const res = chooseApexCatMove(topo, blocked, cat, {
      proofNodeBudget: 2000,
      pvsNodeBudget: 4000,
      maxDepth: 5,
    });
    expect(res.move).toBe(proof.winningMove);
    expect(["witness", "proof"]).toContain(res.apexTrace.stage);
  });

  it("computes harmonic potential with open border at 1 and walls at 0", () => {
    const topo = buildBoardTopology(9, 9);
    const blocked = new Uint8Array(topo.size);
    const wall = toIndex(4, 4, 9);
    blocked[wall] = 1;
    const ws = createFieldWorkspace(topo.size);
    const f1 = compute1CutField(topo, blocked, ws);
    const phi = computeHarmonicPotential(topo, blocked, f1, new Float32Array(topo.size), 16);

    expect(phi[toIndex(0, 0, 9)]).toBeCloseTo(1, 5);
    expect(phi[wall]).toBe(0);
    expect(phi[toIndex(4, 3, 9)]).toBeGreaterThan(0);
  });

  it("routes Hard moves through Apex Cat with a trace", () => {
    const topo = buildBoardTopology(7, 7);
    const blocked = new Uint8Array(topo.size);
    const cat = toIndex(3, 3, 7);
    const res = chooseCatMoveOnTopology(topo, blocked, cat, { difficulty: "hard" });
    expect(res.move).toBeGreaterThanOrEqual(0);
    expect(res.trace).toBeDefined();
  });
});
