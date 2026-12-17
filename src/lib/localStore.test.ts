import { describe, expect, it, vi } from "vite-plus/test";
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

describe("createLocalStore", () => {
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

    const onParseError = vi.fn();
    const rejectedStorage = createFakeStorage({ "rejected:value": JSON.stringify("nope") });
    const rejected = createLocalStore<boolean>({
      key: "rejected:value",
      defaultValue: false,
      parse: (raw) => {
        if (typeof raw !== "boolean") throw new Error("invalid");
        return raw;
      },
      onParseError,
      storage: rejectedStorage,
    });
    expect(rejected.getSnapshot()).toBe(false);
    expect(onParseError).toHaveBeenCalledTimes(1);
    // Raw stored data is preserved for recovery; only the in-memory snapshot falls back.
    expect(rejectedStorage.data.get("rejected:value")).toBe(JSON.stringify("nope"));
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
});
