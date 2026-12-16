import { describe, expect, it } from "vite-plus/test";
import {
  shallowEqualConfig,
  shouldHydrateGameFromConfig,
  shouldRestoreActiveSession,
} from "./useGameSession";

describe("shallowEqualConfig", () => {
  it("returns true for equal flat config objects", () => {
    expect(shallowEqualConfig({ preset: "5x5", wrap: false }, { preset: "5x5", wrap: false })).toBe(
      true,
    );
  });

  it("returns false when property values differ", () => {
    expect(shallowEqualConfig({ preset: "5x5", wrap: false }, { preset: "6x6", wrap: false })).toBe(
      false,
    );
  });

  it("returns false when key counts or key names differ", () => {
    expect(
      shallowEqualConfig({ preset: "5x5" } as Record<string, unknown>, {
        preset: "5x5",
        wrap: false,
      }),
    ).toBe(false);
    expect(shallowEqualConfig({ preset: "5x5" } as Record<string, unknown>, { size: "5x5" })).toBe(
      false,
    );
  });
});

describe("shouldHydrateGameFromConfig", () => {
  const baseConfig = { preset: "5x5", wrap: false };

  it("returns false when hydrated config matches previous config", () => {
    expect(
      shouldHydrateGameFromConfig({
        hasInitialUrlParams: false,
        userCommittedState: false,
        prevConfig: baseConfig,
        nextConfig: { ...baseConfig },
        canHydrateState: true,
      }),
    ).toBe(false);
  });

  it("returns true when persisted config differs, no URL params, no user commit, and canHydrateState is true", () => {
    expect(
      shouldHydrateGameFromConfig({
        hasInitialUrlParams: false,
        userCommittedState: false,
        prevConfig: baseConfig,
        nextConfig: { preset: "6x6", wrap: false },
        canHydrateState: true,
      }),
    ).toBe(true);
  });

  it("returns false when userCommittedState, hasInitialUrlParams, or !canHydrateState", () => {
    const changedConfig = { preset: "6x6", wrap: false };

    expect(
      shouldHydrateGameFromConfig({
        hasInitialUrlParams: false,
        userCommittedState: true,
        prevConfig: baseConfig,
        nextConfig: changedConfig,
        canHydrateState: true,
      }),
    ).toBe(false);

    expect(
      shouldHydrateGameFromConfig({
        hasInitialUrlParams: true,
        userCommittedState: false,
        prevConfig: baseConfig,
        nextConfig: changedConfig,
        canHydrateState: true,
      }),
    ).toBe(false);

    expect(
      shouldHydrateGameFromConfig({
        hasInitialUrlParams: false,
        userCommittedState: false,
        prevConfig: baseConfig,
        nextConfig: changedConfig,
        canHydrateState: false,
      }),
    ).toBe(false);
  });
});

describe("shouldRestoreActiveSession", () => {
  const eq = (a: { s?: number }, b: { s?: number }) => a.s === b.s;

  it("restores on bare route when hydratable and no user commit or replay params", () => {
    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: false,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 1 },
        savedBoardIdentity: { s: 2 },
        searchEquals: eq,
      }),
    ).toBe(true);
  });

  it("restores on URL with matching board identity, but skips when board identity differs or replay params exist", () => {
    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 42 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(true);

    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 99 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(false);

    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: true,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 42 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(false);
  });
});
