import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { resetIdbCacheForTests } from "./idb";
import { createLocalStorageKeyValueStore } from "./kvStore";
import type { StorageLike } from "./localStore.types";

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

describe("createLocalStorageKeyValueStore", () => {
  afterEach(() => {
    resetIdbCacheForTests();
    vi.unstubAllGlobals();
  });

  it("round-trips JSON values through the injected storage", async () => {
    const storage = createFakeStorage();
    const store = createLocalStorageKeyValueStore(storage);

    await store.set("app:flag", true);
    expect(storage.data.get("app:flag")).toBe(JSON.stringify(true));
    await expect(store.get<boolean>("app:flag")).resolves.toBe(true);

    await store.set("app:value", { count: 3 });
    await expect(store.get<{ count: number }>("app:value")).resolves.toEqual({ count: 3 });
  });

  it("returns null for missing or corrupt values", async () => {
    const storage = createFakeStorage({ "app:corrupt": "{not json" });
    const store = createLocalStorageKeyValueStore(storage);

    await expect(store.get("app:missing")).resolves.toBeNull();
    await expect(store.get("app:corrupt")).resolves.toBeNull();
  });

  it("degrades to an in-memory map when storage throws", async () => {
    const store = createLocalStorageKeyValueStore(createThrowingStorage());
    await expect(store.get<boolean>("app:flag")).resolves.toBeNull();
    await store.set("app:flag", true);
    await expect(store.get<boolean>("app:flag")).resolves.toBe(true);
  });

  it("migrates a legacy IndexedDB record on read and deletes it", async () => {
    const legacyKey = "app:pwa-test-flag";
    const stored = new Map<string, unknown>([[legacyKey, true]]);
    stubFakeIndexedDb(stored);
    vi.stubGlobal("window", {});

    const storage = createFakeStorage();
    const store = createLocalStorageKeyValueStore(storage);

    await expect(store.get<boolean>(legacyKey)).resolves.toBe(true);
    expect(storage.data.get(legacyKey)).toBe(JSON.stringify(true));
    await flushAsync();
    expect(stored.has(legacyKey)).toBe(false);

    await expect(store.get<boolean>(legacyKey)).resolves.toBe(true);
  });
});
