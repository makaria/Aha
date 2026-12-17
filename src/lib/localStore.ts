import type { LocalStore, LocalStoreOptions, StorageLike } from "./localStore.types";

export type { LocalStore, LocalStoreOptions, StorageLike };

/** In-memory fallback shared by every store when localStorage is missing/blocked. */
const memoryValues = new Map<string, string>();

/** Test-only hook clearing the in-memory fallback map shared across stores. */
export function resetLocalStoreMemoryForTests(): void {
  memoryValues.clear();
}

function resolveStorage(explicit?: StorageLike): StorageLike | null {
  if (explicit) return explicit;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readRaw(storage: StorageLike | null, key: string): string | null {
  if (storage) {
    try {
      const value = storage.getItem(key);
      if (value !== null) return value;
    } catch {
      // Fall through to the in-memory copy.
    }
  }
  return memoryValues.get(key) ?? null;
}

function writeRaw(storage: StorageLike | null, key: string, value: string): void {
  if (storage) {
    try {
      storage.setItem(key, value);
      memoryValues.delete(key);
      return;
    } catch {
      // Fall through to the in-memory copy.
    }
  }
  memoryValues.set(key, value);
}

/**
 * Synchronously readable single-value store backed by localStorage (JSON-encoded), with an
 * in-memory fallback when storage is blocked. Usable outside React via `getSnapshot`/`set`
 * and inside React via `useLocalStore`.
 */
export function createLocalStore<T>(options: LocalStoreOptions<T>): LocalStore<T> {
  const { key, defaultValue } = options;
  const parse = options.parse ?? ((raw: unknown) => raw as T);
  const onParseError = options.onParseError;
  const storage = resolveStorage(options.storage);
  const listeners = new Set<() => void>();

  let loaded = false;
  let cached: T = defaultValue;

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function discardStored(): void {
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore storage removal failures.
      }
    }
    memoryValues.delete(key);
  }

  function loadFromStorage(): T {
    const raw = readRaw(storage, key);
    if (raw === null) return defaultValue;
    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch (error) {
      onParseError?.(error);
      discardStored();
      return defaultValue;
    }
    try {
      return parse(decoded);
    } catch (error) {
      onParseError?.(error);
      discardStored();
      return defaultValue;
    }
  }

  function ensureLoaded(): void {
    if (loaded) return;
    loaded = true;
    cached = loadFromStorage();
  }

  return {
    key,
    defaultValue,
    getSnapshot(): T {
      ensureLoaded();
      return cached;
    },
    subscribe(listener: () => void): () => void {
      ensureLoaded();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: T | ((prev: T) => T)): void {
      ensureLoaded();
      const value = typeof next === "function" ? (next as (prev: T) => T)(cached) : next;
      if (Object.is(value, cached)) return;
      cached = value;
      try {
        writeRaw(storage, key, JSON.stringify(value));
      } catch {
        // Non-serializable value: keep the session-only in-memory update.
      }
      notify();
    },
  };
}
