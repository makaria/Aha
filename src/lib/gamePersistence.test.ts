import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { bestWinValue, createGamePersistence, createInMemoryPersistence } from "./gamePersistence";
import { resetIdbCacheForTests } from "./idb";
import { parseOptionalNonNegInt } from "./searchParams";

function stubFakeIndexedDb(stored: Map<string, unknown>): void {
  vi.stubGlobal("indexedDB", {
    open: () => {
      const db = {
        objectStoreNames: { contains: () => true },
        onclose: null,
        onversionchange: null,
        close: () => {},
        transaction: () => {
          const tx = {
            oncomplete: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onabort: null as (() => void) | null,
            objectStore: () => ({
              get: (key: string) => {
                const req = {
                  result: stored.has(key) ? { key, value: stored.get(key) } : undefined,
                  onsuccess: null as (() => void) | null,
                  onerror: null as (() => void) | null,
                };
                queueMicrotask(() => req.onsuccess?.());
                return req;
              },
              delete: (key: string) => {
                stored.delete(key);
                queueMicrotask(() => tx.oncomplete?.());
              },
            }),
          };
          return tx;
        },
      };
      const req = {
        result: db,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });
}

async function flushAsync(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("shared searchParams & gamePersistence", () => {
  afterEach(() => {
    resetIdbCacheForTests();
    vi.unstubAllGlobals();
  });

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
    expect(await persistence.loadHistory()).toEqual([]);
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

  it("migrates a legacy IndexedDB game config into the local store", async () => {
    const legacyKey = "migrate-game:config";
    const stored = new Map<string, unknown>([[legacyKey, { level: 4 }]]);
    stubFakeIndexedDb(stored);
    vi.stubGlobal("window", {});

    const persistence = createGamePersistence<
      { level: number; mode: string },
      { score: number },
      { done: boolean; score: number }
    >({
      gameId: "migrate-game",
      configKey: legacyKey,
      defaultConfig: { level: 1, mode: "a" },
      toHistoryPayload: () => null,
    });

    expect(await persistence.loadConfig()).toEqual({ level: 1, mode: "a" });
    await flushAsync();
    expect(await persistence.loadConfig()).toEqual({ level: 4, mode: "a" });
    expect(stored.has(legacyKey)).toBe(false);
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

    const history = await persistence.loadHistory();
    expect(history).toHaveLength(1);
    expect(history[0].score).toBe(42);

    await persistence.clearHistory();
    expect(await persistence.loadHistory()).toEqual([]);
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
