import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { resetIdbCacheForTests } from "./idb";
import { createLocalStore, type StorageLike } from "./localStore";

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `test:local-store:${keyCounter}`;
}

function createFakeStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error("storage blocked");
    },
    setItem: () => {
      throw new Error("storage blocked");
    },
    removeItem: () => {
      throw new Error("storage blocked");
    },
  };
}

function stubFakeIndexedDb(stored: Map<string, unknown>): { openCount: () => number } {
  let opens = 0;
  vi.stubGlobal("indexedDB", {
    open: () => {
      opens += 1;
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
              put: (rec: { key: string; value: unknown }) => {
                stored.set(rec.key, rec.value);
                queueMicrotask(() => tx.oncomplete?.());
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
  return { openCount: () => opens };
}

async function flushAsync(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("createLocalStore", () => {
  afterEach(() => {
    resetIdbCacheForTests();
    vi.unstubAllGlobals();
  });

  it("reads JSON values synchronously and falls back to the default when absent", () => {
    const storage = createFakeStorage();
    const store = createLocalStore<number>({
      key: nextKey(),
      defaultValue: 1,
      storage,
    });
    expect(store.getSnapshot()).toBe(1);

    const seeded = createFakeStorage({ "seed:a": JSON.stringify(42) });
    const seededStore = createLocalStore<number>({
      key: "seed:a",
      defaultValue: 1,
      storage: seeded,
    });
    expect(seededStore.getSnapshot()).toBe(42);
  });

  it("falls back to the default on corrupt JSON or rejected parse", () => {
    const corrupt = createLocalStore<number>({
      key: "corrupt:value",
      defaultValue: 7,
      storage: createFakeStorage({ "corrupt:value": "{not json" }),
    });
    expect(corrupt.getSnapshot()).toBe(7);

    const rejected = createLocalStore<boolean>({
      key: "rejected:value",
      defaultValue: false,
      parse: (raw) => {
        if (typeof raw !== "boolean") throw new Error("invalid");
        return raw;
      },
      storage: createFakeStorage({ "rejected:value": JSON.stringify("nope") }),
    });
    expect(rejected.getSnapshot()).toBe(false);
  });

  it("writes through, notifies subscribers, and keeps snapshot references stable", () => {
    const key = nextKey();
    const storage = createFakeStorage();
    const store = createLocalStore<{ level: number }>({
      key,
      defaultValue: { level: 1 },
      storage,
    });

    const listener = vi.fn();
    store.subscribe(listener);

    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);

    store.set({ level: 3 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.data.get(key)).toBe(JSON.stringify({ level: 3 }));

    const second = store.getSnapshot();
    expect(second).toEqual({ level: 3 });
    expect(store.getSnapshot()).toBe(second);

    store.set((prev) => ({ level: prev.level + 1 }));
    expect(store.getSnapshot()).toEqual({ level: 4 });
    expect(listener).toHaveBeenCalledTimes(2);

    const flag = createLocalStore<boolean>({
      key: nextKey(),
      defaultValue: false,
      storage: createFakeStorage(),
    });
    const flagListener = vi.fn();
    flag.subscribe(flagListener);
    flag.set(true);
    flag.set(true);
    expect(flagListener).toHaveBeenCalledTimes(1);
  });

  it("degrades to an in-memory session store when localStorage throws", () => {
    const key = nextKey();
    const store = createLocalStore<boolean>({
      key,
      defaultValue: false,
      storage: createThrowingStorage(),
    });

    expect(store.getSnapshot()).toBe(false);
    expect(() => store.set(true)).not.toThrow();
    expect(store.getSnapshot()).toBe(true);
  });

  it("uses the in-memory fallback when no storage is available (Node/SSR)", () => {
    const key = nextKey();
    const store = createLocalStore<string>({ key, defaultValue: "a" });
    expect(store.getSnapshot()).toBe("a");
    store.set("b");
    expect(store.getSnapshot()).toBe("b");
  });

  it("migrates a legacy IndexedDB record once, then deletes it", async () => {
    const legacyKey = "legacy:config";
    const stored = new Map<string, unknown>([[legacyKey, { level: 2 }]]);
    stubFakeIndexedDb(stored);
    vi.stubGlobal("window", {});

    const key = nextKey();
    const storage = createFakeStorage();
    const store = createLocalStore<{ level: number }>({
      key,
      defaultValue: { level: 1 },
      parse: (raw) => ({ level: (raw as { level?: number }).level ?? 1 }),
      legacyIdbKey: legacyKey,
      storage,
    });

    const listener = vi.fn();
    expect(store.getSnapshot()).toEqual({ level: 1 });
    store.subscribe(listener);
    await flushAsync();

    expect(storage.data.get(key)).toBe(JSON.stringify({ level: 2 }));
    expect(store.getSnapshot()).toEqual({ level: 2 });
    expect(listener).toHaveBeenCalled();
    expect(stored.has(legacyKey)).toBe(false);
  });

  it("skips legacy migration when the user already changed the value", async () => {
    const legacyKey = "legacy:user-first";
    const stored = new Map<string, unknown>([[legacyKey, 2]]);
    stubFakeIndexedDb(stored);
    vi.stubGlobal("window", {});

    const key = nextKey();
    const storage = createFakeStorage();
    const store = createLocalStore<number>({
      key,
      defaultValue: 1,
      legacyIdbKey: legacyKey,
      storage,
    });

    store.set(5);
    await flushAsync();

    expect(store.getSnapshot()).toBe(5);
    expect(storage.data.get(key)).toBe(JSON.stringify(5));
    expect(stored.get(legacyKey)).toBe(2);
  });

  it("skips legacy migration when a localStorage value already exists", async () => {
    const legacyKey = "legacy:storage-wins";
    const stored = new Map<string, unknown>([[legacyKey, 2]]);
    stubFakeIndexedDb(stored);
    vi.stubGlobal("window", {});

    const key = nextKey();
    const storage = createFakeStorage({ [key]: JSON.stringify(9) });
    const store = createLocalStore<number>({
      key,
      defaultValue: 1,
      legacyIdbKey: legacyKey,
      storage,
    });

    expect(store.getSnapshot()).toBe(9);
    store.subscribe(() => {});
    await flushAsync();

    expect(store.getSnapshot()).toBe(9);
    expect(storage.data.get(key)).toBe(JSON.stringify(9));
    expect(stored.get(legacyKey)).toBe(2);
  });

  it("never touches IndexedDB migration without a window (SSR)", async () => {
    const legacyKey = "legacy:ssr";
    const stored = new Map<string, unknown>([[legacyKey, 2]]);
    const fakeIndexedDb = stubFakeIndexedDb(stored);

    const key = nextKey();
    const storage = createFakeStorage();
    const store = createLocalStore<number>({
      key,
      defaultValue: 1,
      legacyIdbKey: legacyKey,
      storage,
    });

    expect(store.getSnapshot()).toBe(1);
    store.subscribe(() => {});
    await flushAsync();

    expect(fakeIndexedDb.openCount()).toBe(0);
    expect(storage.data.has(key)).toBe(false);
  });
});
