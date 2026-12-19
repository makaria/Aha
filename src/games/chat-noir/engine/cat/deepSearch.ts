import {
  type BoardTopology,
  type EscapeField1Cut,
  type EscapeField2Cut,
  type FieldWorkspace,
  INF,
  type RoiContext,
  collectThreatCells,
  compute1CutField,
  compute2CutField,
  computeRoi1CutField,
  computeRoi2CutField,
  createFieldWorkspace,
  extractRoiWindow,
} from "./field2cut";
import { type CatMoveResult, chooseSwindleMove, evaluateCatState } from "./strategies";

/** <= 18x18 (324 cells) runs full-board search; > 324 uses sound R=8 ROI windowing. */
export const DEEP_SEARCH_FULL_MAX_CELLS = 324;
export const DEEP_SEARCH_MAX_CELLS = DEEP_SEARCH_FULL_MAX_CELLS;
export const DEEP_SEARCH_ROI_RADIUS = 8;
export const DEFAULT_DEEP_SEARCH_NODE_BUDGET = 12_000;

const WIN_SCORE = 1_000_000_000;
const WIN_THRESHOLD = 400_000_000;

const TT_BITS = 15; // 32,768 entries
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;

const FLAG_EXACT = 1;
const FLAG_LOWER = 2;
const FLAG_UPPER = 3;

export interface DeepSearchOptions {
  readonly nodeBudget?: number;
  readonly maxDepth?: 3 | 5 | 7;
  readonly prevCat?: number;
  readonly getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
}

export interface DeepSearchRootEval {
  readonly move: number;
  readonly score: number;
}

export interface DeepSearchTrace {
  readonly completedDepth: number;
  readonly nodesVisited: number;
  readonly ttHits: number;
  readonly usedRoiWindow: boolean;
  readonly rootEvals: readonly DeepSearchRootEval[];
}

interface ZobristTable {
  readonly size: number;
  readonly wallHi: Uint32Array;
  readonly wallLo: Uint32Array;
  readonly catHi: Uint32Array;
  readonly catLo: Uint32Array;
  readonly turnHi: number;
  readonly turnLo: number;
}

class TranspositionTable {
  readonly keyHi = new Uint32Array(TT_SIZE);
  readonly keyLo = new Uint32Array(TT_SIZE);
  readonly score = new Float64Array(TT_SIZE);
  readonly depth = new Int8Array(TT_SIZE);
  readonly flag = new Uint8Array(TT_SIZE);
  readonly bestMove = new Int16Array(TT_SIZE);
  readonly gen = new Uint16Array(TT_SIZE);
  currentGen = 1;

  nextGeneration(): void {
    this.currentGen = (this.currentGen + 1) & 0xffff;
    if (this.currentGen === 0) {
      this.gen.fill(0);
      this.currentGen = 1;
    }
  }
}

const zobristCache = new Map<number, ZobristTable>();
const sharedTT = new TranspositionTable();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

function getZobristTable(size: number): ZobristTable {
  const cached = zobristCache.get(size);
  if (cached) return cached;

  const nextU32 = mulberry32(0x51a7_c0de ^ size);
  const wallHi = new Uint32Array(size);
  const wallLo = new Uint32Array(size);
  const catHi = new Uint32Array(size);
  const catLo = new Uint32Array(size);

  for (let i = 0; i < size; i++) {
    wallHi[i] = nextU32();
    wallLo[i] = nextU32();
    catHi[i] = nextU32();
    catLo[i] = nextU32();
  }

  const table: ZobristTable = {
    size,
    wallHi,
    wallLo,
    catHi,
    catLo,
    turnHi: nextU32(),
    turnLo: nextU32(),
  };
  zobristCache.set(size, table);
  return table;
}

function toTTScore(score: number, ply: number): number {
  if (score > WIN_THRESHOLD) return score + ply;
  if (score < -WIN_THRESHOLD) return score - ply;
  return score;
}

function fromTTScore(score: number, ply: number): number {
  if (score > WIN_THRESHOLD) return score - ply;
  if (score < -WIN_THRESHOLD) return score + ply;
  return score;
}

class BudgetExceededError extends Error {
  constructor() {
    super("DEEP_SEARCH_BUDGET_EXCEEDED");
  }
}

