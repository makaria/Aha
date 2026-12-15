import type { Difficulty, EscapeField, HexCoord } from "../types";
import { evaluateCatMove } from "./strategies";

export {
  computeEscapeField,
  countOpenNeighbors,
  createBfsScratch,
  getShortestPathDagCells,
  tracePrimaryEscapePath,
  type BfsScratch,
} from "./bfs";
export { computeBestHintCell, type ComputeBestHintParams } from "./hint";
export {
  canOptimalPlayerCatchCat,
  computeHintCell,
  computeMinVertexCut,
  type MinVertexCut,
} from "./mincut";
export {
  AI_STRATEGIES,
  AI_STRATEGY_LIST,
  evaluateCatMove,
  type CatMoveEvaluation,
  type CatStrategy,
  type MinimaxMoveReport,
  type StrategyContext,
} from "./strategies";
export { traceCatThought, type CandidateEval, type CatThoughtTrace } from "./trace";

/**
 * Selects the cat's next hex index using the active difficulty strategy,
 * or returns `null` if no legal unblocked escape move exists.
 */
export function chooseCatMove(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  difficulty: Difficulty,
  seed = 0,
  step = 0,
  precomputedField?: EscapeField,
  prevCatIdx?: number,
): number | null {
  return evaluateCatMove(cat, rows, cols, blocked, difficulty, seed, step, precomputedField, {
    prevCatIdx,
  }).chosenMove;
}
