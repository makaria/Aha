import { createGamePersistence, type PersistenceAdapter } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS, getDefaultGameUiPrefs } from "@/lib/gameUiPrefs";
import { idbKeyValueStore, type KeyValueStore } from "@/lib/kvStore";
import {
  ParseError,
  parseArray,
  parseBoolean,
  parseEnum,
  parseFiniteNumber,
  parseIntegerInRange,
  parseNonNegInt,
  parseNonEmptyString,
  parseOptional,
  parseRecord,
  parseString,
  parseUiPrefs,
  parseWithDefault,
} from "@/lib/parse";
import { reportRestoreIssue } from "@/lib/restoreNotice";
import { decodeBoardBits, decodeMoveIndices, encodeBoardBits, encodeMoveIndices } from "./state";
import type {
  GameMode,
  GridPreset,
  LavaFountainPreferences,
  LavaFountainState,
  SavedForgedBoard,
  Topology,
} from "./types";

export const DEFAULT_LAVA_FOUNTAIN_PREFS: LavaFountainPreferences = {
  preset: "5x5",
  customRows: 5,
  customCols: 5,
  topology: "cross",
  wrap: false,
  showTotemMind: false,
  showHoverFootprint: false,
  showClickParity: false,
  ...DEFAULT_GAME_UI_PREFS,
};

export function getDefaultLavaFountainPrefs(): LavaFountainPreferences {
  return {
    ...DEFAULT_LAVA_FOUNTAIN_PREFS,
    ...getDefaultGameUiPrefs(),
  };
}

export interface LavaFountainHistoryPayload {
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
  /** Bit-packed Base64url initial board snapshot (1 bit/cell). */
  board: string;
  /** Bit-packed Base64url ordered move cell indices. */
  mv: string;
  parMoves: number | null;
  elapsedMs: number;
  won: boolean;
}

export type LavaFountainHistoryRecord = LavaFountainHistoryPayload & {
  id: number;
  playedAt: number;
};

export type LavaFountainPersistence = PersistenceAdapter<
  LavaFountainPreferences,
  LavaFountainHistoryRecord,
  LavaFountainState
>;

const GRID_PRESETS = ["3x3", "4x4", "5x5", "6x6", "7x7", "custom"] as const;
const TOPOLOGIES = ["cross", "diagonal", "burst"] as const;
const GAME_MODES = ["random", "daily", "campaign", "forge"] as const;

/** Strict parser for persisted Lava Fountain preferences. Missing fields use defaults; bad values throw. */
export function parseLavaFountainPreferences(raw: unknown): LavaFountainPreferences {
  const source = parseRecord(raw, "config");
  const defaults = getDefaultLavaFountainPrefs();
  return {
    preset: parseWithDefault(
      source.preset,
      (v, p) => parseEnum(v, GRID_PRESETS, p),
      defaults.preset,
      "config.preset",
    ),
    customRows: parseWithDefault(
      source.customRows,
      (v, p) => parseIntegerInRange(v, 2, 16, p),
      defaults.customRows,
      "config.customRows",
    ),
    customCols: parseWithDefault(
      source.customCols,
      (v, p) => parseIntegerInRange(v, 2, 16, p),
      defaults.customCols,
      "config.customCols",
    ),
    topology: parseWithDefault(
      source.topology,
      (v, p) => parseEnum(v, TOPOLOGIES, p),
      defaults.topology,
      "config.topology",
    ),
    wrap: parseWithDefault(source.wrap, parseBoolean, defaults.wrap, "config.wrap"),
    showTotemMind: parseWithDefault(
      source.showTotemMind,
      parseBoolean,
      defaults.showTotemMind,
      "config.showTotemMind",
    ),
    showHoverFootprint: parseWithDefault(
      source.showHoverFootprint,
      parseBoolean,
      defaults.showHoverFootprint,
      "config.showHoverFootprint",
    ),
    showClickParity: parseWithDefault(
      source.showClickParity,
      parseBoolean,
      defaults.showClickParity,
      "config.showClickParity",
    ),
    ...parseUiPrefs(source, defaults, "config"),
  };
}

function parseNullableString(value: unknown, path: string): string | null {
  return value === null ? null : parseString(value, path);
}

