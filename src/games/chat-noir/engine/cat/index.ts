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
  chooseCatMoveOnTopology,
  chooseEasyMove,
  chooseMinimaxMove,
  chooseNormalMove,
  chooseSwindleMove,
  evaluateCatMove,
  evaluateCatState,
  type CatMoveEvaluation,
  type CatMoveOptions,
  type CatMoveResult,
  type CatStrategy,
  type MinimaxMoveReport,
  type StrategyContext,
} from "./strategies";
export {
  chooseCasualBlockerMove,
  chooseStrongBlockerMove,
  rankStrongBlockerMoves,
  simulateTrapGame,
  verifyStrongBlockerWin,
  type BlockerContext,
  type BlockerPolicy,
  type SimulationResult,
} from "./blockers";
export {
  APEX_FULL_MAX_CELLS,
  APEX_ROI_RADIUS,
  chooseApexCatMove,
  computeDisjointWitnesses,
  computeHarmonicPotential,
  maskToCells,
  proveForcedEscape,
  type ApexMoveResult,
  type ApexOptions,
  type ApexTrace,
  type ProofResult,
  type WitnessTable,
} from "./apex";
export {
  DEFAULT_DEEP_SEARCH_NODE_BUDGET,
  DEEP_SEARCH_FULL_MAX_CELLS,
  DEEP_SEARCH_MAX_CELLS,
  DEEP_SEARCH_ROI_RADIUS,
  chooseDeepSearchMove,
  type DeepSearchOptions,
  type DeepSearchRootEval,
  type DeepSearchTrace,
} from "./deepSearch";
export {
  INF,
  buildBoardTopology,
  collectThreatCells,
  compute1CutField,
  compute2CutField,
  computeComponentSize,
  computeLocal2CutPotential,
  computeRoi1CutField,
  computeRoi2CutField,
  computeWedgeReachability,
  createFieldWorkspace,
  extractRoiWindow,
  findShortestPathChokes,
  type BoardTopology,
  type EscapeField1Cut,
  type EscapeField2Cut,
  type FieldWorkspace,
  type RoiContext,
} from "./field2cut";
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
