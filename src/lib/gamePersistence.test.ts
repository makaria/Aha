import { describe, expect, it } from "vite-plus/test";
import { bestWinValue, createGamePersistence, createInMemoryPersistence } from "./gamePersistence";
import { parseOptionalNonNegInt } from "./searchParams";

describe("shared searchParams & gamePersistence", () => {
  it("parses valid non-negative integers and rejects invalid inputs", () => {
    expect(parseOptionalNonNegInt(0)).toBe(0);
    expect(parseOptionalNonNegInt("42")).toBe(42);
    expect(parseOptionalNonNegInt("")).toBeUndefined();
    expect(parseOptionalNonNegInt(-1)).toBeUndefined();
    expect(parseOptionalNonNegInt(3.14)).toBeUndefined();
    expect(parseOptionalNonNegInt("abc")).toBeUndefined();
    expect(parseOptionalNonNegInt(null)).toBeUndefined();
  });

  it("falls back cleanly when IndexedDB is unavailable in Node/test environment", async () => {
    const persistence = createGamePersistence<
      { level: number },
      { score: number },
      { done: boolean; score: number }
    >({
      gameId: "test-game",
      configKey: "test-game:config",
      defaultConfig: { level: 1 },
      toHistoryPayload: (s) => (s.done ? { score: s.score } : null),
    });

    expect(await persistence.isAvailable()).toBe(false);
    expect(await persistence.loadConfig()).toEqual({ level: 1 });
    expect(await persistence.loadActiveSession()).toBeNull();
    expect(await persistence.loadHistory()).toEqual({ entries: [], unreadable: [] });
    expect(await persistence.recordGame({ done: false, score: 0 })).toBeNull();
    expect(await persistence.recordGame({ done: true, score: 99 })).toBeNull();
  });

  it("persists config through the local store even when IndexedDB is unavailable", async () => {
    const persistence = createGamePersistence<
      { level: number },
      { score: number },
      { done: boolean; score: number }
    >({
      gameId: "local-config-game",
      configKey: "local-config-game:config",
      defaultConfig: { level: 1 },
      toHistoryPayload: (s) => (s.done ? { score: s.score } : null),
    });

    expect(await persistence.isAvailable()).toBe(false);
    expect(await persistence.loadConfig()).toEqual({ level: 1 });

    await persistence.saveConfig({ level: 5 });
    expect(await persistence.loadConfig()).toEqual({ level: 5 });

    // Active sessions and history still depend on IndexedDB.
    await persistence.saveActiveSession({ seed: 1 });
    expect(await persistence.loadActiveSession()).toBeNull();
  });

  it("hydrates config and history through the in-memory adapter without a browser", async () => {
    const persistence = createInMemoryPersistence<
      { level: number },
      { score: number },
      { done: boolean; score: number }
    >({
      gameId: "test-game",
      configKey: "test-game:config",
      defaultConfig: { level: 1 },
      toHistoryPayload: (s) => (s.done ? { score: s.score } : null),
    });

    expect(await persistence.isAvailable()).toBe(true);
    expect(await persistence.loadConfig()).toEqual({ level: 1 });

    await persistence.saveConfig({ level: 3 });
    expect(await persistence.loadConfig()).toEqual({ level: 3 });

    expect(await persistence.loadActiveSession()).toBeNull();
    await persistence.saveActiveSession({ seed: 123, moves: [1, 2] });
    expect(await persistence.loadActiveSession()).toEqual({ seed: 123, moves: [1, 2] });
    await persistence.saveActiveSession(null);
    expect(await persistence.loadActiveSession()).toBeNull();

    expect(await persistence.recordGame({ done: false, score: 0 })).toBeNull();
    const entry = await persistence.recordGame({ done: true, score: 42 });
    expect(entry).toMatchObject({ score: 42 });

    const loaded = await persistence.loadHistory();
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0].score).toBe(42);
    expect(loaded.unreadable).toEqual([]);

    await persistence.clearHistory();
    expect(await persistence.loadHistory()).toEqual({ entries: [], unreadable: [] });
  });

  it("deletes a single history entry by id", async () => {
    const persistence = createInMemoryPersistence<
      { level: number },
      { score: number },
      { done: boolean; score: number }
    >({
      gameId: "delete-single-entry-game",
      configKey: "delete-single-entry-game:config",
      defaultConfig: { level: 1 },
      toHistoryPayload: (s) => (s.done ? { score: s.score } : null),
    });

    const first = await persistence.recordGame({ done: true, score: 10 });
    const second = await persistence.recordGame({ done: true, score: 20 });
    expect(first && second).toBeTruthy();

    await persistence.deleteHistoryEntry(first!.id);
    const remaining = (await persistence.loadHistory()).entries;
    expect(remaining.map((entry) => entry.id)).toEqual([second!.id]);
    expect(remaining[0].score).toBe(20);

    await persistence.deleteHistoryEntry(99999);
    expect((await persistence.loadHistory()).entries).toHaveLength(1);
  });

  it("computes the best winning metric via the shared reduction", () => {
    const history = [
      { outcome: "win" as const, difficulty: "normal", movesCount: 12 },
      { outcome: "win" as const, difficulty: "normal", movesCount: 8 },
      { outcome: "win" as const, difficulty: "hard", movesCount: 5 },
      { outcome: "lose" as const, difficulty: "normal", movesCount: 3 },
    ];
    expect(
      bestWinValue(
        history,
        (e) => e.outcome === "win" && e.difficulty === "normal",
        (e) => e.movesCount,
      ),
    ).toBe(8);
  });
});
