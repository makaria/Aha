import { describe, expect, it } from "vite-plus/test";
import { shallowEqualConfig, shouldHydrateGameFromConfig } from "./useGameSession";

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
