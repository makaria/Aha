import { randomSeed } from "@/lib/prng";
import { generateVerifiedBoard, getTargetWallCount as getGeneratorTargetWallCount } from "./board";
import { chooseCatMove, computeEscapeField, computeMinVertexCut } from "./cat";
import { DEFAULT_GRID_SIZE, MAX_GRID_SIZE, MIN_GRID_SIZE } from "./constants";
import { fromIndex, isBorder, isInBounds, toIndex } from "./hex";
import type { ChatNoirState, Difficulty, EscapeField, HexCoord, HistoryEntry } from "./types";

export { DEFAULT_GRID_SIZE, MAX_GRID_SIZE, MIN_GRID_SIZE };

export interface CreateGameOptions {
  rows?: number;
  cols?: number;
  seed?: number;
  difficulty?: Difficulty;
  moves?: number[];
  cursor?: number;
}

export function clampGridSize(n: number): number {
  return Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, Math.round(n)));
}

/** Returns the cat's previous cell index before the last played move, or undefined on move 0. */
export function getPrevCatIdxFromHistory(
  history: readonly HistoryEntry[],
  cols: number,
  cursor = history.length,
): number | undefined {
  if (cursor <= 0 || cursor > history.length) return undefined;
  const entry = history[cursor - 1];
  return entry ? toIndex(entry.catBefore.x, entry.catBefore.y, cols) : undefined;
}

/** Returns the cat's previous cell index for the current cursor of `state`. */
export function getPrevCatIdx(state: ChatNoirState): number | undefined {
  return getPrevCatIdxFromHistory(state.history, state.cols, state.cursor);
}

export function getTargetWallCount(rows: number, cols: number, difficulty: Difficulty): number {
  return getGeneratorTargetWallCount(rows, cols, difficulty);
}

/**
 * Whether `generateStartBlocked` may add extra walls (up to +2) while verifying
 * constructive solvability against the active Cat AI.
 */
export function mayAddExtraWalls(rows: number, cols: number): boolean {
  return rows * cols <= 225;
}

/**
 * Generates a verified, sparse, sector-balanced starting wall layout using the realtime
 * deterministic generator.
 */
export function generateStartBlocked(
  rows: number,
  cols: number,
  difficulty: Difficulty,
  seed: number,
): Uint8Array {
  const result = generateVerifiedBoard({
    rows,
    cols,
    difficulty,
    seed,
    getMinCutCells: (catIdx, blocked) =>
      computeMinVertexCut(fromIndex(catIdx, cols), rows, cols, blocked).cutCells,
  });
  return result.blocked;
}

export interface CustomBoardPlayability {
  playable: boolean;
  reason: "ok" | "cat-on-border" | "cat-trapped";
}

/** Counts the number of blocked wall cells on a board. */
export function countWalls(blocked: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < blocked.length; i++) {
    if (blocked[i] !== 0) count++;
  }
  return count;
}

/** Checks whether a custom board has a valid starting position for play. */
export function isPlayableCustomBoard(
  state: ChatNoirState,
  field?: EscapeField,
): CustomBoardPlayability {
  if (isBorder(state.cat.x, state.cat.y, state.rows, state.cols)) {
    return { playable: false, reason: "cat-on-border" };
  }
  const escapeField = field ?? computeEscapeField(state.rows, state.cols, state.blocked);
  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  if (!Number.isFinite(escapeField.dist[catIdx])) {
    return { playable: false, reason: "cat-trapped" };
  }
  return { playable: true, reason: "ok" };
}

function applyTimelineAtCursor(
  rows: number,
  cols: number,
  seed: number,
  difficulty: Difficulty,
  initialBlocked: Uint8Array,
  moves: number[],
  history: HistoryEntry[],
  cursor: number,
  startCatOverride?: HexCoord,
): ChatNoirState {
  const startCat: HexCoord = startCatOverride ?? {
    x: Math.floor(cols / 2),
    y: Math.floor(rows / 2),
  };
  const clampedCursor = Math.max(0, Math.min(cursor, history.length));
  const blocked = initialBlocked.slice();

  for (let i = 0; i < clampedCursor; i++) {
    blocked[history[i].blockedCell] = 1;
  }

  if (clampedCursor === 0) {
    return {
      mode: "play",
      rows,
      cols,
      seed,
      difficulty,
      cat: startCat,
      initialBlocked,
      blocked,
      status: "playing",
      moves,
      cursor: 0,
      history,
    };
  }

  const last = history[clampedCursor - 1];
  if (last.catAfter === null) {
    return {
      mode: "play",
      rows,
      cols,
      seed,
      difficulty,
      cat: last.catBefore,
      initialBlocked,
      blocked,
      status: "win",
      moves,
      cursor: clampedCursor,
      history,
    };
  }

  const escaped = isBorder(last.catAfter.x, last.catAfter.y, rows, cols);
  return {
    mode: "play",
    rows,
    cols,
    seed,
    difficulty,
    cat: last.catAfter,
    initialBlocked,
    blocked,
    status: escaped ? "lose" : "playing",
    moves,
    cursor: clampedCursor,
    history,
  };
}

