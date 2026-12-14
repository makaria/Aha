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
  const lastPushedSearchRef = useRef<TSearch | null>(null);
  const prevSearchRef = useRef<TSearch>(search);
  const userEditedConfigRef = useRef<Partial<TConfig>>({});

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

  const commitState = useCallback(
    (next: TState, syncUrl = true) => {
      stateRef.current = next;
      setState(next);
      if (syncUrl) {
        const nextSearch = callbacksRef.current.stateToSearch(next);
        lastPushedSearchRef.current = nextSearch;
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

    const wasOwn =
      lastPushedSearchRef.current !== null && cbs.searchEquals(search, lastPushedSearchRef.current);
    // Always consume lastPushedSearchRef so subsequent Back -> Forward to the same URL works.
    lastPushedSearchRef.current = null;
    if (wasOwn) return;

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
      if (!available) return;

      const [savedConfig, savedHistory] = await Promise.all([
        persistence.loadConfig(),
        persistence.loadHistory(historyLimit),
      ]);
      if (!active) return;

      const merged: TConfig = {
        ...savedConfig,
        ...userEditedConfigRef.current,
      };
      configRef.current = merged;
      setConfig(merged);
      setHistory(savedHistory);

      if (
        !hasInitialUrlParamsRef.current &&
        callbacksRef.current.canHydrateState(stateRef.current)
      ) {
        const next = callbacksRef.current.gameFromConfig(merged);
        stateRef.current = next;
        setState(next);
      }
    });
    return () => {
      active = false;
    };
  }, [persistence, historyLimit]);

  const updateConfig = useCallback(
    (patch: Partial<TConfig>) => {
      userEditedConfigRef.current = { ...userEditedConfigRef.current, ...patch };
      const next = { ...configRef.current, ...patch };
      configRef.current = next;
      setConfig(next);
      void persistence.saveConfig(next);
    },
    [persistence],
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
