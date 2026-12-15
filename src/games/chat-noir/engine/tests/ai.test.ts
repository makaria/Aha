import { describe, expect, it } from "vite-plus/test";
import {
  chooseCatMove,
  computeEscapeField,
  computeMinVertexCut,
  createChatNoirGame,
  evaluateCatMove,
  formatChatNoirShareMeta,
  fromIndex,
  gameFromSearch,
  getNeighborIndices,
  hexDistance,
  playTurn,
  seekStep,
  toIndex,
  traceCatThought,
  undoTurn,
} from "../index";

describe("chat-noir AI and enclosed survival mode", () => {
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
    expect(turnMs).toBeLessThan(150);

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
    expect(scrubMs).toBeLessThan(10);
  });

  it("traces BFS layers, candidate evaluations, and Hard counter-blocks in traceCatThought", () => {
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
    expect(trace.candidates[0].worstCounterBlockIdx).toBeDefined();
    expect(trace.thoughtSteps).toHaveLength(3);
  });

  it("keeps Hard minimax move and Cat's Mind counter-block trace in exact parity", () => {
    for (const seed of [101, 202, 303, 404, 505]) {
      const state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "hard", seed });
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
        undefined,
        { collectTrace: true },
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
      const report = evaluation.minimaxReports?.get(chosenCandidate!.cellIdx);
      expect(chosenCandidate?.worstCounterBlockIdx).toBe(report?.worstCounterBlockIdx);
    }
  });

  it("Hard AI advances toward the border instead of ping-ponging (regression: s=190186)", () => {
    const state = gameFromSearch({ d: "hard", s: 190186, m: "EWlcaiMeDwUEBgc" });
    // With unrelated top-row walls placed, Hard AI should escape rather than oscillating 6,7 <-> 7,8.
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
