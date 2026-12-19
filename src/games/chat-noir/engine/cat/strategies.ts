import { fromIndex, getNeighborIndices, toIndex } from "../hex";
import type { Difficulty, EscapeField, HexCoord } from "../types";
import { chooseApexCatMove } from "./apex/index";
import { computeEscapeField } from "./bfs";
import type { DeepSearchTrace } from "./deepSearch";
import {
  type BoardTopology,
  type EscapeField1Cut,
  type EscapeField2Cut,
  type FieldWorkspace,
  INF,
  buildBoardTopology,
  collectThreatCells,
  compute1CutField,
  compute2CutField,
  computeComponentSize,
  computeLocal2CutPotential,
  computeWedgeReachability,
  countOpenNeighbors,
  createFieldWorkspace,
} from "./field2cut";

export type { Difficulty };

export interface CatMoveOptions {
  readonly difficulty: Difficulty;
  readonly seed?: number;
  readonly turn?: number;
  readonly prevCat?: number;
  readonly getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  readonly nodeBudget?: number;
}

export interface CatMoveResult {
  readonly move: number;
  readonly mode: "normal" | "immediate_win" | "fork_win" | "swindle" | "trapped";
  readonly trace?: DeepSearchTrace;
}

export interface MinimaxMoveReport {
  worstCounterBlockIdx?: number;
  postBlockDist: number;
  worstCaseScore: number;
}

export interface CatMoveEvaluation {
  chosenMove: number | null;
  field: EscapeField;
  minimaxReports?: Map<number, MinimaxMoveReport>;
}

export interface StrategyContext {
  rows: number;
  cols: number;
  blocked: Uint8Array;
  field: EscapeField;
  neighbors: number[];
  seed: number;
  step: number;
  prevCatIdx?: number;
}

type AiStrategyCopyKey =
  | "game.chatNoir.ai.easy.label"
  | "game.chatNoir.ai.easy.algorithmName"
  | "game.chatNoir.ai.easy.summary"
  | "game.chatNoir.ai.easy.howItWorks"
  | "game.chatNoir.ai.normal.label"
  | "game.chatNoir.ai.normal.algorithmName"
  | "game.chatNoir.ai.normal.summary"
  | "game.chatNoir.ai.normal.howItWorks"
  | "game.chatNoir.ai.hard.label"
  | "game.chatNoir.ai.hard.algorithmName"
  | "game.chatNoir.ai.hard.summary"
  | "game.chatNoir.ai.hard.howItWorks";

export interface CatStrategy {
  id: Difficulty;
  labelKey: AiStrategyCopyKey;
  algorithmNameKey: AiStrategyCopyKey;
  summaryKey: AiStrategyCopyKey;
  howItWorksKey: AiStrategyCopyKey;
  chooseMove: (ctx: StrategyContext) => number;
}

