import { createRng, getDailyDateString, randomSeed } from "@/lib/prng";
import { CAMPAIGN_LEVELS, findCampaignLevel } from "./campaign";
import { getDailySeed } from "./daily";
import { solveLightsOutGF2 } from "./solver";
import { forEachAffectedIndex } from "./topology";
import type {
  GridPreset,
  LavaFountainMove,
  LavaFountainState,
  SavedForgedBoard,
  Topology,
  TotemBoardConfig,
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

function applyToggleInPlace(board: number[], index: number, config: TotemBoardConfig): void {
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

function buildBoardAtCursor(
  initialBoard: readonly number[],
  config: TotemBoardConfig,
  moves: readonly LavaFountainMove[],
  cursor: number,
): {
  board: number[];
  clickedParity: number[];
  cursor: number;
  status: LavaFountainState["status"];
} {
  const clampedCursor = Math.max(0, Math.min(Math.round(cursor), moves.length));
  const board = initialBoard.slice();
  const clickedParity = Array.from<number>({ length: initialBoard.length }).fill(0);
  for (let i = 0; i < clampedCursor; i++) {
    const idx = moves[i].index;
    applyToggleInPlace(board, idx, config);
    clickedParity[idx] ^= 1;
  }
  const status: LavaFountainState["status"] = isBoardSolved(board)
    ? "won"
    : clampedCursor === 0
      ? "ready"
      : "playing";
  return { board, clickedParity, cursor: clampedCursor, status };
}

function computeParIfFast(board: readonly number[], config: TotemBoardConfig): number | null {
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

export function createCampaignGame(campaignId: string): LavaFountainState {
  const level = findCampaignLevel(campaignId) ?? CAMPAIGN_LEVELS[0];
  const initialBoard = level.board.slice();
  const size = level.config.rows;
  const preset: GridPreset =
    level.config.rows === level.config.cols && size >= 3 && size <= 7
      ? (`${size}x${size}` as GridPreset)
      : "custom";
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
  const preset: GridPreset =
    config.rows === config.cols && config.rows >= 3 && config.rows <= 7
      ? (`${config.rows}x${config.rows}` as GridPreset)
      : "custom";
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

export function toggleTotem(
  state: LavaFountainState,
  index: number,
  now = Date.now(),
): LavaFountainState {
  const total = state.config.rows * state.config.cols;
  if (index < 0 || index >= total) return state;

  if (state.mode === "forge") {
    const nextBoard = state.board.slice();
    nextBoard[index] ^= 1;
    return {
      ...state,
      initialBoard: nextBoard.slice(),
      board: nextBoard,
      parMoves: null,
    };
  }

  if (state.status === "won") return state;

  const nextBoard = state.board.slice();
  applyToggleInPlace(nextBoard, index, state.config);

  const nextParity = state.clickedParity.slice();
  nextParity[index] ^= 1;

  const move: LavaFountainMove = {
    index,
    row: Math.floor(index / state.config.cols),
    col: index % state.config.cols,
  };

  const baseMoves = state.moves.slice(0, state.cursor);
  const nextMoves = [...baseMoves, move];
  const startedAt = state.startedAt ?? now;
  const won = isBoardSolved(nextBoard);
  const finishedAt = won ? now : null;
  const elapsedMs = won ? Math.max(0, now - startedAt) : state.elapsedMs;

  return {
    ...state,
    board: nextBoard,
    clickedParity: nextParity,
    moves: nextMoves,
    cursor: nextMoves.length,
    status: won ? "won" : "playing",
    startedAt,
    finishedAt,
    elapsedMs,
  };
}

export function playFromForge(state: LavaFountainState): LavaFountainState {
  if (state.mode !== "forge") return state;
  const initialBoard = state.board.slice();
  const parMoves = computeParIfFast(initialBoard, state.config);
  return {
    ...state,
    mode: "random",
    seed: 0,
    initialBoard,
    board: initialBoard.slice(),
    clickedParity: Array.from<number>({ length: initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: isBoardSolved(initialBoard) ? "won" : "ready",
    parMoves,
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}

export function resizeForgeBoard(
  state: LavaFountainState,
  nextConfig: TotemBoardConfig,
): LavaFountainState {
  const oldRows = state.config.rows;
  const oldCols = state.config.cols;
  const nextBoard = Array.from<number>({ length: nextConfig.rows * nextConfig.cols }).fill(0);
  const copyRows = Math.min(oldRows, nextConfig.rows);
  const copyCols = Math.min(oldCols, nextConfig.cols);
  for (let r = 0; r < copyRows; r++) {
    for (let c = 0; c < copyCols; c++) {
      nextBoard[r * nextConfig.cols + c] = state.board[r * oldCols + c] ? 1 : 0;
    }
  }
  return createForgeGame(nextConfig, nextBoard);
}

export function createGameFromSavedBoard(saved: SavedForgedBoard): LavaFountainState {
  const initialBoard = saved.board.slice();
  const size = saved.config.rows;
  const preset: GridPreset =
    saved.config.rows === saved.config.cols && size >= 3 && size <= 7
      ? (`${size}x${size}` as GridPreset)
      : "custom";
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

export function undoMove(state: LavaFountainState): LavaFountainState {
  if (state.mode === "forge" || state.status === "won" || state.cursor === 0) return state;
  const nextCursor = state.cursor - 1;
  const lastMove = state.moves[nextCursor];
  const nextBoard = state.board.slice();
  applyToggleInPlace(nextBoard, lastMove.index, state.config);

  const nextParity = state.clickedParity.slice();
  nextParity[lastMove.index] ^= 1;

  return {
    ...state,
    board: nextBoard,
    clickedParity: nextParity,
    cursor: nextCursor,
    status: nextCursor === 0 ? "ready" : "playing",
    finishedAt: null,
  };
}

export function redoMove(state: LavaFountainState, now = Date.now()): LavaFountainState {
  if (state.mode === "forge" || state.cursor >= state.moves.length) return state;
  const nextMove = state.moves[state.cursor];
  const nextBoard = state.board.slice();
  applyToggleInPlace(nextBoard, nextMove.index, state.config);

  const nextParity = state.clickedParity.slice();
  nextParity[nextMove.index] ^= 1;

  const nextCursor = state.cursor + 1;
  const startedAt = state.startedAt ?? now;
  const won = isBoardSolved(nextBoard);
  const finishedAt = won ? (state.finishedAt ?? now) : null;
  const elapsedMs = won
    ? state.finishedAt !== null
      ? state.elapsedMs
      : Math.max(0, now - startedAt)
    : state.elapsedMs;

  return {
    ...state,
    board: nextBoard,
    clickedParity: nextParity,
    cursor: nextCursor,
    status: won ? "won" : "playing",
    startedAt,
    finishedAt,
    elapsedMs,
  };
}

/**
 * Scrubs to any step `0..state.moves.length` from `state.initialBoard`.
 */
export function seekStep(state: LavaFountainState, step: number): LavaFountainState {
  if (state.mode === "forge") return state;
  const target = Math.max(0, Math.min(Math.round(step), state.moves.length));
  if (target === state.cursor) return state;
  const applied = buildBoardAtCursor(state.initialBoard, state.config, state.moves, target);
  return {
    ...state,
    board: applied.board,
    clickedParity: applied.clickedParity,
    cursor: applied.cursor,
    status: applied.status,
  };
}

/**
 * Replays a sequence of cell indices onto a fresh puzzle state (used for URL & history replay).
 */
export function applyMoveIndices(
  state: LavaFountainState,
  moveIndices: readonly number[],
  options?: { cursor?: number; elapsedMs?: number },
): LavaFountainState {
  if (state.mode === "forge" || moveIndices.length === 0) return state;
  const total = state.config.rows * state.config.cols;
  const simBoard = state.initialBoard.slice();
  const validMoves: LavaFountainMove[] = [];

  for (const idx of moveIndices) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) break;
    if (isBoardSolved(simBoard)) break;
    applyToggleInPlace(simBoard, idx, state.config);
    validMoves.push({
      index: idx,
      row: Math.floor(idx / state.config.cols),
      col: idx % state.config.cols,
    });
  }

  if (validMoves.length === 0) return state;

  const solvedAtEnd = isBoardSolved(simBoard);
  const applied = buildBoardAtCursor(
    state.initialBoard,
    state.config,
    validMoves,
    options?.cursor ?? validMoves.length,
  );

  return {
    ...state,
    board: applied.board,
    clickedParity: applied.clickedParity,
    moves: validMoves,
    cursor: applied.cursor,
    status: applied.status,
    finishedAt: solvedAtEnd ? 1 : null,
    elapsedMs: solvedAtEnd ? (options?.elapsedMs ?? 0) : 0,
  };
}

export function resetSamePuzzle(state: LavaFountainState): LavaFountainState {
  if (state.mode === "forge") {
    const cleared = Array.from<number>({ length: state.board.length }).fill(0);
    return {
      ...state,
      initialBoard: cleared.slice(),
      board: cleared,
      parMoves: 0,
    };
  }
  return {
    ...state,
    board: state.initialBoard.slice(),
    clickedParity: Array.from<number>({ length: state.initialBoard.length }).fill(0),
    moves: [],
    cursor: 0,
    status: "ready",
    startedAt: null,
    finishedAt: null,
    elapsedMs: 0,
  };
}
