import { idbGetConfig, idbSetConfig } from "./idb";
import { createRawLocalStorage } from "./localStore";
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

/**
 * localStorage-backed KeyValueStore (JSON-encoded values) for small settings such as the PWA
 * update flags. Falls back to an in-memory map when storage is missing/blocked. Complex
 * collections (forged boards) stay on `idbKeyValueStore`.
 */
export function createLocalStorageKeyValueStore(storage?: StorageLike): KeyValueStore {
  const { readRaw, writeRaw } = createRawLocalStorage(storage, storage ? new Map() : undefined);

  return {
    async get<T>(key: string): Promise<T | null> {
      const raw = readRaw(key);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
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
