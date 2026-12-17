import type { Message } from "@/i18n/catalog.types";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";

export type PresetId = "beginner" | "intermediate" | "expert" | "custom";

export type GameStatus = "ready" | "playing" | "win" | "lose";

export type InteractionMode = "reveal" | "flag";

export type MineSweeperActionKind = "reveal" | "chord" | "flag" | "unflag";

export interface MineSweeperAction {
  /** Cell index acted upon by the player at `cursor`. */
  idx: number;
  /** Kind of action performed at `cursor`. */
  kind: MineSweeperActionKind;
  /** Number of newly revealed cells (0 for flag/unflag, >=1 for reveal/chord). */
  revealedDelta: number;
}

export type PresetLabelKey =
  | "game.mineSweeper.preset.beginner"
  | "game.mineSweeper.preset.intermediate"
  | "game.mineSweeper.preset.expert";

export type PresetShortLabelKey =
  | "game.mineSweeper.preset.beginnerShort"
  | "game.mineSweeper.preset.intermediateShort"
  | "game.mineSweeper.preset.expertShort";

export interface PresetSpec {
  id: Exclude<PresetId, "custom">;
  labelKey: PresetLabelKey;
  shortLabelKey: PresetShortLabelKey;
  rows: number;
  cols: number;
  mines: number;
}

export interface LossDiagnosis {
  wasLogicalMiss: boolean;
  safeCount: number;
  bestSurvivalPct: number;
  summary: Message;
}

export interface MineSweeperState {
  preset: PresetId;
  rows: number;
  cols: number;
  minesCount: number;
  seed: number;
  noGuess: boolean;
  /** Whether mines have been placed (placed lazily on first click for safe 3x3 opening). */
  generated: boolean;
  /** First clicked cell index (-1 before first click). */
  firstClickIdx: number;
  /** 1 if cell contains a mine, 0 otherwise. */
  mines: Uint8Array;
  /** Adjacent mine counts (0..8) for each cell. */
  counts: Uint8Array;
  /** 1 if cell is revealed, 0 otherwise. */
  revealed: Uint8Array;
  /** 1 if cell is flagged, 0 otherwise. */
  flagged: Uint8Array;
  status: GameStatus;
  /** Detonated mine index on loss (-1 otherwise). */
  explodedIdx: number;
  /** Total non-mine cells revealed so far. */
  revealedCount: number;
  /** Total flagged cells so far. */
  flaggedCount: number;
  /** Effective player actions (reveals + chords + flags) for efficiency calculation. */
  clicks: number;
  /** Precomputed 3BV of the generated board (0 before first click). */
  threeBv: number;
  /** Elapsed play time in milliseconds (updated by session timer and frozen on win/lose). */
  elapsedMs: number;
  /** Compact action log for replay/sharing: m >= 0 = revealCell(m) if unrevealed or chordCell(m) if revealed; m < 0 = toggleFlag(-(m + 1)). */
  moves: number[];
  /** Current viewed step index (0..moves.length) for step-by-step replay scrubbing. */
  cursor: number;
  /** Player action performed at `cursor` (null at step 0). */
  lastAction: MineSweeperAction | null;
  /** Post-loss CSP diagnosis (computed once on lose). */
  lossDiagnosis: LossDiagnosis | null;
}

export interface CachedMineBoard {
  firstClickIdx: number;
  mines: Uint8Array;
  counts: Uint8Array;
  threeBv: number;
}

export interface MineSweeperConfig extends GameUiPreferences {
  preset: PresetId;
  rows: number;
  cols: number;
  mines: number;
  noGuess: boolean;
  showProbabilities: boolean;
  showDeduced: boolean;
  showSolverMind: boolean;
}

export interface MineSweeperHistoryEntry {
  id: number;
  playedAt: number;
  seed: number;
  preset: PresetId;
  rows: number;
  cols: number;
  mines: number;
  noGuess: boolean;
  outcome: "win" | "lose";
  elapsedMs: number;
  threeBv: number;
  clicks: number;
  firstClickIdx: number;
  /** Recorded move sequence for full step-by-step replay (optional for legacy entries). */
  moves?: number[];
}

export type SolverStage = 1 | 2 | 3;

export interface SolverHint {
  cellIdx: number;
  action: "reveal" | "flag";
  probability: number;
  stage: SolverStage;
  reason: Message;
}

export type SolverStageTitleKey =
  | "game.mineSweeper.solver.stage1.title"
  | "game.mineSweeper.solver.stage2.title"
  | "game.mineSweeper.solver.stage3.title";

export interface SolverStep {
  stage: SolverStage;
  titleKey: SolverStageTitleKey;
  detail: Message;
  safeCells: number[];
  mineCells: number[];
}

export interface SolverAnalysis {
  /** Guaranteed safe cells (0% mine probability). */
  safeCells: Set<number>;
  /** Guaranteed mine cells (100% mine probability). */
  mineCells: Set<number>;
  /** Exact or estimated mine probability (0..1) for unknown frontier cells. */
  probabilities: Map<number, number>;
  /** Estimated mine probability for unrevealed non-frontier interior cells, if any. */
  interiorProbability: number | null;
  /** Whether the Tank Solver exceeded its component budget and fell back to local estimates. */
  budgetExceeded: boolean;
  /** Recommended next move (guaranteed safe > guaranteed mine > lowest-risk guess). */
  hint: SolverHint | null;
  /** Structured step-by-step deduction trace for Solver Mind. */
  steps: SolverStep[];
}