function deterministicHash(seed: number, turn: number, cell: number): number {
  let x = (seed ^ (turn * 0x9e3779b1) ^ (cell * 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function getOpenNeighbors(topo: BoardTopology, blocked: Uint8Array, cell: number): number[] {
  const res: number[] = [];
  const base = cell * 6;
  const cnt = topo.neighborCount[cell];
  for (let k = 0; k < cnt; k++) {
    const nb = topo.neighbors[base + k];
    if (blocked[nb] === 0) res.push(nb);
  }
  return res;
}

/** Static state evaluation (perspective: cat just moved to `catPos`, player blocks next). */
export function evaluateCatState(
  topo: BoardTopology,
  blocked: Uint8Array,
  catPos: number,
  f1: EscapeField1Cut,
  f2: EscapeField2Cut,
  ws: FieldWorkspace,
): number {
  if (topo.isBorder[catPos] === 1) return 1e9;
  if (f1.dist[catPos] === INF) return -1e9;
  if (f2.v2[catPos] === 1) return 5e8;

  const v2Val = f2.v2[catPos];
  const d1Val = f1.dist[catPos];
  const routes = Math.min(f1.routes[catPos], 100);
  const mobility = countOpenNeighbors(topo, blocked, catPos);
  const pot2 = computeLocal2CutPotential(topo, blocked, catPos, f2);

  let score = 0;

  if (v2Val < INF) {
    score += 100_000;
    score -= Math.min(v2Val, 30) * 2000;
    score -= Math.min(f2.firstMin[catPos], 30) * 260;
    score += Math.min(f2.support[catPos], 6) * 180;
    const wedge = computeWedgeReachability(topo, blocked, catPos, f2, ws, 8);
    score += wedge * 140;
  } else {
    if (f2.firstMin[catPos] < INF) {
      score += 12_000 - Math.min(f2.firstMin[catPos], 30) * 300;
    }
    score -= Math.min(d1Val, 30) * 900;
  }

  score += pot2 * 650;
  score -= Math.min(d1Val, 30) * 120;
  score += routes * 18;
  score += mobility * 22;

  if (v2Val === INF && routes <= 6) {
    const comp = computeComponentSize(topo, blocked, catPos, ws, 60);
    score += comp * 10;
  }

  return score;
}

/** Swindle mode: when provably trapped, maximize human error probability and delay. */
export function chooseSwindleMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  prevCat = -1,
): CatMoveResult {
  const open = getOpenNeighbors(topo, blocked, cat);
  if (open.length === 0) return { move: -1, mode: "trapped" };

  const f1 = compute1CutField(topo, blocked, ws);

  let bestMove = open[0];
  let bestScore = -Infinity;

  for (let i = 0; i < open.length; i++) {
    const m = open[i];
    if (topo.isBorder[m] === 1) {
      return { move: m, mode: "immediate_win" };
    }
    const d1 = f1.dist[m];
    const routes = Math.min(f1.routes[m], 80);
    const mob = countOpenNeighbors(topo, blocked, m);
    const comp = computeComponentSize(topo, blocked, m, ws, 100);

    let score = (d1 < INF ? 50_000 - d1 * 600 + routes * 25 : 0) + comp * 15 + mob * 20;
    if (m === prevCat && open.length > 1) {
      score -= 300;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }

  return { move: bestMove, mode: "swindle" };
}

/** Easy: greedy 1-Cut shortest path with deterministic hash tie-breaking. */
export function chooseEasyMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  seed: number,
  turn: number,
  ws: FieldWorkspace,
): CatMoveResult {
  const open = getOpenNeighbors(topo, blocked, cat);
  if (open.length === 0) return { move: -1, mode: "trapped" };

  const f1 = compute1CutField(topo, blocked, ws);
  let minDist = INF;
  for (let i = 0; i < open.length; i++) {
    const d = f1.dist[open[i]];
    if (d < minDist) minDist = d;
  }

  if (minDist === INF) {
    return chooseSwindleMove(topo, blocked, cat, ws);
  }

  let bestMove = open[0];
  let bestHash = -1;
  for (let i = 0; i < open.length; i++) {
    const m = open[i];
    if (f1.dist[m] !== minDist) continue;
    const h = deterministicHash(seed, turn, m);
    if (h > bestHash) {
      bestHash = h;
      bestMove = m;
    }
  }

  return {
    move: bestMove,
    mode: topo.isBorder[bestMove] === 1 ? "immediate_win" : "normal",
  };
}

/** Normal: 0-ply 2-Cut positional play + global wedge vision. */
export function chooseNormalMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  prevCat = -1,
): CatMoveResult {
  const open = getOpenNeighbors(topo, blocked, cat);
  if (open.length === 0) return { move: -1, mode: "trapped" };

  const f1 = compute1CutField(topo, blocked, ws);
  const f2 = compute2CutField(topo, blocked, ws);

  // Take an immediate border escape or unstoppable double-exit fork.
  for (let i = 0; i < open.length; i++) {
    if (topo.isBorder[open[i]] === 1) return { move: open[i], mode: "immediate_win" };
  }
  for (let i = 0; i < open.length; i++) {
    if (f2.v2[open[i]] === 1) return { move: open[i], mode: "fork_win" };
  }

  const curV2 = f2.v2[cat];
  let bestMove = open[0];
  let bestScore = -Infinity;

  for (let i = 0; i < open.length; i++) {
    const m = open[i];
    if (f1.dist[m] === INF) continue;

    let score = evaluateCatState(topo, blocked, m, f1, f2, ws);
    if (m === prevCat && open.length > 1 && f2.v2[m] >= curV2) {
      score -= 350;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }

  if (bestScore === -Infinity) {
    return chooseSwindleMove(topo, blocked, cat, ws, prevCat);
  }
  return { move: bestMove, mode: "normal" };
}

function runHardMoveSearch(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  getMinCutCells: ((cat: number, blocked: Uint8Array) => number[]) | undefined,
  collectReports: boolean,
  prevCat?: number,
): { result: CatMoveResult; reports?: Map<number, MinimaxMoveReport> } {
  const open = getOpenNeighbors(topo, blocked, cat);
  if (open.length === 0) return { result: { move: -1, mode: "trapped" } };

  const baseF1 = compute1CutField(topo, blocked, ws);
  const baseF2 = compute2CutField(topo, blocked, ws);
  const catV2 = baseF2.v2[cat];

  for (let i = 0; i < open.length; i++) {
    if (topo.isBorder[open[i]] === 1) {
      return { result: { move: open[i], mode: "immediate_win" } };
    }
  }
  for (let i = 0; i < open.length; i++) {
    if (baseF2.v2[open[i]] === 1) {
      return { result: { move: open[i], mode: "fork_win" } };
    }
  }

  const maxDepth = topo.size > 900 ? 2 : 3;
  const maxReplies = topo.size > 900 ? 6 : 8;
  const replyWs = createFieldWorkspace(topo.size);
  const reports = collectReports ? new Map<number, MinimaxMoveReport>() : undefined;

  let bestMove = open[0];
  let bestWorstCase = -Infinity;

  for (let i = 0; i < open.length; i++) {
    const m = open[i];

    if (baseF1.dist[m] === INF) continue;

    // Conditional anti-ping-pong penalty: exempt if stepping back strictly improves v2.
    const backtrackPenalty =
      prevCat !== undefined && m === prevCat && !(baseF2.v2[m] < catV2) ? 450 : 0;

    const cutCells = getMinCutCells ? getMinCutCells(m, blocked) : undefined;
    const replies = collectThreatCells(
      topo,
      blocked,
      m,
      baseF1,
      baseF2,
      ws,
      maxDepth,
      maxReplies,
      cutCells,
    );

    if (replies.length === 0) {
      return { result: { move: m, mode: "immediate_win" }, reports };
    }

    let worstForCat = Infinity;
    let worstCounterBlockIdx: number | undefined;
    let postBlockDist = baseF1.dist[m];

    for (let r = 0; r < replies.length; r++) {
      const blockCell = replies[r];
      blocked[blockCell] = 1;

      const rf1 = compute1CutField(topo, blocked, replyWs);
      let val: number;
      let distAfter: number;
      if (rf1.dist[m] === INF) {
        val = -1e9;
        distAfter = Number.POSITIVE_INFINITY;
      } else {
        const rf2 = compute2CutField(topo, blocked, replyWs);
        val = evaluateCatState(topo, blocked, m, rf1, rf2, replyWs);
        distAfter = rf1.dist[m];
      }

      blocked[blockCell] = 0;

      if (val < worstForCat) {
        worstForCat = val;
        worstCounterBlockIdx = blockCell;
        postBlockDist = distAfter;
        if (!collectReports && worstForCat - backtrackPenalty <= bestWorstCase) break;
      }
    }

    const adjustedWorst = worstForCat - backtrackPenalty;

    if (reports) {
      reports.set(m, {
        worstCounterBlockIdx,
        postBlockDist,
        worstCaseScore: adjustedWorst,
      });
    }

    if (adjustedWorst > bestWorstCase) {
      bestWorstCase = adjustedWorst;
      bestMove = m;
    }
  }

  if (bestWorstCase <= -5e8) {
    return { result: chooseSwindleMove(topo, blocked, cat, ws), reports };
  }

  return { result: { move: bestMove, mode: "normal" }, reports };
}

/** Two-ply minimax cat: used by the Hard board generator as a fast pre-screen. */
export function chooseMinimaxMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  ws: FieldWorkspace,
  getMinCutCells?: (cat: number, blocked: Uint8Array) => number[],
  prevCat?: number,
): CatMoveResult {
  return runHardMoveSearch(topo, blocked, cat, ws, getMinCutCells, false, prevCat).result;
}

/** Node budgets for the synchronous in-game Apex Cat (Hard tier). */
export const HARD_APEX_OPTIONS = {
  proofNodeBudget: 1_000,
  pvsNodeBudget: 2_000,
  maxDepth: 5,
} as const;

/** Unified Cat AI entry point operating on flat `BoardTopology` and cell index. */
export function chooseCatMoveOnTopology(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  options: CatMoveOptions,
): CatMoveResult {
  const ws = createFieldWorkspace(topo.size);

  switch (options.difficulty) {
    case "easy":
      return chooseEasyMove(topo, blocked, cat, options.seed ?? 0, options.turn ?? 0, ws);
    case "normal":
      return chooseNormalMove(topo, blocked, cat, ws, options.prevCat);
    case "hard":
      return chooseApexCatMove(topo, blocked, cat, {
        proofNodeBudget: HARD_APEX_OPTIONS.proofNodeBudget,
        pvsNodeBudget: options.nodeBudget ?? HARD_APEX_OPTIONS.pvsNodeBudget,
        maxDepth: HARD_APEX_OPTIONS.maxDepth,
        getMinCutCells: options.getMinCutCells,
        prevCat: options.prevCat,
      });
  }
}

/**
 * Single deep evaluator used by both gameplay (`chooseCatMove`) and Cat's Mind (`traceCatThought`),
 * ensuring the chosen move and Hard-mode simulated counter-blocks are computed by one code path.
 */
export function evaluateCatMove(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  difficulty: Difficulty,
  seed = 0,
  step = 0,
  precomputedField?: EscapeField,
  options?: { collectTrace?: boolean; prevCatIdx?: number },
): CatMoveEvaluation {
  const field = precomputedField ?? computeEscapeField(rows, cols, blocked);
  const catIndex = toIndex(cat.x, cat.y, cols);
  const neighbors = getNeighborIndices(catIndex, rows, cols).filter((n) => !blocked[n]);
  if (neighbors.length === 0 || !Number.isFinite(field.dist[catIndex])) {
    return { chosenMove: null, field };
  }

  const borderEscape = neighbors.find((n) => field.dist[n] === 0);
  if (borderEscape !== undefined) {
    return { chosenMove: borderEscape, field };
  }

  const topo = buildBoardTopology(rows, cols);

  const res = chooseCatMoveOnTopology(topo, blocked, catIndex, {
    difficulty,
    seed,
    turn: step,
    prevCat: options?.prevCatIdx,
  });
  return {
    chosenMove: res.move >= 0 ? res.move : null,
    field,
  };
}

function makeStrategyChoose(difficulty: Difficulty): (ctx: StrategyContext) => number {
  return (ctx) => {
    const topo = buildBoardTopology(ctx.rows, ctx.cols);
    const catIdx = toIndex(ctx.field.cols > 0 ? 0 : 0, 0, ctx.cols);
    void catIdx;
    // Derive cat position from the common neighbor of `ctx.neighbors`.
    const firstNb = ctx.neighbors[0];
    const adjCounts = new Map<number, number>();
    let bestCat = firstNb;
    let bestCount = 0;
    for (const n of ctx.neighbors) {
      for (const cand of getNeighborIndices(n, ctx.rows, ctx.cols)) {
        const c = (adjCounts.get(cand) ?? 0) + 1;
        adjCounts.set(cand, c);
        if (c > bestCount && !ctx.blocked[cand]) {
          bestCount = c;
          bestCat = cand;
        }
      }
    }
    const coord = fromIndex(bestCat, ctx.cols);
    const res = chooseCatMoveOnTopology(topo, ctx.blocked, toIndex(coord.x, coord.y, ctx.cols), {
      difficulty,
      seed: ctx.seed,
      turn: ctx.step,
    });
    return res.move >= 0 ? res.move : firstNb;
  };
}

export const AI_STRATEGIES: Record<Difficulty, CatStrategy> = {
  easy: {
    id: "easy",
    labelKey: "game.chatNoir.ai.easy.label",
    algorithmNameKey: "game.chatNoir.ai.easy.algorithmName",
    summaryKey: "game.chatNoir.ai.easy.summary",
    howItWorksKey: "game.chatNoir.ai.easy.howItWorks",
    chooseMove: makeStrategyChoose("easy"),
  },
  normal: {
    id: "normal",
    labelKey: "game.chatNoir.ai.normal.label",
    algorithmNameKey: "game.chatNoir.ai.normal.algorithmName",
    summaryKey: "game.chatNoir.ai.normal.summary",
    howItWorksKey: "game.chatNoir.ai.normal.howItWorks",
    chooseMove: makeStrategyChoose("normal"),
  },
  hard: {
    id: "hard",
    labelKey: "game.chatNoir.ai.hard.label",
    algorithmNameKey: "game.chatNoir.ai.hard.algorithmName",
    summaryKey: "game.chatNoir.ai.hard.summary",
    howItWorksKey: "game.chatNoir.ai.hard.howItWorks",
    chooseMove: makeStrategyChoose("hard"),
  },
};

export const AI_STRATEGY_LIST: readonly CatStrategy[] = [
  AI_STRATEGIES.easy,
  AI_STRATEGIES.normal,
  AI_STRATEGIES.hard,
];
