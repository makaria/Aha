import { applyToggleInPlace, computeParIfFast, createForgeGame, isBoardSolved } from "./board";
import type { LavaFountainMove, LavaFountainState, TotemBoardConfig } from "./types";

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
