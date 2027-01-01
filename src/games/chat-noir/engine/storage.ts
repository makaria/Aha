import { bestWinValue, createGamePersistence } from "@/lib/gamePersistence";
import {
  DEFAULT_GAME_UI_PREFS,
  getDefaultGameUiPrefs,
  type GameUiPreferences,
} from "@/lib/gameUiPrefs";
import { idbKeyValueStore, type KeyValueStore } from "@/lib/kvStore";
import {
  ParseError,
  parseBoolean,
  parseEnum,
  parseFiniteNumber,
  parseIntegerInRange,
  parseNonEmptyString,
  parseNonNegInt,
  parseOptional,
  parseRecord,
  parseString,
  parseUiPrefs,
  parseWithDefault,
} from "@/lib/parse";
import { reportRestoreIssue } from "@/lib/restoreNotice";
import {
  countWalls,
  createChatNoirGameFromSnapshot,
  DEFAULT_GRID_SIZE,
  generateStartBlocked,
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
} from "./game";
import { fromIndex, isBorder } from "./hex";
import { EMPTY_WALLS_TOKEN } from "./serialization";
import {
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
  getInitialCatIndex,
  getStateCatPath,
} from "./state";
import { DIFFICULTIES, type ChatNoirState, type Difficulty, type SavedCustomBoard } from "./types";

export interface ChatNoirConfig extends GameUiPreferences {
  difficulty: Difficulty;
  rows: number;
  cols: number;
  showHeatmap: boolean;
  showPaths: boolean;
  showWhatIf: boolean;
  showMindSteps: boolean;
  showCoords: boolean;
  showGenerationAnimation: boolean;
  showAutoTrap: boolean;
  showEditMode: boolean;
}

export interface ChatNoirHistoryPayload {
  seed: number;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  outcome: "win" | "lose";
  movesCount: number;
  /** Bit-packed initial walls (method/size adaptive). Omitted when there are no walls. */
  w?: string;
  /** Bit-packed user wall placements. */
  m: string;
  /** Bit-packed cat direction path (3 bits/step; code 7 = trapped). */
  k: string;
  /** Starting cat cell index (always persisted so history is engine-independent). */
  cat: number;
}

export type ChatNoirHistoryEntry = ChatNoirHistoryPayload & {
  id: number;
  playedAt: number;
};

export const DEFAULT_CHAT_NOIR_CONFIG: ChatNoirConfig = {
  difficulty: "normal",
  rows: DEFAULT_GRID_SIZE,
  cols: DEFAULT_GRID_SIZE,
  showHeatmap: false,
  showPaths: false,
  showWhatIf: false,
  showMindSteps: false,
  showCoords: false,
  showGenerationAnimation: true,
  showAutoTrap: false,
  showEditMode: false,
  ...DEFAULT_GAME_UI_PREFS,
};

export function getDefaultChatNoirConfig(): ChatNoirConfig {
  return {
    ...DEFAULT_CHAT_NOIR_CONFIG,
    ...getDefaultGameUiPrefs(),
  };
}

/** Strict parser for persisted Chat Noir settings. Missing fields use defaults; bad values throw. */
export function parseChatNoirConfig(raw: unknown): ChatNoirConfig {
  const source = parseRecord(raw, "config");
  const defaults = getDefaultChatNoirConfig();
  return {
    difficulty: parseWithDefault(
      source.difficulty,
      (v, p) => parseEnum(v, DIFFICULTIES, p),
      defaults.difficulty,
      "config.difficulty",
    ),
    rows: parseWithDefault(
      source.rows,
      (v, p) => parseIntegerInRange(v, MIN_GRID_SIZE, MAX_GRID_SIZE, p),
      defaults.rows,
      "config.rows",
    ),
    cols: parseWithDefault(
      source.cols,
      (v, p) => parseIntegerInRange(v, MIN_GRID_SIZE, MAX_GRID_SIZE, p),
      defaults.cols,
      "config.cols",
    ),
    showHeatmap: parseWithDefault(
      source.showHeatmap,
      parseBoolean,
      defaults.showHeatmap,
      "config.showHeatmap",
    ),
    showPaths: parseWithDefault(
      source.showPaths,
      parseBoolean,
      defaults.showPaths,
      "config.showPaths",
    ),
    showWhatIf: parseWithDefault(
      source.showWhatIf,
      parseBoolean,
      defaults.showWhatIf,
      "config.showWhatIf",
    ),
    showMindSteps: parseWithDefault(
      source.showMindSteps,
      parseBoolean,
      defaults.showMindSteps,
      "config.showMindSteps",
    ),
    showCoords: parseWithDefault(
      source.showCoords,
      parseBoolean,
      defaults.showCoords,
      "config.showCoords",
    ),
    showGenerationAnimation: parseWithDefault(
      source.showGenerationAnimation,
      parseBoolean,
      defaults.showGenerationAnimation,
      "config.showGenerationAnimation",
    ),
    showAutoTrap: parseWithDefault(
      source.showAutoTrap,
      parseBoolean,
      defaults.showAutoTrap,
      "config.showAutoTrap",
    ),
    showEditMode: parseWithDefault(
      source.showEditMode,
      parseBoolean,
      defaults.showEditMode,
      "config.showEditMode",
    ),
    ...parseUiPrefs(source, defaults, "config"),
  };
}

