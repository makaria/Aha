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

export interface RawLocalStorage {
  readRaw: (key: string) => string | null;
  writeRaw: (key: string, value: string) => void;
}

/**
 * Shared raw string storage helper over `localStorage` with an in-memory Map fallback when
 * storage is missing or blocked.
 */
export function createRawLocalStorage(
  explicit?: StorageLike,
  fallbackMap: Map<string, string> = memoryValues,
): RawLocalStorage {
  const storage = resolveStorage(explicit);
  return {
    readRaw(key: string): string | null {
      if (storage) {
        try {
          const value = storage.getItem(key);
          if (value !== null) return value;
        } catch {
          // Fall through to the in-memory copy.
        }
      }
      return fallbackMap.get(key) ?? null;
    },
    writeRaw(key: string, value: string): void {
      if (storage) {
        try {
          storage.setItem(key, value);
          fallbackMap.delete(key);
          return;
        } catch {
          // Fall through to the in-memory copy.
        }
      }
      fallbackMap.set(key, value);
    },
  };
}

/**
 * Synchronously readable single-value store backed by localStorage (JSON-encoded), with an
 * in-memory fallback when storage is blocked. Usable outside React via `getSnapshot`/`set`
 * and inside React via `useLocalStore`.
 */
export function createLocalStore<T>(options: LocalStoreOptions<T>): LocalStore<T> {
  const { key, defaultValue, getDefaultValue } = options;
  const parse = options.parse ?? ((raw: unknown) => raw as T);
  const onParseError = options.onParseError;
  const { readRaw, writeRaw } = createRawLocalStorage(options.storage);
  const listeners = new Set<() => void>();
  const resolveDefault = () => (getDefaultValue ? getDefaultValue() : defaultValue);

  let loaded = false;
  let cached: T = defaultValue;

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function loadFromStorage(): T {
    const raw = readRaw(key);
    if (raw === null) return resolveDefault();
    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch (error) {
      onParseError?.(error);
      return resolveDefault();
    }
    try {
      return parse(decoded);
    } catch (error) {
      onParseError?.(error);
      return resolveDefault();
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
        writeRaw(key, JSON.stringify(value));
      } catch {
        // Non-serializable value: keep the session-only in-memory update.
      }
      notify();
    },
  };
}
