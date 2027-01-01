import type { GameUiPreferences } from "./gameUiPrefs.types";

export type { GameUiPreferences };

export const DEFAULT_GAME_UI_PREFS: GameUiPreferences = {
  showDailyButton: false,
  showActionBar: true,
  showHintButton: false,
  showReplayBar: false,
  showGameOverBanner: true,
  keyboardShortcuts: true,
};

export function isMobileViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return (
    window.matchMedia("(max-width: 640px)").matches ||
    window.matchMedia("(pointer: coarse) and (hover: none)").matches
  );
}

/** Device-aware Interface defaults (keyboard shortcuts start off on mobile/touch viewports). */
export function getDefaultGameUiPrefs(): GameUiPreferences {
  return {
    ...DEFAULT_GAME_UI_PREFS,
    keyboardShortcuts: !isMobileViewport(),
  };
}
