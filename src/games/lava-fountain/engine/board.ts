import { createRng, getDailyDateString, randomSeed } from "@/lib/prng";
import { CAMPAIGN_LEVELS, findCampaignLevel } from "./campaign";
import { getDailySeed } from "./daily";
import { solveLightsOutGF2 } from "./solver";
import { forEachAffectedIndex } from "./topology";
import type {
  GameMode,
  GridPreset,
  LavaFountainState,
  SavedForgedBoard,
  TotemBoardConfig,
  Topology,
} from "./types";

export const PRESET_DIMENSIONS: Record<Exclude<GridPreset, "custom">, number> = {
  "3x3": 3,
  "4x4": 4,
  "5x5": 5,
  "6x6": 6,
  "7x7": 7,
};

export function configFromPreset(
  preset: GridPreset,
  customRows: number,
  customCols: number,
  topology: Topology,
  wrap: boolean,
): TotemBoardConfig {
  if (preset === "custom") {
    return {
      rows: Math.max(2, Math.min(16, Math.round(customRows))),
      cols: Math.max(2, Math.min(16, Math.round(customCols))),
      topology,
      wrap,
    };
  }
  const size = PRESET_DIMENSIONS[preset];
  return { rows: size, cols: size, topology, wrap };
}

export function countLitTotems(board: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 1) count++;
  }
  return count;
}

export function isBoardSolved(board: readonly number[]): boolean {
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 1) return false;
  }
  return true;
}

export function applyToggleInPlace(board: number[], index: number, config: TotemBoardConfig): void {
  forEachAffectedIndex(index, config, (ni) => {
    board[ni] ^= 1;
  });
}

/**
 * Generates a guaranteed-solvable board by applying random moves from the solved
 * (all-Water) state, ensuring at least one totem is lit.
 */
export function generateSolvableBoard(config: TotemBoardConfig, seed: number): number[] {
  const total = config.rows * config.cols;
  const rng = createRng(seed);
  const board = Array.from<number>({ length: total }).fill(0);

  // Choose roughly 35%-55% of cells to toggle so the puzzle is rich and non-trivial
  const minPresses = Math.max(1, Math.floor(total * 0.28));
  const maxPresses = Math.max(minPresses, Math.ceil(total * 0.55));
  const targetPresses = minPresses + Math.floor(rng() * (maxPresses - minPresses + 1));

  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  for (let k = 0; k < targetPresses; k++) {
    applyToggleInPlace(board, indices[k], config);
  }

  // Fallback if all moves somehow cancelled out (e.g. nullspace combination)
  if (isBoardSolved(board)) {
    applyToggleInPlace(board, Math.floor(total / 2), config);
  }

  return board;
}

export function computeParIfFast(
  board: readonly number[],
  config: TotemBoardConfig,
): number | null {
  if (config.rows * config.cols > 256) return null;
  const res = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
  return res.solvable ? res.optimalMoves : null;
}

