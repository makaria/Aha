import { bestWinValue, createGamePersistence } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS } from "@/lib/gameUiPrefs";
import { PRESETS } from "./board";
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

export const mineSweeperPersistence = createGamePersistence<
  MineSweeperConfig,
  MineSweeperHistoryPayload,
  MineSweeperState
>({
  gameId: "mine-sweeper",
  configKey: "mine-sweeper:config",
  defaultConfig: DEFAULT_MINE_SWEEPER_CONFIG,
  maxHistory: 100,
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
