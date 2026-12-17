import { bestWinValue, createGamePersistence } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS } from "@/lib/gameUiPrefs";
import {
  ParseError,
  parseArray,
  parseBoolean,
  parseEnum,
  parseFiniteNumber,
  parseIntegerInRange,
  parseNonNegInt,
  parseRecord,
  parseUiPrefs,
  parseWithDefault,
} from "@/lib/parse";
import { maxMinesForBoard, MAX_DIM, MIN_DIM, PRESETS } from "./board";
import type {
  MineSweeperConfig,
  MineSweeperHistoryEntry,
  MineSweeperState,
  PresetId,
} from "./types";

export type MineSweeperHistoryPayload = Omit<MineSweeperHistoryEntry, "id" | "playedAt">;

export const DEFAULT_MINE_SWEEPER_CONFIG: MineSweeperConfig = {
  preset: "beginner",
  rows: PRESETS.beginner.rows,
  cols: PRESETS.beginner.cols,
  mines: PRESETS.beginner.mines,
  noGuess: true,
  showProbabilities: false,
  showDeduced: false,
  showSolverMind: false,
  ...DEFAULT_GAME_UI_PREFS,
};

const PRESET_IDS = ["beginner", "intermediate", "expert", "custom"] as const;

/** Strict parser for persisted Mine Sweeper settings. Missing fields use defaults; bad values throw. */
export function parseMineSweeperConfig(raw: unknown): MineSweeperConfig {
  const source = parseRecord(raw, "config");
  const defaults = DEFAULT_MINE_SWEEPER_CONFIG;
  const preset = parseWithDefault(
    source.preset,
    (v, p) => parseEnum(v, PRESET_IDS, p),
    defaults.preset,
    "config.preset",
  );
  let rows: number;
  let cols: number;
  let mines: number;
  if (preset === "custom") {
    rows = parseWithDefault(
      source.rows,
      (v, p) => parseIntegerInRange(v, MIN_DIM, MAX_DIM, p),
      defaults.rows,
      "config.rows",
    );
    cols = parseWithDefault(
      source.cols,
      (v, p) => parseIntegerInRange(v, MIN_DIM, MAX_DIM, p),
      defaults.cols,
      "config.cols",
    );
    mines = parseWithDefault(
      source.mines,
      (v, p) => parseIntegerInRange(v, 1, maxMinesForBoard(rows, cols), p),
      defaults.mines,
      "config.mines",
    );
  } else {
    const spec = PRESETS[preset];
    rows = spec.rows;
    cols = spec.cols;
    mines = spec.mines;
    if (source.rows !== undefined) {
      const value = parseIntegerInRange(source.rows, MIN_DIM, MAX_DIM, "config.rows");
      if (value !== rows) throw new ParseError("config.rows", "does not match preset");
    }
    if (source.cols !== undefined) {
      const value = parseIntegerInRange(source.cols, MIN_DIM, MAX_DIM, "config.cols");
      if (value !== cols) throw new ParseError("config.cols", "does not match preset");
    }
    if (source.mines !== undefined) {
      const value = parseIntegerInRange(
        source.mines,
        1,
        maxMinesForBoard(rows, cols),
        "config.mines",
      );
      if (value !== mines) throw new ParseError("config.mines", "does not match preset");
    }
  }
  return {
    preset,
    rows,
    cols,
    mines,
    noGuess: parseWithDefault(source.noGuess, parseBoolean, defaults.noGuess, "config.noGuess"),
    showProbabilities: parseWithDefault(
      source.showProbabilities,
      parseBoolean,
      defaults.showProbabilities,
      "config.showProbabilities",
    ),
    showDeduced: parseWithDefault(
      source.showDeduced,
      parseBoolean,
      defaults.showDeduced,
      "config.showDeduced",
    ),
    showSolverMind: parseWithDefault(
      source.showSolverMind,
      parseBoolean,
      defaults.showSolverMind,
      "config.showSolverMind",
    ),
    ...parseUiPrefs(source, defaults, "config"),
  };
}

/** Strict parser for a restored Mine Sweeper history payload. Throws ParseError if corrupt. */
export function parseMineSweeperHistoryPayload(raw: unknown): MineSweeperHistoryPayload {
  const source = parseRecord(raw, "history");
  const rows = parseIntegerInRange(source.rows, MIN_DIM, MAX_DIM, "history.rows");
  const cols = parseIntegerInRange(source.cols, MIN_DIM, MAX_DIM, "history.cols");
  const cells = rows * cols;
  const moves =
    source.moves === undefined
      ? undefined
      : parseArray(
          source.moves,
          (v, p) => parseIntegerInRange(v, -cells, cells - 1, p),
          "history.moves",
        );
  if (moves !== undefined && moves.length > cells * 2) {
    throw new ParseError("history.moves", "too many moves");
  }
  return {
    seed: parseNonNegInt(source.seed, "history.seed"),
    preset: parseEnum(source.preset, PRESET_IDS, "history.preset"),
    rows,
    cols,
    mines: parseIntegerInRange(source.mines, 1, maxMinesForBoard(rows, cols), "history.mines"),
    noGuess: parseBoolean(source.noGuess, "history.noGuess"),
    outcome: parseEnum(source.outcome, ["win", "lose"] as const, "history.outcome"),
    elapsedMs: parseFiniteNumber(source.elapsedMs, "history.elapsedMs"),
    threeBv: parseNonNegInt(source.threeBv, "history.threeBv"),
    clicks: parseNonNegInt(source.clicks, "history.clicks"),
    firstClickIdx: parseIntegerInRange(
      source.firstClickIdx,
      -1,
      cells - 1,
      "history.firstClickIdx",
    ),
    ...(moves !== undefined ? { moves } : {}),
  };
}

export const mineSweeperPersistence = createGamePersistence<
  MineSweeperConfig,
  MineSweeperHistoryPayload,
  MineSweeperState
>({
  gameId: "mine-sweeper",
  configKey: "mine-sweeper:config",
  defaultConfig: DEFAULT_MINE_SWEEPER_CONFIG,
  maxHistory: 100,
  parseConfig: parseMineSweeperConfig,
  parseHistoryPayload: parseMineSweeperHistoryPayload,
  toHistoryPayload: (state) => {
    if (state.status !== "win" && state.status !== "lose") return null;
    return {
      seed: state.seed,
      preset: state.preset,
      rows: state.rows,
      cols: state.cols,
      mines: state.minesCount,
      noGuess: state.noGuess,
      outcome: state.status,
      elapsedMs: state.elapsedMs,
      threeBv: state.threeBv,
      clicks: state.clicks,
      firstClickIdx: state.firstClickIdx,
      moves: state.moves.slice(0, state.cursor),
    };
  },
});

export function computeBestTimeMs(
  history: MineSweeperHistoryEntry[],
  preset: PresetId,
  rows: number,
  cols: number,
  mines: number,
): number | undefined {
  return bestWinValue(
    history,
    (e) =>
      e.outcome === "win" &&
      e.preset === preset &&
      e.rows === rows &&
      e.cols === cols &&
      e.mines === mines &&
      e.elapsedMs > 0,
    (e) => e.elapsedMs,
  );
}