/** Strict parser for a restored Lava Fountain history payload. Throws ParseError if corrupt. */
export function parseLavaFountainHistoryPayload(raw: unknown): LavaFountainHistoryPayload {
  const source = parseRecord(raw, "history");
  const rows = parseIntegerInRange(source.rows, 2, 16, "history.rows");
  const cols = parseIntegerInRange(source.cols, 2, 16, "history.cols");
  const cells = rows * cols;
  const board = parseNonEmptyString(source.board, "history.board");
  if (!decodeBoardBits(board, cells)) {
    throw new ParseError("history.board", "invalid board snapshot");
  }
  let decodedMoves: number[] = [];
  const mv =
    parseOptional(
      source.mv,
      (v, p) => {
        const encoded = parseString(v, p);
        if (encoded.length > 0) {
          const decoded = decodeMoveIndices(encoded, cells);
          if (!decoded) {
            throw new ParseError(p, "invalid move encoding");
          }
          decodedMoves = decoded;
        }
        return encoded;
      },
      "history.mv",
    ) ?? "";
  const moveCount = parseNonNegInt(source.moves, "history.moves");
  if (moveCount !== decodedMoves.length) {
    throw new ParseError("history.moves", "does not match move encoding");
  }
  const parMoves =
    source.parMoves === null ? null : parseNonNegInt(source.parMoves, "history.parMoves");
  return {
    mode: parseEnum(source.mode, GAME_MODES, "history.mode"),
    preset: parseEnum(source.preset, GRID_PRESETS, "history.preset"),
    rows,
    cols,
    topology: parseEnum(source.topology, TOPOLOGIES, "history.topology"),
    wrap: parseBoolean(source.wrap, "history.wrap"),
    seed: parseNonNegInt(source.seed, "history.seed"),
    dailyDate: parseNullableString(source.dailyDate, "history.dailyDate"),
    campaignId: parseNullableString(source.campaignId, "history.campaignId"),
    moves: moveCount,
    board,
    mv,
    parMoves,
    elapsedMs: parseFiniteNumber(source.elapsedMs, "history.elapsedMs"),
    won: parseBoolean(source.won, "history.won"),
  };
}

export const lavaFountainPersistence: LavaFountainPersistence = createGamePersistence<
  LavaFountainPreferences,
  LavaFountainHistoryPayload,
  LavaFountainState
>({
  gameId: "lava-fountain",
  configKey: "lava-fountain:config",
  defaultConfig: DEFAULT_LAVA_FOUNTAIN_PREFS,
  getDefaultConfig: getDefaultLavaFountainPrefs,
  maxHistory: 100,
  parseConfig: parseLavaFountainPreferences,
  parseHistoryPayload: parseLavaFountainHistoryPayload,
  toHistoryPayload: (state) => {
    if (state.status !== "won") return null;
    return {
      mode: state.mode,
      preset: state.preset,
      rows: state.config.rows,
      cols: state.config.cols,
      topology: state.config.topology,
      wrap: state.config.wrap,
      seed: state.seed,
      dailyDate: state.dailyDate,
      campaignId: state.campaignId,
      moves: state.cursor,
      board: encodeBoardBits(state.initialBoard),
      mv: encodeMoveIndices(
        state.moves.slice(0, state.cursor).map((m) => m.index),
        state.config.rows * state.config.cols,
      ),
      parMoves: state.parMoves,
      elapsedMs: state.elapsedMs,
      won: true,
    };
  },
});

const FORGED_BOARDS_KEY = "lava-fountain:forged-boards";
export const MAX_SAVED_FORGED_BOARDS = 50;

/** Strict parser for a saved forged board entry. Throws ParseError if corrupt. */
export function parseSavedForgedBoard(raw: unknown): SavedForgedBoard {
  const source = parseRecord(raw, "forgedBoard");
  const configSource = parseRecord(source.config, "forgedBoard.config");
  const rows = parseIntegerInRange(configSource.rows, 2, 16, "forgedBoard.config.rows");
  const cols = parseIntegerInRange(configSource.cols, 2, 16, "forgedBoard.config.cols");
  const total = rows * cols;
  const board = parseArray(
    source.board,
    (cell, p) => parseIntegerInRange(cell, 0, 1, p),
    "forgedBoard.board",
  );
  if (board.length !== total) throw new ParseError("forgedBoard.board", "wrong length");
  const createdAt = parseFiniteNumber(source.createdAt, "forgedBoard.createdAt");
  if (createdAt < 0) throw new ParseError("forgedBoard.createdAt", "must be non-negative");
  return {
    id: parseNonEmptyString(source.id, "forgedBoard.id"),
    name: parseString(source.name, "forgedBoard.name"),
    config: {
      rows,
      cols,
      topology: parseEnum(configSource.topology, TOPOLOGIES, "forgedBoard.config.topology"),
      wrap: parseBoolean(configSource.wrap, "forgedBoard.config.wrap"),
    },
    board,
    parMoves: parseNonNegInt(source.parMoves, "forgedBoard.parMoves"),
    createdAt,
  };
}

export async function loadSavedForgedBoards(
  store: KeyValueStore = idbKeyValueStore,
): Promise<SavedForgedBoard[]> {
  const loaded = await store.get<unknown>(FORGED_BOARDS_KEY);
  if (loaded === null) return [];
  if (!Array.isArray(loaded)) {
    reportRestoreIssue("forged-boards");
    return [];
  }
  const out: SavedForgedBoard[] = [];
  let dropped = false;
  for (const item of loaded) {
    try {
      out.push(parseSavedForgedBoard(item));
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

export async function persistSavedForgedBoards(
  boards: SavedForgedBoard[],
  store: KeyValueStore = idbKeyValueStore,
): Promise<void> {
  await store.set(FORGED_BOARDS_KEY, boards.slice(0, MAX_SAVED_FORGED_BOARDS));
}
