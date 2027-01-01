import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_GAME_UI_PREFS, getDefaultGameUiPrefs, isMobileViewport } from "./gameUiPrefs";

function mockMatchMedia(matcher: (query: string) => boolean) {
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: matcher(query),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

describe("gameUiPrefs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("enables only Action Bar, Game Over Banner, and Keyboard Shortcuts by default on desktop", () => {
    expect(DEFAULT_GAME_UI_PREFS).toEqual({
      showDailyButton: false,
      showActionBar: true,
      showHintButton: false,
      showReplayBar: false,
      showGameOverBanner: true,
      keyboardShortcuts: true,
    });
    mockMatchMedia(() => false);
    expect(isMobileViewport()).toBe(false);
    expect(getDefaultGameUiPrefs()).toEqual(DEFAULT_GAME_UI_PREFS);
  });

  it("turns Keyboard Shortcuts off by default on narrow mobile viewports", () => {
    mockMatchMedia((query) => query === "(max-width: 640px)");
    expect(isMobileViewport()).toBe(true);
    expect(getDefaultGameUiPrefs()).toEqual({
      ...DEFAULT_GAME_UI_PREFS,
      keyboardShortcuts: false,
    });
  });

  it("turns Keyboard Shortcuts off by default on coarse-pointer touch devices", () => {
    mockMatchMedia((query) => query === "(pointer: coarse) and (hover: none)");
    expect(isMobileViewport()).toBe(true);
    expect(getDefaultGameUiPrefs()).toEqual({
      ...DEFAULT_GAME_UI_PREFS,
      keyboardShortcuts: false,
    });
  });
});
