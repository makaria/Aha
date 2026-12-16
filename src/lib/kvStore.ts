import { idbDeleteConfig, idbGetConfig, idbSetConfig } from "./idb";
import type { StorageLike } from "./localStore.types";

/**
 * Minimal key/value persistence port. Lets single-key collections (e.g. Lava Fountain's forged
 * boards) go through a seam instead of reaching for the IndexedDB helpers directly, so they can be
 * swapped for an in-memory store in tests.
 */
export interface KeyValueStore {
  get: <T>(key: string) => Promise<T | null>;
  set: <T>(key: string, value: T) => Promise<void>;
}

export const idbKeyValueStore: KeyValueStore = {
  get: (key) => idbGetConfig(key),
  set: (key, value) => idbSetConfig(key, value),
};

function resolveLocalStorage(explicit?: StorageLike): StorageLike | null {
  if (explicit) return explicit;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * localStorage-backed KeyValueStore (JSON-encoded values) for small settings such as the PWA
 * update flags. Falls back to an in-memory map when storage is missing/blocked, and reads through
 * to a legacy IndexedDB `config` record once when the localStorage key is absent (migrating it
 * and deleting the old record). Complex collections (forged boards) stay on `idbKeyValueStore`.
 */
export function createLocalStorageKeyValueStore(storage?: StorageLike): KeyValueStore {
  const resolved = resolveLocalStorage(storage);
  const memoryValues = new Map<string, string>();

  function readRaw(key: string): string | null {
    if (resolved) {
      try {
        const value = resolved.getItem(key);
        if (value !== null) return value;
      } catch {
        // Fall through to the in-memory copy.
      }
    }
    return memoryValues.get(key) ?? null;
  }

  function writeRaw(key: string, value: string): void {
    if (resolved) {
      try {
        resolved.setItem(key, value);
        memoryValues.delete(key);
        return;
      } catch {
        // Fall through to the in-memory copy.
      }
    }
    memoryValues.set(key, value);
  }

  return {
    async get<T>(key: string): Promise<T | null> {
      const raw = readRaw(key);
      if (raw !== null) {
        try {
          return JSON.parse(raw) as T;
        } catch {
          return null;
        }
      }
      if (typeof window === "undefined") return null;

      const legacy = await idbGetConfig<T>(key);
      if (legacy === null || legacy === undefined) return null;
      try {
        writeRaw(key, JSON.stringify(legacy));
      } catch {
        return legacy;
      }
      await idbDeleteConfig(key);
      return legacy;
    },
    async set<T>(key: string, value: T): Promise<void> {
      try {
        writeRaw(key, JSON.stringify(value));
      } catch {
        // Non-serializable value: ignore the write.
      }
    },
  };
}

export const localStorageKeyValueStore: KeyValueStore = createLocalStorageKeyValueStore();

export function createInMemoryKeyValueStore(initial: Record<string, unknown> = {}): KeyValueStore {
  const data = new Map<string, unknown>(Object.entries(initial));
  return {
    async get<T>(key: string): Promise<T | null> {
      return data.has(key) ? (data.get(key) as T) : null;
    },
    async set<T>(key: string, value: T): Promise<void> {
      data.set(key, value);
    },
  };
}
