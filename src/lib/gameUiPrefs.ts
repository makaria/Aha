import type { GameUiPreferences } from "./gameUiPrefs.types";

export type { GameUiPreferences };

export const DEFAULT_GAME_UI_PREFS: GameUiPreferences = {
  showDailyButton: true,
  showActionBar: true,
  showHintButton: false,
  showReplayBar: false,
  showGameOverBanner: true,
  keyboardShortcuts: true,
};