export function createRandomGame(options: {
  preset: GridPreset;
  customRows?: number;
  customCols?: number;
  topology?: Topology;
  wrap?: boolean;
  seed?: number;
}): LavaFountainState {
  const topology = options.topology ?? "cross";
  const wrap = options.wrap ?? false;
  const config = configFromPreset(
    options.preset,
    options.customRows ?? 5,
    options.customCols ?? 5,
    topology,
    wrap,
  );
  const seed = options.seed ?? randomSeed();
  const initialBoard = generateSolvableBoard(config, seed);
  return {
    mode: "random",
    preset: options.preset,
    config,
    seed,
    dailyDate: null,
    campaignId: null,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: "ready",
    parMoves: computeParIfFast(initialBoard, config),
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

export function createDailyGame(dateStr = getDailyDateString()): LavaFountainState {
  const seed = getDailySeed(dateStr);
  const config: TotemBoardConfig = { rows: 5, cols: 5, topology: "cross", wrap: false };
  const initialBoard = generateSolvableBoard(config, seed);
  return {
    mode: "daily",
    preset: "5x5",
    config,
    seed,
    dailyDate: dateStr,
    campaignId: null,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: "ready",
    parMoves: computeParIfFast(initialBoard, config),
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

export function detectGridPreset(rows: number, cols: number): GridPreset {
  return rows === cols && rows >= 3 && rows <= 7 ? (`${rows}x${rows}` as GridPreset) : "custom";
}

export function createCampaignGame(campaignId: string): LavaFountainState {
  const level = findCampaignLevel(campaignId) ?? CAMPAIGN_LEVELS[0];
  const initialBoard = level.board.slice();
  const preset = detectGridPreset(level.config.rows, level.config.cols);
  return {
    mode: "campaign",
    preset,
    config: { ...level.config },
    seed: 0,
    dailyDate: null,
    campaignId: level.id,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: "ready",
    parMoves: computeParIfFast(initialBoard, level.config),
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

export function createForgeGame(config: TotemBoardConfig, seedBoard?: number[]): LavaFountainState {
  const total = config.rows * config.cols;
  const initialBoard =
    seedBoard && seedBoard.length === total
      ? seedBoard.slice()
      : Array.from<number>({ length: total }).fill(0);
  const preset = detectGridPreset(config.rows, config.cols);
  return {
    mode: "forge",
    preset,
    config: { ...config },
    seed: 0,
    dailyDate: null,
    campaignId: null,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: total }).fill(0),
    moves: [],
    cursor: 0,
    status: "ready",
    parMoves: null,
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

/** Rebuilds a playable state exactly from a stored initial board snapshot + mode metadata. */
export function createGameFromBoardSnapshot(
  config: TotemBoardConfig,
  board: readonly number[],
  meta: {
    mode: Exclude<GameMode, "forge">;
    preset: GridPreset;
    seed: number;
    dailyDate: string | null;
    campaignId: string | null;
  },
): LavaFountainState {
  const total = config.rows * config.cols;
  const initialBoard =
    board.length === total ? board.slice() : Array.from<number>({ length: total }).fill(0);
  return {
    mode: meta.mode,
    preset: meta.preset,
    config: { ...config },
    seed: meta.seed,
    dailyDate: meta.dailyDate,
    campaignId: meta.campaignId,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: total }).fill(0),
    moves: [],
    cursor: 0,
    status: isBoardSolved(initialBoard) ? "won" : "ready",
    parMoves: computeParIfFast(initialBoard, config),
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

export function createGameFromSavedBoard(saved: SavedForgedBoard): LavaFountainState {
  const initialBoard = saved.board.slice();
  const preset = detectGridPreset(saved.config.rows, saved.config.cols);
  return {
    mode: "random",
    preset,
    config: { ...saved.config },
    seed: 0,
    dailyDate: null,
    campaignId: null,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: isBoardSolved(initialBoard) ? "won" : "ready",
    parMoves: saved.parMoves,
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

/**
 * Shared board-snapshot vs mode-fallback rehydration used by both URL restore (`serialization.ts`)
 * and history replay (`controller.ts`).
 */
export function rehydrateLavaFountainBoard(spec: {
  mode: GameMode;
  preset: GridPreset;
  config: TotemBoardConfig;
  board: number[] | null;
  seed?: number;
  dailyDate?: string | null;
  campaignId?: string | null;
}): LavaFountainState {
  const { mode, preset, config, board } = spec;
  if (mode === "forge") {
    return createForgeGame(config, board ?? undefined);
  }
  if (board && board.some((cell) => cell === 1)) {
    return createGameFromBoardSnapshot(config, board, {
      mode,
      preset,
      seed: mode === "random" ? (spec.seed ?? 0) : 0,
      dailyDate: mode === "daily" ? (spec.dailyDate ?? getDailyDateString()) : null,
      campaignId: mode === "campaign" ? (spec.campaignId ?? CAMPAIGN_LEVELS[0].id) : null,
    });
  }
  if (mode === "daily") {
    return createDailyGame(spec.dailyDate ?? getDailyDateString());
  }
  if (mode === "campaign") {
    return createCampaignGame(spec.campaignId ?? CAMPAIGN_LEVELS[0].id);
  }
  return createRandomGame({
    preset,
    customRows: config.rows,
    customCols: config.cols,
    topology: config.topology,
    wrap: config.wrap,
    seed: spec.seed && spec.seed > 0 ? spec.seed : undefined,
  });
}
