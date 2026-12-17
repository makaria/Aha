import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_HISTORY_LIMIT,
  type PersistenceAdapter,
  type UnreadableHistoryEntry,
} from "@/lib/gamePersistence";
import { reportRestoreIssue } from "@/lib/restoreNotice";

export interface UrlSyncAdapter<TSearch> {
  search: TSearch;
  pushSearch: (next: TSearch) => void;
}

export function createNoopUrlAdapter<TSearch extends object>(): UrlSyncAdapter<TSearch> {
  return {
    search: {} as TSearch,
    pushSearch: () => {},
  };
}

export interface UseGameSessionOptions<TState, TConfig extends object, THistory, TSearch> {
  urlAdapter: UrlSyncAdapter<TSearch>;
  persistence: PersistenceAdapter<TConfig, THistory, TState>;
  defaultConfig: TConfig;
  hasSearchParams: (search: TSearch) => boolean;
  hasReplayParams?: (search: TSearch) => boolean;
  searchEquals: (a: TSearch, b: TSearch) => boolean;
  stateToSearch: (state: TState, options?: { includeReplay?: boolean }) => TSearch;
  /** Strict parser for restored active-session snapshots; throws on invalid data. */
  parseRestoredSearch?: (raw: unknown) => TSearch;
  gameFromSearch: (search: TSearch) => TState;
  gameFromConfig: (config: TConfig) => TState;
  /** Returns true when the current state can be safely replaced by hydrated config/session on mount. */
  canHydrateState: (state: TState) => boolean;
  /** Returns true when `state` is an active in-progress game that should persist locally across reloads. */
  isInProgress?: (state: TState) => boolean;
  /** Called whenever external URL navigation replaces state (e.g. reset ephemeral UI/timers). */
  onExternalSync?: () => void;
  historyLimit?: number;
}

/**
 * Shallow equality check for flat game config objects so mount-time persistence hydration
 * does not regenerate a random board when saved preferences match the initial config.
 */
