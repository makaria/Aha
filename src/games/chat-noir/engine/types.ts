export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type ChatNoirMode = "play" | "forge";
export type ForgeTool = "wall" | "cat";

export type GameStatus = "playing" | "win" | "lose";

export interface SavedCustomBoard {
  id: string;
  name: string;
  rows: number;
  cols: number;
  difficulty: Difficulty;
  cat: number;
  w: string;
  wallCount: number;
  createdAt: number;
}

export interface HexCoord {
  x: number;
  y: number;
}

export interface EscapeField {
  rows: number;
  cols: number;
  /** Shortest distance to any unblocked border cell (Infinity if unreachable). */
  dist: Float64Array;
  /** Number of distinct shortest paths to the border (capped). */
  routes: Float64Array;
}

export interface HistoryEntry {
  catBefore: HexCoord;
  catAfter: HexCoord | null;
  blockedCell: number;
}

export interface ChatNoirState {
  mode: ChatNoirMode;
  rows: number;
  cols: number;
  seed: number;
  difficulty: Difficulty;
  cat: HexCoord;
  /** Initial blocked cells from seed generation (immutable reference for replay). */
  initialBlocked: Uint8Array;
  /** Current flat boolean grid (rows * cols) where 1 = blocked, 0 = open. */
  blocked: Uint8Array;
  status: GameStatus;
  /** All player moves made so far (cell indices). */
  moves: number[];
  /** Current viewed step index (0..moves.length) for step-by-step replay scrubbing. */
  cursor: number;
  history: HistoryEntry[];
}