/** Strict parser for a restored Chat Noir history payload. Throws ParseError if corrupt. */
export function parseChatNoirHistoryPayload(raw: unknown): ChatNoirHistoryPayload {
  const source = parseRecord(raw, "history");
  const rows = parseIntegerInRange(source.rows, MIN_GRID_SIZE, MAX_GRID_SIZE, "history.rows");
  const cols = parseIntegerInRange(source.cols, MIN_GRID_SIZE, MAX_GRID_SIZE, "history.cols");
  const cells = rows * cols;
  const cat = parseIntegerInRange(source.cat, 0, cells - 1, "history.cat");
  const startCat = cat;
  const w = parseOptional(
    source.w,
    (v, p) => {
      if (typeof v !== "string" || v.length === 0) throw new ParseError(p, "expected string");
      try {
        decodeWalls(v, cells);
      } catch (err) {
        throw new ParseError(p, err instanceof Error ? err.message : "invalid walls");
      }
      return v;
    },
    "history.w",
  );
  let moves: number[] | undefined;
  const m = parseOptional(
    source.m,
    (v, p) => {
      if (typeof v !== "string" || v.length === 0) throw new ParseError(p, "expected string");
      try {
        moves = decodeUserMoves(v, cells);
      } catch (err) {
        throw new ParseError(p, err instanceof Error ? err.message : "invalid moves");
      }
      return v;
    },
    "history.m",
  );
  let catPath: (number | null)[] | undefined;
  const k = parseOptional(
    source.k,
    (v, p) => {
      if (typeof v !== "string" || v.length === 0) throw new ParseError(p, "expected string");
      try {
        catPath = decodeCatMoves(v, rows, cols, startCat);
      } catch (err) {
        throw new ParseError(p, err instanceof Error ? err.message : "invalid cat path");
      }
      return v;
    },
    "history.k",
  );
  if (m === undefined || k === undefined || !moves || !catPath) {
    throw new ParseError(m === undefined ? "history.m" : "history.k", "missing replay data");
  }
  if (catPath.length - 1 !== moves.length) {
    throw new ParseError("history.k", "cat trajectory length mismatch");
  }
  const movesCount = parseIntegerInRange(source.movesCount, 0, cells, "history.movesCount");
  if (movesCount !== moves.length) {
    throw new ParseError("history.movesCount", "does not match move count");
  }
  return {
    seed: parseIntegerInRange(source.seed, 0, Number.MAX_SAFE_INTEGER, "history.seed"),
    difficulty: parseEnum(source.difficulty, DIFFICULTIES, "history.difficulty"),
    rows,
    cols,
    outcome: parseEnum(source.outcome, ["win", "lose"] as const, "history.outcome"),
    movesCount,
    ...(w !== undefined ? { w } : {}),
    m,
    k,
    cat,
  };
}

/** Restores a history entry exactly from its encoded snapshot, ignoring engine regeneration. */
export function restoreChatNoirHistoryEntry(entry: ChatNoirHistoryPayload): ChatNoirState {
  const cells = entry.rows * entry.cols;
  const startCat = entry.cat;
  let initialBlocked: Uint8Array;
  if (entry.w !== undefined) {
    initialBlocked = decodeWalls(entry.w, cells);
  } else {
    initialBlocked = generateStartBlocked(entry.rows, entry.cols, entry.difficulty, entry.seed);
  }
  const moves = decodeUserMoves(entry.m, cells);
  const catPath = decodeCatMoves(entry.k, entry.rows, entry.cols, startCat).slice(1);
  return createChatNoirGameFromSnapshot({
    rows: entry.rows,
    cols: entry.cols,
    difficulty: entry.difficulty,
    seed: entry.seed,
    catStart: startCat,
    initialBlocked,
    moves,
    catPath,
    cursor: 0,
  });
}

export const chatNoirPersistence = createGamePersistence<
  ChatNoirConfig,
  ChatNoirHistoryPayload,
  ChatNoirState