/** Shared Alpha-Beta kernel driving both full-board and ROI window modes. */
function runDeepSearch(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  roi: RoiContext | null,
  options: DeepSearchOptions,
  localPrevCat: number,
): CatMoveResult {
  const computeF1 = (ws: FieldWorkspace): EscapeField1Cut =>
    roi ? computeRoi1CutField(roi, blocked, ws) : compute1CutField(topo, blocked, ws);

  const computeF2 = (ws: FieldWorkspace): EscapeField2Cut =>
    roi ? computeRoi2CutField(roi, blocked, ws) : compute2CutField(topo, blocked, ws);

  const rootMoves: number[] = [];
  const base = cat * 6;
  const cnt = topo.neighborCount[cat];
  for (let k = 0; k < cnt; k++) {
    const nb = topo.neighbors[base + k];
    if (blocked[nb] === 0) rootMoves.push(nb);
  }
  if (rootMoves.length === 0) return { move: -1, mode: "trapped" };

  const targetMaxDepth = options.maxDepth ?? 7;
  const depthWs: FieldWorkspace[] = Array.from({ length: targetMaxDepth + 3 }, () =>
    createFieldWorkspace(topo.size),
  );

  const rootF1 = computeF1(depthWs[0]);
  const rootF2 = computeF2(depthWs[0]);

  for (let i = 0; i < rootMoves.length; i++) {
    if (topo.isBorder[rootMoves[i]] === 1) {
      return { move: rootMoves[i], mode: "immediate_win" };
    }
  }
  for (let i = 0; i < rootMoves.length; i++) {
    if (rootF2.v2[rootMoves[i]] === 1) {
      return { move: rootMoves[i], mode: "fork_win" };
    }
  }

  rootMoves.sort((a, b) => {
    const dv = rootF2.v2[a] - rootF2.v2[b];
    if (dv !== 0) return dv;
    const dd = rootF1.dist[a] - rootF1.dist[b];
    if (dd !== 0) return dd;
    return rootF1.routes[b] - rootF1.routes[a];
  });

  const zob = getZobristTable(topo.size);
  let hashHi = zob.catHi[cat];
  let hashLo = zob.catLo[cat];
  for (let i = 0; i < topo.size; i++) {
    if (blocked[i] !== 0) {
      hashHi = (hashHi ^ zob.wallHi[i]) >>> 0;
      hashLo = (hashLo ^ zob.wallLo[i]) >>> 0;
    }
  }

  const nodeBudget = options.nodeBudget ?? DEFAULT_DEEP_SEARCH_NODE_BUDGET;
  const depths: number[] = [];
  for (let d = 3; d <= targetMaxDepth; d += 2) depths.push(d);

  sharedTT.nextGeneration();
  const tt = sharedTT;
  const gen = tt.currentGen;

  const minCutFn = roi ? undefined : options.getMinCutCells;

  let nodesVisited = 0;
  let ttHits = 0;

  const alphaBeta = (
    curCat: number,
    isCatTurn: boolean,
    pliesLeft: number,
    ply: number,
    alpha: number,
    beta: number,
    hHi: number,
    hLo: number,
    curF1: EscapeField1Cut,
    curF2: EscapeField2Cut,
  ): number => {
    nodesVisited++;
    if (nodesVisited > nodeBudget) {
      throw new BudgetExceededError();
    }

    const alphaOrig = alpha;
    const ttIdx = hLo & TT_MASK;
    let ttBestMove = -1;

    if (tt.gen[ttIdx] === gen && tt.keyHi[ttIdx] === hHi && tt.keyLo[ttIdx] === hLo) {
      ttBestMove = tt.bestMove[ttIdx];
      if (tt.depth[ttIdx] >= pliesLeft) {
        ttHits++;
        const cachedScore = fromTTScore(tt.score[ttIdx], ply);
        const f = tt.flag[ttIdx];
        if (f === FLAG_EXACT) return cachedScore;
        if (f === FLAG_LOWER && cachedScore > alpha) alpha = cachedScore;
        else if (f === FLAG_UPPER && cachedScore < beta) beta = cachedScore;
        if (alpha >= beta) return cachedScore;
      }
    }

    if (topo.isBorder[curCat] === 1) return WIN_SCORE - ply;
    if (curF1.dist[curCat] === INF) return -WIN_SCORE + ply;
    if (!isCatTurn && curF2.v2[curCat] === 1) return WIN_SCORE - (ply + 1);

    const localWs = depthWs[ply];

    if (pliesLeft <= 0) {
      return evaluateCatState(topo, blocked, curCat, curF1, curF2, localWs);
    }

    let bestMove = -1;

    if (isCatTurn) {
      // MAX node: blocked does not change, reuse parent fields directly.
      const cBase = curCat * 6;
      const cCnt = topo.neighborCount[curCat];
      const moves: number[] = [];

      for (let k = 0; k < cCnt; k++) {
        const nb = topo.neighbors[cBase + k];
        if (blocked[nb] !== 0) continue;
        if (topo.isBorder[nb] === 1) return WIN_SCORE - (ply + 1);
        if (curF2.v2[nb] === 1) return WIN_SCORE - (ply + 2);
        moves.push(nb);
      }
      if (moves.length === 0) return -WIN_SCORE + ply;

      moves.sort((a, b) => {
        if (a === ttBestMove) return -1;
        if (b === ttBestMove) return 1;
        const dv = curF2.v2[a] - curF2.v2[b];
        if (dv !== 0) return dv;
        const dd = curF1.dist[a] - curF1.dist[b];
        if (dd !== 0) return dd;
        return curF1.routes[b] - curF1.routes[a];
      });

      let bestVal = -Infinity;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const nextHi = (hHi ^ zob.catHi[curCat] ^ zob.catHi[m] ^ zob.turnHi) >>> 0;
        const nextLo = (hLo ^ zob.catLo[curCat] ^ zob.catLo[m] ^ zob.turnLo) >>> 0;

        const val = alphaBeta(
          m,
          false,
          pliesLeft - 1,
          ply + 1,
          alpha,
          beta,
          nextHi,
          nextLo,
          curF1,
          curF2,
        );
        if (val > bestVal) {
          bestVal = val;
          bestMove = m;
        }
        if (bestVal > alpha) alpha = bestVal;
        if (alpha >= beta) break;
      }

      tt.gen[ttIdx] = gen;
      tt.keyHi[ttIdx] = hHi;
      tt.keyLo[ttIdx] = hLo;
      tt.depth[ttIdx] = pliesLeft;
      tt.score[ttIdx] = toTTScore(bestVal, ply);
      tt.bestMove[ttIdx] = bestMove;
      tt.flag[ttIdx] =
        bestVal <= alphaOrig ? FLAG_UPPER : bestVal >= beta ? FLAG_LOWER : FLAG_EXACT;

      return bestVal;
    } else {
      // MIN node: recompute fields into localWs after placing a wall (keeps parent curF1/curF2 intact).
      const topK = pliesLeft >= 4 ? 10 : 8;
      const cutCells = pliesLeft >= 4 && minCutFn ? minCutFn(curCat, blocked) : undefined;

      const candidates = collectThreatCells(
        topo,
        blocked,
        curCat,
        curF1,
        curF2,
        localWs,
        3,
        topK,
        cutCells,
      );

      if (
        ttBestMove >= 0 &&
        ttBestMove !== curCat &&
        blocked[ttBestMove] === 0 &&
        (topo.isRim === undefined || topo.isRim[ttBestMove] === 0)
      ) {
        const idx = candidates.indexOf(ttBestMove);
        if (idx > 0) {
          candidates.splice(idx, 1);
          candidates.unshift(ttBestMove);
        } else if (idx === -1) {
          candidates.unshift(ttBestMove);
        }
      }

      if (candidates.length === 0) {
        return evaluateCatState(topo, blocked, curCat, curF1, curF2, localWs);
      }

      let bestVal = Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const bCell = candidates[i];
        blocked[bCell] = 1;
        const nextHi = (hHi ^ zob.wallHi[bCell] ^ zob.turnHi) >>> 0;
        const nextLo = (hLo ^ zob.wallLo[bCell] ^ zob.turnLo) >>> 0;

        let val: number;
        try {
          const nextF1 = computeF1(localWs);
          if (nextF1.dist[curCat] === INF) {
            val = -WIN_SCORE + (ply + 1);
          } else {
            const nextF2 = computeF2(localWs);
            val = alphaBeta(
              curCat,
              true,
              pliesLeft - 1,
              ply + 1,
              alpha,
              beta,
              nextHi,
              nextLo,
              nextF1,
              nextF2,
            );
          }
        } finally {
          blocked[bCell] = 0;
        }

        if (val < bestVal) {
          bestVal = val;
          bestMove = bCell;
        }
        if (bestVal < beta) beta = bestVal;
        if (alpha >= beta) break;
      }

      tt.gen[ttIdx] = gen;
      tt.keyHi[ttIdx] = hHi;
      tt.keyLo[ttIdx] = hLo;
      tt.depth[ttIdx] = pliesLeft;
      tt.score[ttIdx] = toTTScore(bestVal, ply);
      tt.bestMove[ttIdx] = bestMove;
      tt.flag[ttIdx] =
        bestVal <= alphaOrig ? FLAG_UPPER : bestVal >= beta ? FLAG_LOWER : FLAG_EXACT;

      return bestVal;
    }
  };

  let bestMove = rootMoves[0];
  let bestScore = -Infinity;
  let completedDepth = 0;
  let lastRootEvals: DeepSearchRootEval[] = [];
  const rootCurV2 = rootF2.v2[cat];

  for (let dIdx = 0; dIdx < depths.length; dIdx++) {
    const depth = depths[dIdx];
    const currentEvals: DeepSearchRootEval[] = [];
    let iterBestMove = rootMoves[0];
    let iterBestScore = -Infinity;
    let alpha = -Infinity;

    try {
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        const nextHi = (hashHi ^ zob.catHi[cat] ^ zob.catHi[m] ^ zob.turnHi) >>> 0;
        const nextLo = (hashLo ^ zob.catLo[cat] ^ zob.catLo[m] ^ zob.turnLo) >>> 0;

        let val = alphaBeta(
          m,
          false,
          depth - 1,
          1,
          alpha,
          Infinity,
          nextHi,
          nextLo,
          rootF1,
          rootF2,
        );

        if (
          m === localPrevCat &&
          rootMoves.length > 1 &&
          rootF2.v2[m] >= rootCurV2 &&
          val < WIN_THRESHOLD &&
          val > -WIN_THRESHOLD
        ) {
          val -= 350;
        }

        currentEvals.push({ move: m, score: val });
        if (val > iterBestScore) {
          iterBestScore = val;
          iterBestMove = m;
        }
        if (val > alpha) alpha = val;
      }

      bestMove = iterBestMove;
      bestScore = iterBestScore;
      completedDepth = depth;
      lastRootEvals = currentEvals;

      const scoreMap = new Map(currentEvals.map((e) => [e.move, e.score]));
      rootMoves.sort((a, b) => (scoreMap.get(b) ?? -Infinity) - (scoreMap.get(a) ?? -Infinity));

      if (bestScore >= WIN_THRESHOLD) break;
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        break;
      }
      throw err;
    }
  }

  const trace: DeepSearchTrace = {
    completedDepth,
    nodesVisited,
    ttHits,
    usedRoiWindow: roi !== null,
    rootEvals: lastRootEvals,
  };

  if (completedDepth > 0 && bestScore <= -WIN_THRESHOLD) {
    return { move: bestMove, mode: "swindle", trace };
  }

  return {
    move: bestMove,
    mode: bestScore >= WIN_THRESHOLD ? "fork_win" : "normal",
    trace,
  };
}

