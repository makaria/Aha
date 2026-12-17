import { fromIndex, getNeighborIndices, hexDistance, toIndex } from "../hex";
import type { Difficulty, EscapeField, HexCoord } from "../types";
import {
  computeEscapeField,
  countOpenNeighbors,
  createBfsScratch,
  getShortestPathDagCells,
  type BfsScratch,
} from "./bfs";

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

/**
 * Deterministic hash used by Easy mode so tied shortest paths remain 100% replayable by seed.
 */
function deterministicTieBreak(seed: number, step: number, cellIndex: number): number {
  let h = (seed ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(cellIndex + 1, 0x85ebca6b)) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Heuristic evaluation of how favorable a cell is for the cat.
 * Higher score = better for the cat:
 *   - Distance 0 (on border): immediate escape (+1,000,000)
 *   - Infinite distance (enclosed): trapped (-100,000)
 *   - Otherwise: strongly prefer smaller escape distance, then more distinct escape routes,
 *     then more open neighbors (mobility).
 */
function scorePosition(catIndex: number, field: EscapeField, blocked: Uint8Array): number {
  const d = field.dist[catIndex];
  if (d === 0) return 1_000_000;
  if (!Number.isFinite(d)) return -100_000;

  const routeBonus = Math.min(field.routes[catIndex], 50) * 12;
  const mobility = countOpenNeighbors(catIndex, field.rows, field.cols, blocked);
  return -d * 1000 + routeBonus + mobility * 3;
}

/**
 * EASY — Greedy Shortest-Path BFS
 * Picks any neighbor with the minimum BFS distance to the border, ignoring how many
 * alternative routes exist or whether the player can seal that corridor next turn.
 */
function chooseGreedyBfsMove({ neighbors, field, seed, step }: StrategyContext): number {
  const minDist = Math.min(...neighbors.map((n) => field.dist[n]));
  const shortest = neighbors.filter((n) => field.dist[n] === minDist);

  let best = shortest[0];
  let bestHash = deterministicTieBreak(seed, step, best);
  for (let i = 1; i < shortest.length; i++) {
    const h = deterministicTieBreak(seed, step, shortest[i]);
    if (h > bestHash) {
      bestHash = h;
      best = shortest[i];
    }
  }
  return best;
}

/**
 * NORMAL — Shortest-Path DAG Route Counting
 * Minimizes BFS distance to the border, and breaks ties by preferring the neighbor with the
 * largest number of distinct shortest escape routes (avoiding single-exit choke points).
 */
function chooseRouteCountMove({ neighbors, field, blocked }: StrategyContext): number {
  let best = neighbors[0];
  let bestScore = -Infinity;

  for (const neighbor of neighbors) {
    const score = scorePosition(neighbor, field, blocked);
    if (score > bestScore) {
      bestScore = score;
      best = neighbor;
    }
  }
  return best;
}

function evaluateMinimaxCounterBlocks(
  move: number,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  field: EscapeField,
  scratch: Uint8Array,
  bfsScratch: BfsScratch,
  cutoffScore?: number,
): MinimaxMoveReport {
  const immediateScore = scorePosition(move, field, blocked);
  if (!Number.isFinite(field.dist[move]) || field.dist[move] <= 0) {
    return { postBlockDist: field.dist[move], worstCaseScore: immediateScore };
  }

  const isLargeGrid = rows * cols > 900;
  const maxDagDepth = isLargeGrid ? 3 : 5;
  const maxCounterBlocks = isLargeGrid ? 12 : 20;
  const moveCoord = fromIndex(move, cols);

  const counterSet = getShortestPathDagCells(move, field, blocked, maxDagDepth);
  for (const adj of getNeighborIndices(move, rows, cols)) {
    if (!blocked[adj]) counterSet.add(adj);
  }
  counterSet.delete(move);

  const counterBlocks = Array.from(counterSet)
    .sort((a, b) => {
      const da = hexDistance(moveCoord, fromIndex(a, cols));
      const db = hexDistance(moveCoord, fromIndex(b, cols));
      return da - db;
    })
    .slice(0, maxCounterBlocks);

  let worstCaseScore = immediateScore;
  let worstCounterBlockIdx: number | undefined;
  let postBlockDist = field.dist[move];

  for (const blockIdx of counterBlocks) {
    scratch[blockIdx] = 1;
    const nextField = computeEscapeField(rows, cols, scratch, bfsScratch);
    const scoreAfterBlock = scorePosition(move, nextField, scratch);
    const distAfterBlock = nextField.dist[move];
    scratch[blockIdx] = 0;

    if (scoreAfterBlock < worstCaseScore || worstCounterBlockIdx === undefined) {
      if (scoreAfterBlock < worstCaseScore) {
        worstCaseScore = scoreAfterBlock;
        worstCounterBlockIdx = blockIdx;
        postBlockDist = distAfterBlock;
      } else if (worstCounterBlockIdx === undefined) {
        worstCounterBlockIdx = blockIdx;
        postBlockDist = distAfterBlock;
      }
    }

    // Alpha-beta cutoff during normal gameplay (disabled when collecting full trace).
    if (cutoffScore !== undefined && worstCaseScore < cutoffScore) break;
  }

  return { worstCounterBlockIdx, postBlockDist, worstCaseScore };
}

/**
 * HARD — 2-Ply Adversarial Minimax with Alpha-Beta Pruning
 * Models the game as a 2-player zero-sum game:
 *   1. Cat (Maximizer) evaluates candidate moves within `minDist + 1`.
 *   2. Player (Minimizer) responds by placing the single most damaging wall along the cat's
 *      local shortest-path DAG or immediate neighborhood.
 *   3. Cat chooses the move whose worst-case post-block score is highest.
 *
 * Candidate counter-blocks are bounded near the cat so runtime stays <15ms even on 100x100.
 */
function runMinimax(
  { rows, cols, blocked, field, neighbors, prevCatIdx }: StrategyContext,
  collectAllReports: boolean,
): { move: number; reports: Map<number, MinimaxMoveReport> } {
  const minDist = Math.min(...neighbors.map((n) => field.dist[n]));
  const candidates = neighbors.filter((n) => field.dist[n] <= minDist + 1);
  const scratch = blocked.slice();
  const bfsScratch = createBfsScratch(rows * cols);
  const reports = new Map<number, MinimaxMoveReport>();

  let bestMove = candidates[0];
  let bestAdjustedWorst = -Infinity;
  let bestImmediate = -Infinity;

  for (const move of candidates) {
    const immediateScore = scorePosition(move, field, blocked);
    // Penalize non-advancing (minDist + 1) moves and immediate reversals to prevCatIdx so Hard AI
    // keeps pressing toward the border and never ping-pongs while still dodging 1-move traps.
    const tempoPenalty = field.dist[move] > minDist ? 1200 : 0;
    const backtrackPenalty = prevCatIdx !== undefined && move === prevCatIdx ? 1500 : 0;
    const penalty = tempoPenalty + backtrackPenalty;

    const report = evaluateMinimaxCounterBlocks(
      move,
      rows,
      cols,
      blocked,
      field,
      scratch,
      bfsScratch,
      collectAllReports ? undefined : bestAdjustedWorst + penalty,
    );
    reports.set(move, report);

    const adjustedWorst = report.worstCaseScore - penalty;
    if (
      adjustedWorst > bestAdjustedWorst ||
      (adjustedWorst === bestAdjustedWorst && immediateScore > bestImmediate)
    ) {
      bestAdjustedWorst = adjustedWorst;
      bestImmediate = immediateScore;
      bestMove = move;
    }
  }

  // When tracing, also annotate non-candidate neighbors so Cat's Mind can inspect all open steps.
  if (collectAllReports) {
    for (const move of neighbors) {
      if (reports.has(move)) continue;
      reports.set(
        move,
        evaluateMinimaxCounterBlocks(move, rows, cols, blocked, field, scratch, bfsScratch),
      );
    }
  }

  return { move: bestMove, reports };
}

function chooseMinimaxMove(ctx: StrategyContext): number {
  return runMinimax(ctx, false).move;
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

  const ctx: StrategyContext = {
    rows,
    cols,
    blocked,
    field,
    neighbors,
    seed,
    step,
    prevCatIdx: options?.prevCatIdx,
  };
  if (difficulty === "hard" && options?.collectTrace) {
    const { move, reports } = runMinimax(ctx, true);
    return { chosenMove: move, field, minimaxReports: reports };
  }

  return { chosenMove: AI_STRATEGIES[difficulty].chooseMove(ctx), field };
}

export const AI_STRATEGIES: Record<Difficulty, CatStrategy> = {
  easy: {
    id: "easy",
    labelKey: "game.chatNoir.ai.easy.label",
    algorithmNameKey: "game.chatNoir.ai.easy.algorithmName",
    summaryKey: "game.chatNoir.ai.easy.summary",
    howItWorksKey: "game.chatNoir.ai.easy.howItWorks",
    chooseMove: chooseGreedyBfsMove,
  },
  normal: {
    id: "normal",
    labelKey: "game.chatNoir.ai.normal.label",
    algorithmNameKey: "game.chatNoir.ai.normal.algorithmName",
    summaryKey: "game.chatNoir.ai.normal.summary",
    howItWorksKey: "game.chatNoir.ai.normal.howItWorks",
    chooseMove: chooseRouteCountMove,
  },
  hard: {
    id: "hard",
    labelKey: "game.chatNoir.ai.hard.label",
    algorithmNameKey: "game.chatNoir.ai.hard.algorithmName",
    summaryKey: "game.chatNoir.ai.hard.summary",
    howItWorksKey: "game.chatNoir.ai.hard.howItWorks",
    chooseMove: chooseMinimaxMove,
  },
};

export const AI_STRATEGY_LIST: readonly CatStrategy[] = [
  AI_STRATEGIES.easy,
  AI_STRATEGIES.normal,
  AI_STRATEGIES.hard,
];