>({
  gameId: "chat-noir",
  configKey: "chat-noir:config",
  defaultConfig: DEFAULT_CHAT_NOIR_CONFIG,
  getDefaultConfig: getDefaultChatNoirConfig,
  maxHistory: 100,
  parseConfig: parseChatNoirConfig,
  parseHistoryPayload: parseChatNoirHistoryPayload,
  toHistoryPayload: (state) => {
    if (state.mode === "forge" || state.status === "playing") return null;
    const cells = state.rows * state.cols;
    const moves = state.moves.slice(0, state.cursor);
    const startCat = getInitialCatIndex(state);
    const catPath = getStateCatPath(state).slice(0, moves.length + 1);
    const encodedWalls = encodeWalls(state.initialBlocked);
    const w = encodedWalls || (state.seed === 0 ? EMPTY_WALLS_TOKEN : undefined);
    return {
      seed: state.seed,
      difficulty: state.difficulty,
      rows: state.rows,
      cols: state.cols,
      outcome: state.status,
      movesCount: state.cursor,
      ...(w !== undefined ? { w } : {}),
      m: encodeUserMoves(moves, cells),
      k: encodeCatMoves(state.cols, catPath),
      cat: startCat,
    };
  },
});

const CUSTOM_BOARDS_KEY = "chat-noir:custom-boards";
export const MAX_SAVED_CUSTOM_BOARDS = 50;

/** Strict parser for a saved custom Chat Noir board entry. Throws ParseError if corrupt. */
export function parseSavedCustomBoard(raw: unknown): SavedCustomBoard {
  const source = parseRecord(raw, "customBoard");
  const rows = parseIntegerInRange(source.rows, MIN_GRID_SIZE, MAX_GRID_SIZE, "customBoard.rows");
  const cols = parseIntegerInRange(source.cols, MIN_GRID_SIZE, MAX_GRID_SIZE, "customBoard.cols");
  const total = rows * cols;
  const cat = parseIntegerInRange(source.cat, 0, total - 1, "customBoard.cat");
  const catCoord = fromIndex(cat, cols);
  if (isBorder(catCoord.x, catCoord.y, rows, cols)) {
    throw new ParseError("customBoard.cat", "cat cannot start on border");
  }
  const w = parseNonEmptyString(source.w, "customBoard.w");
  let blocked: Uint8Array;
  try {
    blocked = decodeWalls(w, total);
  } catch (err) {
    throw new ParseError("customBoard.w", err instanceof Error ? err.message : "invalid walls");
  }
  if (blocked[cat] !== 0) {
    throw new ParseError("customBoard.cat", "cat cannot start on a wall");
  }
  const wallCount = parseNonNegInt(source.wallCount, "customBoard.wallCount");
  if (wallCount !== countWalls(blocked)) {
    throw new ParseError("customBoard.wallCount", "does not match encoded walls");
  }
  const createdAt = parseFiniteNumber(source.createdAt, "customBoard.createdAt");
  if (createdAt < 0) throw new ParseError("customBoard.createdAt", "must be non-negative");
  return {
    id: parseNonEmptyString(source.id, "customBoard.id"),
    name: parseString(source.name, "customBoard.name"),
    rows,
    cols,
    difficulty: parseEnum(source.difficulty, DIFFICULTIES, "customBoard.difficulty"),
    cat,
    w,
    wallCount,
    createdAt,
  };
}

export async function loadSavedCustomBoards(
  store: KeyValueStore = idbKeyValueStore,
): Promise<SavedCustomBoard[]> {
  const loaded = await store.get<unknown>(CUSTOM_BOARDS_KEY);
  if (loaded === null) return [];
  if (!Array.isArray(loaded)) {
    reportRestoreIssue("forged-boards");
    return [];
  }
  const out: SavedCustomBoard[] = [];
  let dropped = false;
  for (const item of loaded) {
    try {
      out.push(parseSavedCustomBoard(item));
    } catch {
      dropped = true;
    }
  }
  if (dropped) {
    // Keep the raw stored list untouched for recovery; just exclude invalid entries in memory.
    reportRestoreIssue("forged-boards");
  }
  return out;
}

export async function persistSavedCustomBoards(
  boards: SavedCustomBoard[],
  store: KeyValueStore = idbKeyValueStore,
): Promise<void> {
  await store.set(CUSTOM_BOARDS_KEY, boards.slice(0, MAX_SAVED_CUSTOM_BOARDS));
}

export function computeBestMoves(
  history: readonly ChatNoirHistoryEntry[],
  difficulty: Difficulty,
  rows: number,
  cols: number,
): number | undefined {
  return bestWinValue(
    history,
    (e) => e.outcome === "win" && e.difficulty === difficulty && e.rows === rows && e.cols === cols,
    (e) => e.movesCount,
  );
}