/**
 * Hard (deep search) driver entry point:
 * - <= 18x18 (324 cells): full-board 3->5->7 Alpha-Beta + Zobrist TT
 * - > 18x18 (up to 100x100): R=8 sound ROI window Alpha-Beta with exact Dial buckets
 */
export function chooseDeepSearchMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  options: DeepSearchOptions = {},
): CatMoveResult {
  const prevCat = options.prevCat ?? -1;

  if (topo.size <= DEEP_SEARCH_FULL_MAX_CELLS) {
    const res = runDeepSearch(topo, blocked, cat, null, options, prevCat);
    if (res.mode === "swindle") {
      const swindle = chooseSwindleMove(
        topo,
        blocked,
        cat,
        createFieldWorkspace(topo.size),
        prevCat,
      );
      return { ...swindle, trace: res.trace };
    }
    return res;
  }

  const roi = extractRoiWindow(topo, blocked, cat, DEEP_SEARCH_ROI_RADIUS);

  let localPrevCat = -1;
  if (prevCat >= 0) {
    for (let i = 0; i < roi.localToGlobal.length; i++) {
      if (roi.localToGlobal[i] === prevCat) {
        localPrevCat = i;
        break;
      }
    }
  }

  const localRes = runDeepSearch(roi.topo, roi.blocked, roi.cat, roi, options, localPrevCat);

  const mappedTrace: DeepSearchTrace | undefined = localRes.trace
    ? {
        ...localRes.trace,
        rootEvals: localRes.trace.rootEvals.map((e) => ({
          move: roi.localToGlobal[e.move],
          score: e.score,
        })),
      }
    : undefined;

  if (localRes.mode === "swindle") {
    const swindle = chooseSwindleMove(topo, blocked, cat, createFieldWorkspace(topo.size), prevCat);
    return { ...swindle, trace: mappedTrace };
  }

  return {
    move: localRes.move >= 0 ? roi.localToGlobal[localRes.move] : -1,
    mode: localRes.mode,
    trace: mappedTrace,
  };
}
