import { bestWinValue, createGamePersistence } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS, type GameUiPreferences } from "@/lib/gameUiPrefs";
import { DEFAULT_GRID_SIZE } from "./game";
import type { ChatNoirState, Difficulty } from "./types";

export interface ChatNoirConfig extends GameUiPreferences {
  difficulty: Difficulty;
  rows: number;
  cols: number;
  showHeatmap: boolean;
  showPaths: boolean;
  showWhatIf: boolean;
  showMindSteps: boolean;
  showCoords: boolean;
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
  ...DEFAULT_GAME_UI_PREFS,
};

export const chatNoirPersistence = createGamePersistence<
  ChatNoirConfig,
  ChatNoirHistoryPayload,
  ChatNoirState
>({
  gameId: "chat-noir",
  configKey: "chat-noir:config",
  defaultConfig: DEFAULT_CHAT_NOIR_CONFIG,
  maxHistory: 100,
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
