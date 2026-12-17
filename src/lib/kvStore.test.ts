import { describe, expect, it } from "vite-plus/test";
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

describe("createLocalStorageKeyValueStore", () => {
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
});
