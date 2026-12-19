import {
  type BoardTopology,
  type FieldWorkspace,
  INF,
  collectThreatCells,
  compute1CutField,
  compute2CutField,
  createFieldWorkspace,
} from "./field2cut";
import {
  type CatMoveOptions,
  type Difficulty,
  chooseCatMoveOnTopology,
  chooseMinimaxMove,
  evaluateCatState,
} from "./strategies";

export type BlockerPolicy = "casual" | "strong";
/** Cat policy used inside simulations; "minimax" is the fast 2-ply pre-screen cat. */
export type SimulationCatPolicy = Difficulty | "minimax";

export interface BlockerContext {
  readonly getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  readonly maxCandidates?: number;
}

export interface SimulationResult {
  readonly blockerWon: boolean;
  readonly turns: number;
  readonly blockerMoves: number[];
}

/** Converts odd-r offset coordinates to cube hex distance. */
export function hexDistance(cols: number, a: number, b: number): number {
  const ar = Math.floor(a / cols);
  const ac = a - ar * cols;
  const br = Math.floor(b / cols);
  const bc = b - br * cols;

  const aq = ac - ((ar - (ar & 1)) >> 1);
  const bq = bc - ((br - (br & 1)) >> 1);
  const dq = aq - bq;
  const dr = ar - br;
  const ds = -dq - dr;

  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

function computeWallSynergy(topo: BoardTopology, blocked: Uint8Array, cell: number): number {
  const { neighbors, neighborCount, isBorder } = topo;
  let adjWalls = 0;
  let ring2Walls = 0;
  const base = cell * 6;
  const cnt = neighborCount[cell];

  for (let k = 0; k < cnt; k++) {
    const nb = neighbors[base + k];
    if (blocked[nb] !== 0) {
      adjWalls++;
    } else {
      const nbBase = nb * 6;
      const nbCnt = neighborCount[nb];
      for (let j = 0; j < nbCnt; j++) {
        const nb2 = neighbors[nbBase + j];
        if (nb2 !== cell && blocked[nb2] !== 0) {
          ring2Walls++;
          break;
        }
      }
    }
  }

  let synergy = 0;
  if (adjWalls === 1 || adjWalls === 2) synergy += 2.2;
  else if (adjWalls >= 3) synergy += 0.5;
  synergy += Math.min(ring2Walls, 3) * 1.4;
  if (isBorder[cell] === 1) synergy += 0.6;
  return synergy;
}

/** Casual baseline blocker: greedy 1-Cut close-in blocking. */
export function chooseCasualBlockerMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
): number {
  const f1 = compute1CutField(topo, blocked, ws);
  if (f1.dist[cat] === INF) return -1;

  const base = cat * 6;
  const cnt = topo.neighborCount[cat];
  let bestCell = -1;
  let bestScore = -Infinity;

  for (let k = 0; k < cnt; k++) {
    const nb = topo.neighbors[base + k];
    if (blocked[nb] !== 0) continue;
    const d = f1.dist[nb];
    if (d === INF) continue;
    const score = (30 - d) * 100 + Math.min(f1.routes[nb], 50);
    if (score > bestScore) {
      bestScore = score;
      bestCell = nb;
    }
  }

  if (bestCell !== -1) return bestCell;

  for (let i = 0; i < topo.size; i++) {
    if (i !== cat && blocked[i] === 0 && f1.dist[i] < INF) {
      return i;
    }
  }
  return -1;
}

/** Collects and ranks StrongBlocker candidate cells by 2-ply anti-escape effectiveness. */
export function rankStrongBlockerMoves(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  evalWs: FieldWorkspace,
  ctx: BlockerContext = {},
): number[] {
  const f1 = compute1CutField(topo, blocked, ws);
  if (f1.dist[cat] === INF) return [];

  const f2 = compute2CutField(topo, blocked, ws);
  const cutCells = ctx.getMinCutCells ? ctx.getMinCutCells(cat, blocked) : undefined;

  if (cutCells && cutCells.length === 1 && blocked[cutCells[0]] === 0 && cutCells[0] !== cat) {
    return [cutCells[0]];
  }

  const catBase = cat * 6;
  const catCnt = topo.neighborCount[cat];
  let borderOpenCount = 0;
  let singleBorder = -1;
  for (let k = 0; k < catCnt; k++) {
    const nb = topo.neighbors[catBase + k];
    if (blocked[nb] === 0 && topo.isBorder[nb] === 1) {
      borderOpenCount++;
      singleBorder = nb;
    }
  }
  if (borderOpenCount === 1) {
    return [singleBorder];
  }

  const maxCands = ctx.maxCandidates ?? 18;
  const baseCands = collectThreatCells(
    topo,
    blocked,
    cat,
    f1,
    f2,
    ws,
    3,
    Math.min(12, maxCands),
    cutCells,
  );

  const candSet = new Set<number>(baseCands);
  const { cols, rows, size } = topo;
  const maxBridgeDist = Math.min(rows, cols) >= 11 ? 4 : 3;
  const bridgeCells: Array<{ cell: number; priority: number }> = [];
  const catV2 = f2.v2[cat];

  for (let i = 0; i < size; i++) {
    if (i === cat || blocked[i] !== 0 || candSet.has(i)) continue;
    if (f1.dist[i] === INF) continue;

    const hd = hexDistance(cols, cat, i);
    if (hd < 2 || hd > maxBridgeDist) continue;

    const syn = computeWallSynergy(topo, blocked, i);
    if (syn < 1.4 && f2.v2[i] >= catV2) continue;

    const vBonus = f2.v2[i] < INF ? (20 - Math.min(f2.v2[i], 20)) * 8 : 0;
    const distBonus = hd === 2 ? 12 : hd === 3 ? 6 : 3;
    bridgeCells.push({
      cell: i,
      priority: syn * 25 + vBonus + distBonus,
    });
  }

  bridgeCells.sort((a, b) => b.priority - a.priority);
  for (let i = 0; i < bridgeCells.length && candSet.size < maxCands; i++) {
    candSet.add(bridgeCells[i].cell);
  }

  const scored: Array<{ cell: number; score: number }> = [];

  for (const bCell of candSet) {
    blocked[bCell] = 1;
    const rf1 = compute1CutField(topo, blocked, evalWs);

    if (rf1.dist[cat] === INF) {
      blocked[bCell] = 0;
      return [bCell];
    }

    const rf2 = compute2CutField(topo, blocked, evalWs);

    let catBestReply = -Infinity;
    for (let k = 0; k < catCnt; k++) {
      const m = topo.neighbors[catBase + k];
      if (blocked[m] !== 0) continue;
      const replyScore =
        topo.isBorder[m] === 1 ? 1e9 : evaluateCatState(topo, blocked, m, rf1, rf2, evalWs);
      if (replyScore > catBestReply) {
        catBestReply = replyScore;
      }
    }

    const synergy = computeWallSynergy(topo, blocked, bCell);
    blocked[bCell] = 0;

    const blockerScore = -catBestReply + synergy * 35;
    scored.push({ cell: bCell, score: blockerScore });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.cell);
}