function replayMoves(
  rows: number,
  cols: number,
  seed: number,
  difficulty: Difficulty,
  initialBlocked: Uint8Array,
  moves: number[],
  cursor: number,
  startCatOverride?: HexCoord,
): ChatNoirState {
  const startCat: HexCoord = startCatOverride ?? {
    x: Math.floor(cols / 2),
    y: Math.floor(rows / 2),
  };
  const blocked = initialBlocked.slice();
  let cat = startCat;
  let status: ChatNoirState["status"] = "playing";
  const history: HistoryEntry[] = [];
  const validMoves: number[] = [];

  for (let step = 0; step < moves.length; step++) {
    if (status !== "playing") break;
    const moveIdx = moves[step];
    if (
      moveIdx < 0 ||
      moveIdx >= rows * cols ||
      blocked[moveIdx] ||
      moveIdx === toIndex(cat.x, cat.y, cols)
    ) {
      break;
    }

    validMoves.push(moveIdx);
    blocked[moveIdx] = 1;

    const fieldAfterBlock = computeEscapeField(rows, cols, blocked);
    const curCatIdx = toIndex(cat.x, cat.y, cols);
    if (!Number.isFinite(fieldAfterBlock.dist[curCatIdx])) {
      history.push({ catBefore: cat, catAfter: null, blockedCell: moveIdx });
      status = "win";
      continue;
    }

    const prevCatIdx = getPrevCatIdxFromHistory(history, cols);
    const nextCatIdx = chooseCatMove(
      cat,
      rows,
      cols,
      blocked,
      difficulty,
      seed,
      step,
      fieldAfterBlock,
      prevCatIdx,
    );
    if (nextCatIdx === null) {
      history.push({ catBefore: cat, catAfter: null, blockedCell: moveIdx });
      status = "win";
    } else {
      const nextCat = fromIndex(nextCatIdx, cols);
      history.push({ catBefore: cat, catAfter: nextCat, blockedCell: moveIdx });
      cat = nextCat;
      if (isBorder(cat.x, cat.y, rows, cols)) {
        status = "lose";
      }
    }
  }

  return applyTimelineAtCursor(
    rows,
    cols,
    seed,
    difficulty,
    initialBlocked,
    validMoves,
    history,
    cursor,
    startCat,
  );
}

export function createChatNoirGame(options: CreateGameOptions = {}): ChatNoirState {
  const rows = clampGridSize(options.rows ?? DEFAULT_GRID_SIZE);
  const cols = clampGridSize(options.cols ?? DEFAULT_GRID_SIZE);
  const difficulty = options.difficulty ?? "normal";
  const seed = options.seed ?? randomSeed();
  const initialBlocked = generateStartBlocked(rows, cols, difficulty, seed);
  const moves = options.moves ?? [];
  const cursor = options.cursor ?? moves.length;

  return replayMoves(rows, cols, seed, difficulty, initialBlocked, moves, cursor);
}

/** Builds a fresh `ChatNoirState` from an already-generated `initialBlocked` layout (e.g. Web Worker). */
export function createChatNoirGameFromBlocked(
  rows: number,
  cols: number,
  difficulty: Difficulty,
  seed: number,
  initialBlocked: Uint8Array,
  moves: readonly number[] = [],
  cursor: number = moves.length,
  startCatOverride?: HexCoord,
): ChatNoirState {
  const safeRows = clampGridSize(rows);
  const safeCols = clampGridSize(cols);
  return replayMoves(
    safeRows,
    safeCols,
    seed,
    difficulty,
    initialBlocked,
    moves.slice(),
    cursor,
    startCatOverride,
  );
}

export interface CreateForgeGameOptions {
  rows: number;
  cols: number;
  difficulty: Difficulty;
  blocked?: Uint8Array;
  cat?: HexCoord;
}

/** Creates an editable Forge state for designing a custom Chat Noir board. */
export function createForgeGame(options: CreateForgeGameOptions): ChatNoirState {
  const rows = clampGridSize(options.rows);
  const cols = clampGridSize(options.cols);
  const total = rows * cols;
  const rawCat = options.cat ?? { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };
  const cat: HexCoord = {
    x: Math.max(0, Math.min(cols - 1, rawCat.x)),
    y: Math.max(0, Math.min(rows - 1, rawCat.y)),
  };
  const blocked =
    options.blocked && options.blocked.length === total
      ? options.blocked.slice()
      : new Uint8Array(total);
  blocked[toIndex(cat.x, cat.y, cols)] = 0;

  return {
    mode: "forge",
    rows,
    cols,
    seed: 0,
    difficulty: options.difficulty,
    cat,
    initialBlocked: blocked.slice(),
    blocked,
    status: "playing",
    moves: [],
    cursor: 0,
    history: [],
  };
}

