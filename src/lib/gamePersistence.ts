import {
  idbAddHistory,
  idbClearHistory,
  idbDeleteHistoryEntry,
  idbGetConfig,
  idbListHistory,
  idbSetConfig,
  isIdbAvailable,
} from "./idb";
import { createLocalStore } from "./localStore";
import { toParseError } from "./parse";
import { reportRestoreIssue } from "./restoreNotice";

export interface UnreadableHistoryEntry {
  id: number;
  playedAt: number;
  unreadable: true;
}

export interface LoadedHistory<THistory> {
  entries: THistory[];
  unreadable: UnreadableHistoryEntry[];
}

export interface PersistenceAdapter<TConfig, THistory, TState> {
  isAvailable: () => Promise<boolean>;
  loadConfig: () => Promise<TConfig>;
  saveConfig: (config: TConfig) => Promise<void>;
  loadActiveSession: () => Promise<unknown | null>;
  saveActiveSession: (snapshot: unknown | null) => Promise<void>;
  loadHistory: (limit?: number) => Promise<LoadedHistory<THistory>>;
  recordGame: (state: TState) => Promise<THistory | null>;
  deleteHistoryEntry: (id: number) => Promise<void>;
  clearHistory: () => Promise<void>;
}

export interface GamePersistenceSpec<TConfig extends object, TPayload extends object, TState> {
  gameId: string;
  configKey: string;
  defaultConfig: TConfig;
  maxHistory?: number;
  /** Strict parser for stored config JSON. Throwing falls back to defaults without touching storage. */
  parseConfig?: (raw: unknown) => TConfig;
  /** Strict parser for a restored history payload. Throwing discards the corrupt row. */
  parseHistoryPayload?: (raw: unknown) => TPayload;
  toHistoryPayload: (state: TState) => TPayload | null;
}

/**
 * The single history length the UI loads, keeps in memory, and surfaces for stats. Keeping this
 * one constant in the persistence module removes the drift between the in-memory slice and the
 * IndexedDB read that previously disagreed (50 vs 100).
 */
export const DEFAULT_HISTORY_LIMIT = 100;

/**
 * Shared "best winning run on this board" reduction. Games express their own board-identity
 * predicate and metric, but the win-only + minimum logic lives once.
 */
export function bestWinValue<T>(
  history: readonly T[],
  predicate: (entry: T) => boolean,
  metric: (entry: T) => number,
): number | undefined {
  let best: number | undefined;
  for (const entry of history) {
    if (!predicate(entry)) continue;
    const value = metric(entry);
    if (best === undefined || value < best) best = value;
  }
  return best;
}

/**
 * Factory producing a typed IndexedDB PersistenceAdapter for any Aha! game,
 * eliminating per-game CRUD boilerplate while keeping an in-memory adapter trivially substitutable.
 * Stored JSON is parsed strictly at restore time; values that fail parsing are excluded from
 * app state while raw stored data stays untouched, and a user-facing restore notice is reported.
 */
export function createGamePersistence<TConfig extends object, TPayload extends object, TState>(
  spec: GamePersistenceSpec<TConfig, TPayload, TState>,
): PersistenceAdapter<TConfig, TPayload & { id: number; playedAt: number }, TState> {
  const {
    gameId,
    configKey,
    defaultConfig,
    maxHistory = 100,
    parseConfig,
    parseHistoryPayload,
    toHistoryPayload,
  } = spec;
  const sessionKey = `${gameId}:active-session`;
  const configStore = createLocalStore<TConfig>({
    key: configKey,
    defaultValue: defaultConfig,
    parse: parseConfig ?? ((raw: unknown) => raw as TConfig),
    onParseError: () => reportRestoreIssue("config"),
  });

  return {
    isAvailable: isIdbAvailable,
    async loadConfig(): Promise<TConfig> {
      return configStore.getSnapshot();
    },
    async saveConfig(config: TConfig): Promise<void> {
      configStore.set(config);
    },
    async loadActiveSession(): Promise<unknown | null> {
      return idbGetConfig<unknown>(sessionKey);
    },
    async saveActiveSession(snapshot: unknown | null): Promise<void> {
      await idbSetConfig(sessionKey, snapshot);
    },
    async loadHistory(
      limit = DEFAULT_HISTORY_LIMIT,
    ): Promise<LoadedHistory<TPayload & { id: number; playedAt: number }>> {
      const rows = await idbListHistory<TPayload>(gameId, limit);
      const entries: Array<TPayload & { id: number; playedAt: number }> = [];
      const unreadable: UnreadableHistoryEntry[] = [];
      for (const row of rows) {
        try {
          const payload = parseHistoryPayload
            ? parseHistoryPayload(row.data)
            : (row.data as TPayload);
          entries.push({ id: row.id, playedAt: row.playedAt, ...payload });
        } catch (error) {
          toParseError(error);
          reportRestoreIssue("history");
          // Keep the raw stored row untouched for recovery; expose it as an unreadable
          // entry so the user can still see and delete it from history.
          unreadable.push({ id: row.id, playedAt: row.playedAt, unreadable: true });
        }
      }
      return { entries, unreadable };
    },
    async recordGame(state: TState): Promise<(TPayload & { id: number; playedAt: number }) | null> {
      const payload = toHistoryPayload(state);
      if (!payload) return null;
      const id = await idbAddHistory(gameId, payload, maxHistory);
      if (id === null) return null;
      return { id, playedAt: Date.now(), ...payload };
    },
    async deleteHistoryEntry(id: number): Promise<void> {
      await idbDeleteHistoryEntry(id);
    },
    async clearHistory(): Promise<void> {
      await idbClearHistory(gameId);
    },
  };
}

/**
 * In-memory PersistenceAdapter. The second implementation behind the persistence seam, so
 * hydration/stats tests run without a browser and the seam is a real abstraction, not a singleton.
 */
export function createInMemoryPersistence<TConfig extends object, TPayload extends object, TState>(
  spec: GamePersistenceSpec<TConfig, TPayload, TState>,
): PersistenceAdapter<TConfig, TPayload & { id: number; playedAt: number }, TState> {
  const { defaultConfig, maxHistory = 100, toHistoryPayload } = spec;
  let config = defaultConfig;
  let activeSession: unknown | null = null;
  let history: Array<TPayload & { id: number; playedAt: number }> = [];
  let nextId = 1;

  return {
    async isAvailable(): Promise<boolean> {
      return true;
    },
    async loadConfig(): Promise<TConfig> {
      return config;
    },
    async saveConfig(next: TConfig): Promise<void> {
      config = next;
    },
    async loadActiveSession(): Promise<unknown | null> {
      return activeSession;
    },
    async saveActiveSession(snapshot: unknown | null): Promise<void> {
      activeSession = snapshot;
    },
    async loadHistory(
      limit = DEFAULT_HISTORY_LIMIT,
    ): Promise<LoadedHistory<TPayload & { id: number; playedAt: number }>> {
      return { entries: history.slice(0, limit), unreadable: [] };
    },
    async recordGame(state: TState): Promise<(TPayload & { id: number; playedAt: number }) | null> {
      const payload = toHistoryPayload(state);
      if (!payload) return null;
      const entry = { id: nextId++, playedAt: Date.now(), ...payload };
      history = [entry, ...history].slice(0, maxHistory);
      return entry;
    },
    async deleteHistoryEntry(id: number): Promise<void> {
      history = history.filter((entry) => entry.id !== id);
    },
    async clearHistory(): Promise<void> {
      history = [];
    },
  };
}
