import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";

export type Topology = "cross" | "diagonal" | "burst";

export type GridPreset = "3x3" | "4x4" | "5x5" | "6x6" | "7x7" | "custom";

export type GameMode = "random" | "daily" | "campaign" | "forge";

export type GameStatus = "ready" | "playing" | "won";

export interface TotemBoardConfig {
  rows: number;
  cols: number;
  topology: Topology;
  wrap: boolean;
}

export interface SolveOptions {
  /** Include unpacked nullspace basis vectors in the returned SolverResult (default true). */
  includeNullspaceBasis?: boolean;
}

export interface SolverResult {
  solvable: boolean;
  rank: number;
  nullity: number;
  optimalMoves: number;
  optimalSolution: number[] | null;
  /** All optimal (minimum-move) solutions for Hint 1/N cycling, capped for large nullspaces. */
  optimalSolutions: number[][];
  nullspaceBasis: number[][];
}

export type CampaignLevelNameKey =
  | "game.lavaFountain.campaign.spark-3x3.name"
  | "game.lavaFountain.campaign.corners-3x3.name"
  | "game.lavaFountain.campaign.totem-ring-4x4.name"
  | "game.lavaFountain.campaign.molten-cross-5x5.name"
  | "game.lavaFountain.campaign.ragnaros-crown-5x5.name"
  | "game.lavaFountain.campaign.diagonal-storm-5x5.name"
  | "game.lavaFountain.campaign.burst-totem-5x5.name"
  | "game.lavaFountain.campaign.toroidal-throne-5x5.name"
  | "game.lavaFountain.campaign.elemental-6x6.name";

export type CampaignLevelSubtitleKey =
  | "game.lavaFountain.campaign.spark-3x3.subtitle"
  | "game.lavaFountain.campaign.corners-3x3.subtitle"
  | "game.lavaFountain.campaign.totem-ring-4x4.subtitle"
  | "game.lavaFountain.campaign.molten-cross-5x5.subtitle"
  | "game.lavaFountain.campaign.ragnaros-crown-5x5.subtitle"
  | "game.lavaFountain.campaign.diagonal-storm-5x5.subtitle"
  | "game.lavaFountain.campaign.burst-totem-5x5.subtitle"
  | "game.lavaFountain.campaign.toroidal-throne-5x5.subtitle"
  | "game.lavaFountain.campaign.elemental-6x6.subtitle";

export interface CampaignLevel {
  id: string;
  nameKey: CampaignLevelNameKey;
  subtitleKey: CampaignLevelSubtitleKey;
  config: TotemBoardConfig;
  /** Initial lit (Fire = 1) cells as 0/1 array of length rows * cols. */
  board: number[];
}

export interface SavedForgedBoard {
  id: string;
  /** User-entered name; empty means render the localized default at display time. */
  name: string;
  config: TotemBoardConfig;
  board: number[];
  parMoves: number;
  createdAt: number;
}

export interface LavaFountainMove {
  index: number;
  row: number;
  col: number;
}

export interface LavaFountainState {
  mode: GameMode;
  preset: GridPreset;
  config: TotemBoardConfig;
  seed: number;
  dailyDate: string | null;
  campaignId: string | null;
  /** 1 = Fire (lit), 0 = Water (extinguished). */
  initialBoard: number[];
  board: number[];
  /** Parity (0/1) of player clicks per cell on current board. */
  clickedParity: number[];
  moves: LavaFountainMove[];
  /** Active step index in `moves` (0..moves.length) for Replay scrubbing. */
  cursor: number;
  status: GameStatus;
  parMoves: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  elapsedMs: number;
}

export interface LavaFountainPreferences extends GameUiPreferences {
  preset: GridPreset;
  customRows: number;
  customCols: number;
  topology: Topology;
  wrap: boolean;
  showTotemMind: boolean;
  showHoverFootprint: boolean;
  showClickParity: boolean;
}

export interface LavaFountainHistoryEntry {
  id: string;
  timestamp: number;
  mode: GameMode;
  preset: GridPreset;
  rows: number;
  cols: number;
  topology: Topology;
  wrap: boolean;
  seed: number;
  dailyDate: string | null;
  campaignId: string | null;
  moves: number;
  parMoves: number | null;
  elapsedMs: number;
  won: boolean;
}

export interface LavaFountainSearchParams {
  /** Game mode ("random" | "daily" | "campaign" | "forge"). */
  m?: GameMode;
  /** Grid size preset ("3x3" | "4x4" | "5x5" | "6x6" | "7x7" | "custom"). */
  p?: GridPreset;
  /** Custom board row count (2..16); only emitted when `p` is "custom". */
  r?: number;
  /** Custom board column count (2..16); only emitted when `p` is "custom". */
  c?: number;
  /** Neighborhood topology ("cross" | "diagonal" | "burst"). */
  t?: Topology;
  /** Torus wrap-around flag (`1` = enabled, `0` = disabled). */
  w?: number;
  /** PRNG seed for deterministic random board generation (`m === "random"`). */
  s?: number;
  /** Calendar date string (`YYYY-MM-DD`) for Daily mode (`m === "daily"`). */
  d?: string;
  /** Campaign level ID for Shaman Trials (`m === "campaign"`). */
  lvl?: string;
  /** Hex-encoded bitmask of initial/forged board state (used by Forge mode or custom forged boards played in random mode). */
  b?: string;
  /** Base64url-encoded sequence of move cell indices for replay. */
  mv?: string;
  /** Optional replay cursor step when reviewing an earlier move (`0 <= step < moves.length`). */
  step?: number;
}