/** Toggles a wall cell in Forge mode, refusing to overwrite the cat cell. */
export function toggleForgeWall(state: ChatNoirState, x: number, y: number): ChatNoirState {
  if (state.mode !== "forge") return state;
  if (!isInBounds(x, y, state.rows, state.cols)) return state;
  const idx = toIndex(x, y, state.cols);
  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  if (idx === catIdx) return state;

  const nextBlocked = state.blocked.slice();
  nextBlocked[idx] = nextBlocked[idx] === 1 ? 0 : 1;
  return {
    ...state,
    blocked: nextBlocked,
    initialBlocked: nextBlocked.slice(),
  };
}

/** Moves the cat to an interior hex cell in Forge mode, clearing any wall at the destination. */
export function moveForgeCat(state: ChatNoirState, x: number, y: number): ChatNoirState {
  if (state.mode !== "forge") return state;
  if (!isInBounds(x, y, state.rows, state.cols)) return state;
  if (isBorder(x, y, state.rows, state.cols)) return state;
  if (state.cat.x === x && state.cat.y === y) return state;

  const idx = toIndex(x, y, state.cols);
  const nextBlocked = state.blocked.slice();
  nextBlocked[idx] = 0;
  return {
    ...state,
    cat: { x, y },
    blocked: nextBlocked,
    initialBlocked: nextBlocked.slice(),
  };
}

/** Clears all walls on a Forge board while preserving the cat position. */
export function clearForgeBoard(state: ChatNoirState): ChatNoirState {
  if (state.mode !== "forge") return state;
  const empty = new Uint8Array(state.rows * state.cols);
  return {
    ...state,
    blocked: empty,
    initialBlocked: empty.slice(),
  };
}

/** Resizes a Forge board while preserving overlapping walls and a valid cat position. */
export function resizeForgeBoard(
  state: ChatNoirState,
  nextRowsRaw: number,
  nextColsRaw: number,
): ChatNoirState {
  if (state.mode !== "forge") return state;
  const nextRows = clampGridSize(nextRowsRaw);
  const nextCols = clampGridSize(nextColsRaw);
  const nextBlocked = new Uint8Array(nextRows * nextCols);
  const copyRows = Math.min(state.rows, nextRows);
  const copyCols = Math.min(state.cols, nextCols);
  for (let y = 0; y < copyRows; y++) {
    for (let x = 0; x < copyCols; x++) {
      nextBlocked[toIndex(x, y, nextCols)] = state.blocked[toIndex(x, y, state.cols)];
    }
  }

  const oldCentered =
    state.cat.x === Math.floor(state.cols / 2) && state.cat.y === Math.floor(state.rows / 2);
  const catInInterior =
    state.cat.x > 0 && state.cat.x < nextCols - 1 && state.cat.y > 0 && state.cat.y < nextRows - 1;
  const nextCat: HexCoord =
    oldCentered || !catInInterior
      ? { x: Math.floor(nextCols / 2), y: Math.floor(nextRows / 2) }
      : { x: state.cat.x, y: state.cat.y };
  nextBlocked[toIndex(nextCat.x, nextCat.y, nextCols)] = 0;

  return {
    ...state,
    rows: nextRows,
    cols: nextCols,
    cat: nextCat,
    blocked: nextBlocked,
    initialBlocked: nextBlocked.slice(),
    moves: [],
    cursor: 0,
    history: [],
    status: "playing",
  };
}

/** Converts a valid Forge board into a playable custom game (seed 0). */
export function playFromForge(state: ChatNoirState): ChatNoirState {
  if (!isPlayableCustomBoard(state).playable) return state;
  return createChatNoirGameFromSnapshot({
    rows: state.rows,
    cols: state.cols,
    difficulty: state.difficulty,
    seed: 0,
    catStart: toIndex(state.cat.x, state.cat.y, state.cols),
    initialBlocked: state.initialBlocked.slice(),
    moves: [],
    catPath: [],
    cursor: 0,
  });
}

export interface SnapshotGameOptions {
  rows: number;
  cols: number;
  difficulty: Difficulty;
  seed: number;
  catStart: number;
  initialBlocked: Uint8Array;
  moves: readonly number[];
  catPath: readonly (number | null)[];
  cursor?: number;
}