export function shallowEqualConfig<TConfig extends object>(a: TConfig, b: TConfig): boolean {
  if (Object.is(a, b)) return true;
  const keysA = Object.keys(a) as (keyof TConfig)[];
  const keysB = Object.keys(b) as (keyof TConfig)[];
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.hasOwn(b, key) || !Object.is(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true only when async mount-time persistence hydration should replace the initial
 * state with a board built from the merged persisted config.
 */
export function shouldHydrateGameFromConfig<TConfig extends object>(options: {
  hasInitialUrlParams: boolean;
  userCommittedState: boolean;
  prevConfig: TConfig;
  nextConfig: TConfig;
  canHydrateState: boolean;
}): boolean {
  if (options.hasInitialUrlParams || options.userCommittedState) return false;
  if (shallowEqualConfig(options.prevConfig, options.nextConfig)) return false;
  return options.canHydrateState;
}

/**
 * Returns true when mount-time hydration should restore a locally saved in-progress session
 * instead of starting a fresh board from `config`.
 */
export function shouldRestoreActiveSession<TSearch>(options: {
  hasInitialUrlParams: boolean;
  hasInitialReplayParams: boolean;
  userCommittedState: boolean;
  canHydrateState: boolean;
  initialBoardIdentity: TSearch;
  savedBoardIdentity: TSearch;
  searchEquals: (a: TSearch, b: TSearch) => boolean;
}): boolean {
  if (options.userCommittedState || !options.canHydrateState) return false;
  if (options.hasInitialReplayParams) return false;
  if (!options.hasInitialUrlParams) return true;
  return options.searchEquals(options.initialBoardIdentity, options.savedBoardIdentity);
}

/**
 * Deep generic game session module owning:
 * - URL-sync echo suppression (own pushSearch vs. browser Back/Forward)
 * - Async IndexedDB hydration merged safely underneath early user config edits
 * - Local active-session persistence & history recording, capping, and clearing
 */
export function useGameSession<TState, TConfig extends object, THistory, TSearch>({
  urlAdapter,
  persistence,
  defaultConfig,
  hasSearchParams,
  hasReplayParams,
  searchEquals,
  stateToSearch,
  parseRestoredSearch,
  gameFromSearch,
  gameFromConfig,
  canHydrateState,
  isInProgress,
  onExternalSync,
  historyLimit = DEFAULT_HISTORY_LIMIT,
}: UseGameSessionOptions<TState, TConfig, THistory, TSearch>) {
  const { search, pushSearch } = urlAdapter;
  const hasInitialUrlParamsRef = useRef(hasSearchParams(search));
  const hasInitialReplayParamsRef = useRef(hasReplayParams ? hasReplayParams(search) : false);
  const pendingPushesRef = useRef<TSearch[]>([]);
  const prevSearchRef = useRef<TSearch>(search);
  const userEditedConfigRef = useRef<Partial<TConfig>>({});
  const userCommittedStateRef = useRef(false);
  const hydratedRef = useRef(false);
  const configWriteChainRef = useRef<Promise<void>>(Promise.resolve());
  const sessionWriteChainRef = useRef<Promise<void>>(Promise.resolve());

  const [state, setState] = useState<TState>(() => gameFromSearch(search));
  const [config, setConfig] = useState<TConfig>(defaultConfig);
  const [history, setHistory] = useState<THistory[]>([]);
  const [unreadableHistory, setUnreadableHistory] = useState<UnreadableHistoryEntry[]>([]);
  const [storageAvailable, setStorageAvailable] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const configRef = useRef(config);
  configRef.current = config;

  // Store latest callback refs so effects don't thrash on inline arrow functions.
  const callbacksRef = useRef({
    hasSearchParams,
    hasReplayParams,
    searchEquals,
    stateToSearch,
    parseRestoredSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState,
    isInProgress,
    onExternalSync,
  });
  callbacksRef.current = {
    hasSearchParams,
    hasReplayParams,
    searchEquals,
    stateToSearch,
    parseRestoredSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState,
    isInProgress,
    onExternalSync,
  };

  const enqueueConfigSave = useCallback(
    (nextConfig: TConfig) => {
      configWriteChainRef.current = configWriteChainRef.current
        .then(() => persistence.saveConfig(nextConfig))
        .catch(() => {});
    },
    [persistence],
  );

  const enqueueSessionSave = useCallback(
    (snapshot: TSearch | null) => {
      sessionWriteChainRef.current = sessionWriteChainRef.current
        .then(() => persistence.saveActiveSession(snapshot))
        .catch(() => {});
    },
    [persistence],
  );

  const commitState = useCallback(
    (next: TState, syncUrl = true) => {
      userCommittedStateRef.current = true;
      stateRef.current = next;
      setState(next);
      const cbs = callbacksRef.current;
      if (syncUrl) {
        const nextSearch = cbs.stateToSearch(next);
        const pending = pendingPushesRef.current;
        if (pending.length === 0 || !cbs.searchEquals(pending[pending.length - 1], nextSearch)) {
          pending.push(nextSearch);
          if (pending.length > 16) {
            pending.shift();
          }
        }
        pushSearch(nextSearch);
      }
      if (cbs.isInProgress) {
        enqueueSessionSave(
          cbs.isInProgress(next) ? cbs.stateToSearch(next, { includeReplay: true }) : null,
        );
      }
    },
    [pushSearch, enqueueSessionSave],
  );

  // Sync external URL changes (browser Back/Forward, shared link, or bare route reset).
  useEffect(() => {
    const cbs = callbacksRef.current;
    if (cbs.searchEquals(search, prevSearchRef.current)) return;
    prevSearchRef.current = search;

    const pending = pendingPushesRef.current;
    const matchIdx = pending.findIndex((entry) => cbs.searchEquals(search, entry));
    if (matchIdx !== -1) {
      pending.splice(0, matchIdx + 1);
      return;
    }

    // If the incoming URL already matches our current in-memory state, skip external reset.
    if (cbs.searchEquals(search, cbs.stateToSearch(stateRef.current))) {
      return;
    }

    pendingPushesRef.current = [];
    cbs.onExternalSync?.();
    const next = cbs.hasSearchParams(search)
      ? cbs.gameFromSearch(search)
      : cbs.gameFromConfig(configRef.current);
    stateRef.current = next;
    setState(next);
  }, [search]);

  // Hydrate optional persistence once on mount; merges underneath any early user config edits.
  useEffect(() => {
    let active = true;
    void persistence.isAvailable().then(async (available) => {
      if (!active) return;
      setStorageAvailable(available);
      if (!available) {
        hydratedRef.current = true;
        return;
      }

      const [savedConfig, savedHistory, savedSession] = await Promise.all([
        persistence.loadConfig().catch(() => defaultConfig),
        persistence
          .loadHistory(historyLimit)
          .catch(() => ({ entries: [] as THistory[], unreadable: [] as UnreadableHistoryEntry[] })),
        persistence.loadActiveSession().catch(() => null),
      ]);
      if (!active) return;

      hydratedRef.current = true;
      const prevConfig = configRef.current;
      const merged: TConfig = {
        ...savedConfig,
        ...userEditedConfigRef.current,
      };
      configRef.current = merged;
      setConfig(merged);
      setHistory(savedHistory.entries);
      setUnreadableHistory(savedHistory.unreadable);

      if (Object.keys(userEditedConfigRef.current).length > 0) {
        enqueueConfigSave(merged);
      }

      const cbs = callbacksRef.current;
      let restoredSession = false;
      if (savedSession && typeof savedSession === "object" && cbs.isInProgress) {
        let candidate: TState | null = null;
        try {
          const parsed = cbs.parseRestoredSearch
            ? cbs.parseRestoredSearch(savedSession)
            : (savedSession as TSearch);
          candidate = cbs.gameFromSearch(parsed);
        } catch {
          reportRestoreIssue("session");
          candidate = null;
        }
        if (
          candidate &&
          cbs.isInProgress(candidate) &&
          shouldRestoreActiveSession({
            hasInitialUrlParams: hasInitialUrlParamsRef.current,
            hasInitialReplayParams: hasInitialReplayParamsRef.current,
            userCommittedState: userCommittedStateRef.current,
            canHydrateState: cbs.canHydrateState(stateRef.current),
            initialBoardIdentity: cbs.stateToSearch(stateRef.current),
            savedBoardIdentity: cbs.stateToSearch(candidate),
            searchEquals: cbs.searchEquals,
          })
        ) {
          stateRef.current = candidate;
          setState(candidate);
          restoredSession = true;
        }
      }

      if (
        !restoredSession &&
        shouldHydrateGameFromConfig({
          hasInitialUrlParams: hasInitialUrlParamsRef.current,
          userCommittedState: userCommittedStateRef.current,
          prevConfig,
          nextConfig: merged,
          canHydrateState: cbs.canHydrateState(stateRef.current),
        })
      ) {
        try {
          const next = cbs.gameFromConfig(merged);
          stateRef.current = next;
          setState(next);
        } catch {
          // Corrupt persisted config: keep the already-initialized safe state.
        }
      }
    });
    return () => {
      active = false;
    };
  }, [persistence, historyLimit, enqueueConfigSave]);

  const updateConfig = useCallback(
    (patch: Partial<TConfig>) => {
      userEditedConfigRef.current = { ...userEditedConfigRef.current, ...patch };
      const next = { ...configRef.current, ...patch };
      configRef.current = next;
      setConfig(next);
      if (hydratedRef.current) {
        enqueueConfigSave(next);
      }
    },
    [enqueueConfigSave],
  );

  const recordCompletedGame = useCallback(
    (completed: TState) => {
      void persistence.recordGame(completed).then((entry) => {
        if (!entry) return;
        setHistory((prev) => [entry, ...prev].slice(0, historyLimit));
      });
    },
    [persistence, historyLimit],
  );

  const deleteHistoryEntry = useCallback(
    async (id: number) => {
      setHistory((prev) => prev.filter((entry) => (entry as { id?: number }).id !== id));
      setUnreadableHistory((prev) => prev.filter((entry) => entry.id !== id));
      await persistence.deleteHistoryEntry(id).catch(() => {});
    },
    [persistence],
  );

  const clearHistory = useCallback(async () => {
    if (!storageAvailable) return;
    await persistence.clearHistory();
    setHistory([]);
    setUnreadableHistory([]);
  }, [storageAvailable, persistence]);

  return {
    state,
    stateRef,
    config,
    configRef,
    history,
    unreadableHistory,
    storageAvailable,
    commitState,
    updateConfig,
    recordCompletedGame,
    deleteHistoryEntry,
    clearHistory,
  };
}
