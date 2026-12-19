import { bestWinValue, createGamePersistence } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS, type GameUiPreferences } from "@/lib/gameUiPrefs";
import {
  ParseError,
  parseArray,
  parseBoolean,
  parseEnum,
  parseIntegerInRange,
  parseNonNegInt,
  parseRecord,
  parseUiPrefs,
  parseWithDefault,
} from "@/lib/parse";
import { DEFAULT_GRID_SIZE, MAX_GRID_SIZE, MIN_GRID_SIZE } from "./game";
import { DIFFICULTIES, type ChatNoirState, type Difficulty } from "./types";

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
}

export interface ChatNoirHistoryPayload {
  seed: number;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  outcome: "win" | "lose";
  movesCount: number;
  moves: number[];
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
  ...DEFAULT_GAME_UI_PREFS,
};

/** Strict parser for persisted Chat Noir settings. Missing fields use defaults; bad values throw. */
export function parseChatNoirConfig(raw: unknown): ChatNoirConfig {
  const source = parseRecord(raw, "config");
  const defaults = DEFAULT_CHAT_NOIR_CONFIG;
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
    ...parseUiPrefs(source, defaults, "config"),
  };
}

/** Strict parser for a restored Chat Noir history payload. Throws ParseError if corrupt. */
export function parseChatNoirHistoryPayload(raw: unknown): ChatNoirHistoryPayload {
  const source = parseRecord(raw, "history");
  const rows = parseIntegerInRange(source.rows, MIN_GRID_SIZE, MAX_GRID_SIZE, "history.rows");
  const cols = parseIntegerInRange(source.cols, MIN_GRID_SIZE, MAX_GRID_SIZE, "history.cols");
  const cells = rows * cols;
  const moves = parseArray(
    source.moves,
    (v, p) => parseIntegerInRange(v, 0, cells - 1, p),
    "history.moves",
  );
  if (moves.length > cells) throw new ParseError("history.moves", "too many moves");
  return {
    seed: parseNonNegInt(source.seed, "history.seed"),
    difficulty: parseEnum(source.difficulty, DIFFICULTIES, "history.difficulty"),
    rows,
    cols,
    outcome: parseEnum(source.outcome, ["win", "lose"] as const, "history.outcome"),
    movesCount: parseNonNegInt(source.movesCount, "history.movesCount"),
    moves,
  };
}

export const chatNoirPersistence = createGamePersistence<
  ChatNoirConfig,
  ChatNoirHistoryPayload,
  ChatNoirState
>({
  gameId: "chat-noir",
  configKey: "chat-noir:config",
  defaultConfig: DEFAULT_CHAT_NOIR_CONFIG,
  maxHistory: 100,
  parseConfig: parseChatNoirConfig,
  parseHistoryPayload: parseChatNoirHistoryPayload,
  toHistoryPayload: (state) => {
    if (state.status === "playing") return null;
    return {
      seed: state.seed,
      difficulty: state.difficulty,
      rows: state.rows,
      cols: state.cols,
      outcome: state.status,
      movesCount: state.cursor,
      moves: state.moves.slice(0, state.cursor),
    };
  },
});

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