/** Rebuilds an exact `ChatNoirState` from a stored board snapshot + recorded cat path. */
export function createChatNoirGameFromSnapshot(options: SnapshotGameOptions): ChatNoirState {
  const rows = clampGridSize(options.rows);
  const cols = clampGridSize(options.cols);
  const cells = rows * cols;
  const initialBlocked =
    options.initialBlocked.length === cells
      ? options.initialBlocked.slice()
      : new Uint8Array(cells);
  const catStartIdx = Math.max(0, Math.min(cells - 1, options.catStart));
  let cat: HexCoord = fromIndex(catStartIdx, cols);
  const history: HistoryEntry[] = [];
  const validMoves: number[] = [];
  const stepCount = Math.min(options.moves.length, options.catPath.length);

  for (let i = 0; i < stepCount; i++) {
    const blockedCell = options.moves[i];
    if (!Number.isInteger(blockedCell) || blockedCell < 0 || blockedCell >= cells) break;
    const afterIdx = options.catPath[i];
    validMoves.push(blockedCell);
    if (afterIdx === null) {
      history.push({ catBefore: cat, catAfter: null, blockedCell });
      continue;
    }
    if (afterIdx < 0 || afterIdx >= cells) {
      validMoves.pop();
      break;
    }
    const catAfter = fromIndex(afterIdx, cols);
    history.push({ catBefore: cat, catAfter, blockedCell });
    cat = catAfter;
  }

  const cursor = Math.max(0, Math.min(options.cursor ?? validMoves.length, validMoves.length));
  return applyTimelineAtCursor(
    rows,
    cols,
    options.seed,
    options.difficulty,
    initialBlocked,
    validMoves,
    history,
    cursor,
    fromIndex(catStartIdx, cols),
  );
}

/**
 * Places a wall at (x, y). If currently viewing an earlier step in a replay,
 * branches from that step (truncating future moves).
 */
export function playTurn(state: ChatNoirState, x: number, y: number): ChatNoirState {
  if (state.mode !== "play" || state.status !== "playing") return state;
  if (!isInBounds(x, y, state.rows, state.cols)) return state;

  const targetIdx = toIndex(x, y, state.cols);
  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  if (targetIdx === catIdx || state.blocked[targetIdx]) return state;

  const baseMoves = state.moves.slice(0, state.cursor);
  const baseHistory = state.history.slice(0, state.cursor);
  const nextMoves = [...baseMoves, targetIdx];
  const nextBlocked = state.blocked.slice();
  nextBlocked[targetIdx] = 1;

  const fieldAfterBlock = computeEscapeField(state.rows, state.cols, nextBlocked);
  if (!Number.isFinite(fieldAfterBlock.dist[catIdx])) {
    return {
      ...state,
      blocked: nextBlocked,
      status: "win",
      moves: nextMoves,
      cursor: nextMoves.length,
      history: [...baseHistory, { catBefore: state.cat, catAfter: null, blockedCell: targetIdx }],
    };
  }

  const prevCatIdx = getPrevCatIdxFromHistory(baseHistory, state.cols);
  const nextCatIdx = chooseCatMove(
    state.cat,
    state.rows,
    state.cols,
    nextBlocked,
    state.difficulty,
    state.seed,
    baseMoves.length,
    fieldAfterBlock,
    prevCatIdx,
  );

  if (nextCatIdx === null) {
    return {
      ...state,
      blocked: nextBlocked,
      status: "win",
      moves: nextMoves,
      cursor: nextMoves.length,
      history: [...baseHistory, { catBefore: state.cat, catAfter: null, blockedCell: targetIdx }],
    };
  }

  const nextCat = fromIndex(nextCatIdx, state.cols);
  const escaped = isBorder(nextCat.x, nextCat.y, state.rows, state.cols);

  return {
    ...state,
    cat: nextCat,
    blocked: nextBlocked,
    status: escaped ? "lose" : "playing",
    moves: nextMoves,
    cursor: nextMoves.length,
    history: [...baseHistory, { catBefore: state.cat, catAfter: nextCat, blockedCell: targetIdx }],
  };
}

/**
 * Scrubs to any step `0..state.moves.length` in O(cursor) without re-running the AI.
 */
export function seekStep(state: ChatNoirState, step: number): ChatNoirState {
  const target = Math.max(0, Math.min(step, state.moves.length));
  if (target === state.cursor) return state;
  return applyTimelineAtCursor(
    state.rows,
    state.cols,
    state.seed,
    state.difficulty,
    state.initialBlocked,
    state.moves,
    state.history,
    target,
    state.history[0]?.catBefore,
  );
}

/**
 * Removes the last played move (relative to current cursor) without re-running the AI.
 */
export function undoTurn(state: ChatNoirState): ChatNoirState {
  if (state.cursor === 0) return state;
  const nextCursor = state.cursor - 1;
  return applyTimelineAtCursor(
    state.rows,
    state.cols,
    state.seed,
    state.difficulty,
    state.initialBlocked,
    state.moves.slice(0, nextCursor),
    state.history.slice(0, nextCursor),
    nextCursor,
    state.history[0]?.catBefore,
  );
}
