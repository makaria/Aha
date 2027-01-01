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
  getConfig: () => TConfig;
  saveConfig: (config: TConfig) => void;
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
  /** Optional lazy default factory (e.g. device-aware defaults) used when storage is absent or unreadable. */
  getDefaultConfig?: () => TConfig;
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
    getDefaultConfig,
    maxHistory = 100,
    parseConfig,
    parseHistoryPayload,
    toHistoryPayload,
  } = spec;
  const sessionKey = `${gameId}:active-session`;
  const configStore = createLocalStore<TConfig>({
    key: configKey,
    defaultValue: defaultConfig,
    getDefaultValue: getDefaultConfig,
    parse: parseConfig ?? ((raw: unknown) => raw as TConfig),
    onParseError: () => reportRestoreIssue("config"),
  });

  return {
    isAvailable: isIdbAvailable,
    getConfig(): TConfig {
      return configStore.getSnapshot();
    },
    saveConfig(config: TConfig): void {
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

export interface InMemoryPersistenceInitial {
  rawConfig?: unknown;
  rawHistory?: Array<{ id: number; playedAt: number; data: unknown }>;
  activeSession?: unknown | null;
  available?: boolean;
}

/**
 * In-memory PersistenceAdapter. The second implementation behind the persistence seam, so
 * hydration/stats/corrupt-restore tests run without a browser and the seam is a real abstraction.
 */
export function createInMemoryPersistence<TConfig extends object, TPayload extends object, TState>(
  spec: GamePersistenceSpec<TConfig, TPayload, TState>,
  initial?: InMemoryPersistenceInitial,
): PersistenceAdapter<TConfig, TPayload & { id: number; playedAt: number }, TState> {
  const {
    defaultConfig,
    getDefaultConfig,
    maxHistory = DEFAULT_HISTORY_LIMIT,
    parseConfig,
    parseHistoryPayload,
    toHistoryPayload,
  } = spec;
  const resolveDefaultConfig = () => (getDefaultConfig ? getDefaultConfig() : defaultConfig);
  const available = initial?.available ?? true;
  let configLoaded = false;
  let config: TConfig = defaultConfig;
  let activeSession: unknown | null = initial?.activeSession ?? null;
  let rawHistory: Array<{ id: number; playedAt: number; data: unknown }> = initial?.rawHistory
    ? [...initial.rawHistory]
    : [];
  let nextId = rawHistory.reduce((max, row) => Math.max(max, row.id), 0) + 1;

  function ensureConfigLoaded(): void {
    if (configLoaded) return;
    configLoaded = true;
    if (initial && "rawConfig" in initial && initial.rawConfig !== undefined) {
      try {
        config = parseConfig ? parseConfig(initial.rawConfig) : (initial.rawConfig as TConfig);
      } catch (error) {
        toParseError(error);
        reportRestoreIssue("config");
        config = resolveDefaultConfig();
      }
    } else {
      config = resolveDefaultConfig();
    }
  }

  return {
    async isAvailable(): Promise<boolean> {
      return available;
    },
    getConfig(): TConfig {
      ensureConfigLoaded();
      return config;
    },
    saveConfig(next: TConfig): void {
      configLoaded = true;
      config = next;
    },
    async loadActiveSession(): Promise<unknown | null> {
      return available ? activeSession : null;
    },
    async saveActiveSession(snapshot: unknown | null): Promise<void> {
      if (!available) return;
      activeSession = snapshot;
    },
    async loadHistory(
      limit = DEFAULT_HISTORY_LIMIT,
    ): Promise<LoadedHistory<TPayload & { id: number; playedAt: number }>> {
      if (!available) return { entries: [], unreadable: [] };
      const entries: Array<TPayload & { id: number; playedAt: number }> = [];
      const unreadable: UnreadableHistoryEntry[] = [];
      for (const row of rawHistory.slice(0, limit)) {
        try {
          const payload = parseHistoryPayload
            ? parseHistoryPayload(row.data)
            : (row.data as TPayload);
          entries.push({ id: row.id, playedAt: row.playedAt, ...payload });
        } catch (error) {
          toParseError(error);
          reportRestoreIssue("history");
          unreadable.push({ id: row.id, playedAt: row.playedAt, unreadable: true });
        }
      }
      return { entries, unreadable };
    },
    async recordGame(state: TState): Promise<(TPayload & { id: number; playedAt: number }) | null> {
      if (!available) return null;
      const payload = toHistoryPayload(state);
      if (!payload) return null;
      const id = nextId++;
      const playedAt = Date.now();
      rawHistory = [{ id, playedAt, data: payload }, ...rawHistory].slice(0, maxHistory);
      return { id, playedAt, ...payload };
    },
    async deleteHistoryEntry(id: number): Promise<void> {
      rawHistory = rawHistory.filter((entry) => entry.id !== id);
    },
    async clearHistory(): Promise<void> {
      rawHistory = [];
    },
  };
}
