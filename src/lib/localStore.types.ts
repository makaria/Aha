/**
 * Minimal subset of the Web Storage API used by local stores. Injectable so tests and
 * non-browser contexts never depend on `window.localStorage`.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocalStoreOptions<T> {
  /** localStorage key holding the JSON-encoded value. */
  key: string;
  defaultValue: T;
  /** Optional lazy default factory (e.g. device-aware defaults) used when storage is absent or unreadable. */
  getDefaultValue?: () => T;
  /** Parses the decoded JSON into T. Throwing falls back to the default without touching stored data. */
  parse?: (raw: unknown) => T;
  /** Called when decoding or parsing the stored value fails; stored data is left untouched. */
  onParseError?: (error: unknown) => void;
  /** Storage override (defaults to `window.localStorage` when available, else an in-memory fallback). */
  storage?: StorageLike;
}

export interface LocalStore<T> {
  readonly key: string;
  readonly defaultValue: T;
  /** Synchronous, referentially stable snapshot for `useSyncExternalStore`. */
  getSnapshot(): T;
  subscribe(listener: () => void): () => void;
  set(next: T | ((prev: T) => T)): void;
}
