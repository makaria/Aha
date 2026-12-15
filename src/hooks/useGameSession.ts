import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_HISTORY_LIMIT, type PersistenceAdapter } from "@/lib/gamePersistence";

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
  searchEquals: (a: TSearch, b: TSearch) => boolean;
  stateToSearch: (state: TState) => TSearch;
  gameFromSearch: (search: TSearch) => TState;
  gameFromConfig: (config: TConfig) => TState;
  /** Returns true when the current state can be safely replaced by hydrated config on mount. */
  canHydrateState: (state: TState) => boolean;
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
 * Deep generic game session module owning:
 * - URL-sync echo suppression (own pushSearch vs. browser Back/Forward)
 * - Async IndexedDB hydration merged safely underneath early user config edits
 * - History recording, capping, and clearing
 */
export function useGameSession<TState, TConfig extends object, THistory, TSearch>({
  urlAdapter,
  persistence,
  defaultConfig,
  hasSearchParams,
  searchEquals,
  stateToSearch,
  gameFromSearch,
  gameFromConfig,
  canHydrateState,
  onExternalSync,
  historyLimit = DEFAULT_HISTORY_LIMIT,
}: UseGameSessionOptions<TState, TConfig, THistory, TSearch>) {
  const { search, pushSearch } = urlAdapter;
  const hasInitialUrlParamsRef = useRef(hasSearchParams(search));
  const pendingPushesRef = useRef<TSearch[]>([]);
  const prevSearchRef = useRef<TSearch>(search);
  const userEditedConfigRef = useRef<Partial<TConfig>>({});
  const userCommittedStateRef = useRef(false);
  const hydratedRef = useRef(false);
  const configWriteChainRef = useRef<Promise<void>>(Promise.resolve());

  const [state, setState] = useState<TState>(() => gameFromSearch(search));
  const [config, setConfig] = useState<TConfig>(defaultConfig);
  const [history, setHistory] = useState<THistory[]>([]);
  const [storageAvailable, setStorageAvailable] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const configRef = useRef(config);
  configRef.current = config;

  // Store latest callback refs so effects don't thrash on inline arrow functions.
  const callbacksRef = useRef({
    hasSearchParams,
    searchEquals,
    stateToSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState,
    onExternalSync,
  });
  callbacksRef.current = {
    hasSearchParams,
    searchEquals,
    stateToSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState,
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

  const commitState = useCallback(
    (next: TState, syncUrl = true) => {
      userCommittedStateRef.current = true;
      stateRef.current = next;
      setState(next);
      if (syncUrl) {
        const cbs = callbacksRef.current;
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
    },
    [pushSearch],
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

      const [savedConfig, savedHistory] = await Promise.all([
        persistence.loadConfig(),
        persistence.loadHistory(historyLimit),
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
      setHistory(savedHistory);

      if (Object.keys(userEditedConfigRef.current).length > 0) {
        enqueueConfigSave(merged);
      }

      if (
        shouldHydrateGameFromConfig({
          hasInitialUrlParams: hasInitialUrlParamsRef.current,
          userCommittedState: userCommittedStateRef.current,
          prevConfig,
          nextConfig: merged,
          canHydrateState: callbacksRef.current.canHydrateState(stateRef.current),
        })
      ) {
        const next = callbacksRef.current.gameFromConfig(merged);
        stateRef.current = next;
        setState(next);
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

  const clearHistory = useCallback(async () => {
    if (!storageAvailable) return;
    await persistence.clearHistory();
    setHistory([]);
  }, [storageAvailable, persistence]);

  return {
    state,
    stateRef,
    config,
    configRef,
    history,
    storageAvailable,
    commitState,
    updateConfig,
    recordCompletedGame,
    clearHistory,
  };
}