/** Strong baseline blocker single-step move selection. */
export function chooseStrongBlockerMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  evalWs: FieldWorkspace,
  ctx: BlockerContext = {},
): number {
  const ranked = rankStrongBlockerMoves(topo, blocked, cat, ws, evalWs, ctx);
  return ranked.length > 0 ? ranked[0] : -1;
}

/** Simulates a complete Trap-mode game between a blocker policy and a Cat AI. */
export function simulateTrapGame(
  topo: BoardTopology,
  initialBlocked: Uint8Array,
  startCat: number,
  blockerPolicy: BlockerPolicy,
  catDifficulty: SimulationCatPolicy,
  options: {
    seed?: number;
    forcedFirstBlock?: number;
    maxTurns?: number;
    nodeBudget?: number;
    getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  } = {},
): SimulationResult {
  const blocked = new Uint8Array(initialBlocked);
  const ws = createFieldWorkspace(topo.size);
  const evalWs = createFieldWorkspace(topo.size);

  let cat = startCat;
  const maxTurns = options.maxTurns ?? topo.size;
  const blockerMoves: number[] = [];

  for (let turn = 0; turn < maxTurns; turn++) {
    let blockCell: number;
    if (turn === 0 && options.forcedFirstBlock !== undefined) {
      blockCell = options.forcedFirstBlock;
    } else if (blockerPolicy === "casual") {
      blockCell = chooseCasualBlockerMove(topo, blocked, cat, ws);
    } else {
      blockCell = chooseStrongBlockerMove(topo, blocked, cat, ws, evalWs, {
        getMinCutCells: options.getMinCutCells,
      });
    }

    if (blockCell < 0 || blockCell === cat || blocked[blockCell] !== 0) {
      const checkF1 = compute1CutField(topo, blocked, ws);
      return {
        blockerWon: checkF1.dist[cat] === INF,
        turns: turn,
        blockerMoves,
      };
    }

    blocked[blockCell] = 1;
    blockerMoves.push(blockCell);

    const postBlockF1 = compute1CutField(topo, blocked, ws);
    if (postBlockF1.dist[cat] === INF) {
      return {
        blockerWon: true,
        turns: turn + 1,
        blockerMoves,
      };
    }

    const catRes =
      catDifficulty === "minimax"
        ? chooseMinimaxMove(topo, blocked, cat, ws, options.getMinCutCells)
        : chooseCatMoveOnTopology(topo, blocked, cat, {
            difficulty: catDifficulty,
            seed: options.seed ?? 0,
            turn,
            nodeBudget: options.nodeBudget,
            getMinCutCells: options.getMinCutCells,
          } satisfies CatMoveOptions);

    if (catRes.move < 0) {
      return {
        blockerWon: true,
        turns: turn + 1,
        blockerMoves,
      };
    }

    cat = catRes.move;

    if (topo.isBorder[cat] === 1) {
      return {
        blockerWon: false,
        turns: turn + 1,
        blockerMoves,
      };
    }
  }

  return { blockerWon: false, turns: maxTurns, blockerMoves };
}

/** Constructive solvability check with optional Top-K opening branch exploration. */
export function verifyStrongBlockerWin(
  topo: BoardTopology,
  initialBlocked: Uint8Array,
  startCat: number,
  catDifficulty: SimulationCatPolicy,
  options: {
    seed?: number;
    topKOpening?: number;
    nodeBudget?: number;
    getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  } = {},
): SimulationResult {
  const topK = options.topKOpening ?? 1;
  if (topK <= 1) {
    return simulateTrapGame(topo, initialBlocked, startCat, "strong", catDifficulty, options);
  }

  const ws = createFieldWorkspace(topo.size);
  const evalWs = createFieldWorkspace(topo.size);
  const openings = rankStrongBlockerMoves(topo, initialBlocked, startCat, ws, evalWs, {
    getMinCutCells: options.getMinCutCells,
  });

  const limit = Math.min(topK, openings.length);
  let lastRes: SimulationResult = { blockerWon: false, turns: 0, blockerMoves: [] };

  for (let i = 0; i < limit; i++) {
    const res = simulateTrapGame(topo, initialBlocked, startCat, "strong", catDifficulty, {
      ...options,
      forcedFirstBlock: openings[i],
    });
    if (res.blockerWon) return res;
    lastRes = res;
  }

  return lastRes;
}
