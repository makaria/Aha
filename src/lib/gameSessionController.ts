import {
  DEFAULT_HISTORY_LIMIT,
  type PersistenceAdapter,
  type UnreadableHistoryEntry,
} from "./gamePersistence";
import { reportRestoreIssue } from "./restoreNotice";

export interface UrlSyncAdapter<TSearch> {
  search: TSearch;
  pushSearch: (next: TSearch) => void;
}

export const NOOP_URL_ADAPTER: UrlSyncAdapter<Record<string, never>> = Object.freeze({
  search: Object.freeze({}),
  pushSearch: () => {},
});

export function createNoopUrlAdapter<TSearch extends object>(): UrlSyncAdapter<TSearch> {
  return NOOP_URL_ADAPTER as unknown as UrlSyncAdapter<TSearch>;
}

export interface GameSessionOptions<
  TState,
  TConfig extends object,
  THistory extends { id: number },
  TSearch,
> {
  urlAdapter?: UrlSyncAdapter<TSearch>;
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
  /** Returns true when the current state can be safely replaced by hydrated active session on mount. */
  canHydrateState: (state: TState) => boolean;
  /** Returns true when `state` is an active in-progress game that should persist locally across reloads. */
  isInProgress?: (state: TState) => boolean;
  /** Returns true when `state` is currently reviewing an earlier replay step (so branching moves sync the URL). */
  isReviewing?: (state: TState) => boolean;
  /** Called whenever external URL navigation replaces state (e.g. reset ephemeral UI/timers). */
  onExternalSync?: () => void;
  historyLimit?: number;
}

export interface GameSessionSnapshot<
  TState,
  TConfig extends object,
  THistory extends { id: number },
> {
  state: TState;
  config: TConfig;
  history: THistory[];
  unreadableHistory: UnreadableHistoryEntry[];
  storageAvailable: boolean;
}

/**
 * Returns true when mount-time hydration should restore a locally saved in-progress session
 * instead of keeping the freshly initialized board.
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
 * Pure, framework-free game session controller owning:
 * - Synchronous config hydration and initial board creation (zero throwaway board flash)
 * - URL-sync echo suppression (own pushSearch vs. browser Back/Forward)
 * - Async IndexedDB active-session & history hydration, recording, deletion, and clearing
 */
export function createGameSessionController<
  TState,
  TConfig extends object,
  THistory extends { id: number },
  TSearch extends object,
>(initialOptions: GameSessionOptions<TState, TConfig, THistory, TSearch>) {
  let opts = initialOptions;
  const resolveUrlAdapter = () =>
    opts.urlAdapter ?? (NOOP_URL_ADAPTER as unknown as UrlSyncAdapter<TSearch>);

  const initialUrlAdapter = resolveUrlAdapter();
  const hasInitialUrlParams = opts.hasSearchParams(initialUrlAdapter.search);
  const hasInitialReplayParams = opts.hasReplayParams
    ? opts.hasReplayParams(initialUrlAdapter.search)
    : false;
  const historyLimit = opts.historyLimit ?? DEFAULT_HISTORY_LIMIT;

  let initialConfig = opts.defaultConfig;
  try {
    initialConfig = opts.persistence.getConfig();
  } catch {
    initialConfig = opts.defaultConfig;
  }

  const initialState = hasInitialUrlParams
    ? opts.gameFromSearch(initialUrlAdapter.search)
    : opts.gameFromConfig(initialConfig);

  let snapshot: GameSessionSnapshot<TState, TConfig, THistory> = {
    state: initialState,
    config: initialConfig,
    history: [],
    unreadableHistory: [],
    storageAvailable: false,
  };

  let prevSearch = initialUrlAdapter.search;
  let pendingPushes: TSearch[] = [];
  let userCommittedState = false;
  let sessionWriteChain: Promise<void> = Promise.resolve();
  let mountToken = 0;
  let active = true;

  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function setSnapshot(patch: Partial<GameSessionSnapshot<TState, TConfig, THistory>>): void {
    snapshot = { ...snapshot, ...patch };
    notify();
  }

  function enqueueSessionSave(nextSnapshot: TSearch | null): void {
    sessionWriteChain = sessionWriteChain
      .then(() => opts.persistence.saveActiveSession(nextSnapshot))
      .catch(() => {});
  }

  function commitState(next: TState, syncUrl = true): void {
    userCommittedState = true;
    setSnapshot({ state: next });
    if (syncUrl) {
      const nextSearch = opts.stateToSearch(next);
      if (
        pendingPushes.length === 0 ||
        !opts.searchEquals(pendingPushes[pendingPushes.length - 1], nextSearch)
      ) {
        pendingPushes.push(nextSearch);
        if (pendingPushes.length > 16) {
          pendingPushes.shift();
        }
      }
      resolveUrlAdapter().pushSearch(nextSearch);
    }
    if (opts.isInProgress) {
      enqueueSessionSave(
        opts.isInProgress(next) ? opts.stateToSearch(next, { includeReplay: true }) : null,
      );
    }
  }

  function commitMove(next: TState): void {
    const syncUrl = opts.isReviewing ? opts.isReviewing(snapshot.state) : false;
    commitState(next, syncUrl);
  }

  function syncExternalSearch(search: TSearch): void {
    if (opts.searchEquals(search, prevSearch)) return;
    prevSearch = search;

    const matchIdx = pendingPushes.findIndex((entry) => opts.searchEquals(search, entry));
    if (matchIdx !== -1) {
      pendingPushes.splice(0, matchIdx + 1);
      return;
    }

    if (opts.searchEquals(search, opts.stateToSearch(snapshot.state))) {
      return;
    }

    pendingPushes = [];
    opts.onExternalSync?.();
    const next = opts.hasSearchParams(search)
      ? opts.gameFromSearch(search)
      : opts.gameFromConfig(snapshot.config);
    setSnapshot({ state: next });
  }

  async function hydrateAsync(token = mountToken): Promise<void> {
    const isCancelled = () => !active || token !== mountToken;
    const available = await opts.persistence.isAvailable().catch(() => false);
    if (isCancelled()) return;
    if (!available) {
      setSnapshot({ storageAvailable: false });
      return;
    }

    const [savedHistory, savedSession] = await Promise.all([
      opts.persistence
        .loadHistory(historyLimit)
        .catch(() => ({ entries: [] as THistory[], unreadable: [] as UnreadableHistoryEntry[] })),
      opts.persistence.loadActiveSession().catch(() => null),
    ]);
    if (isCancelled()) return;

    let nextState = snapshot.state;
    if (savedSession && typeof savedSession === "object" && opts.isInProgress) {
      let candidate: TState | null = null;
      try {
        const parsed = opts.parseRestoredSearch
          ? opts.parseRestoredSearch(savedSession)
          : (savedSession as TSearch);
        candidate = opts.gameFromSearch(parsed);
      } catch {
        reportRestoreIssue("session");
        candidate = null;
      }
      if (
        candidate &&
        opts.isInProgress(candidate) &&
        shouldRestoreActiveSession({
          hasInitialUrlParams,
          hasInitialReplayParams,
          userCommittedState,
          canHydrateState: opts.canHydrateState(snapshot.state),
          initialBoardIdentity: opts.stateToSearch(snapshot.state),
          savedBoardIdentity: opts.stateToSearch(candidate),
          searchEquals: opts.searchEquals,
        })
      ) {
        nextState = candidate;
      }
    }

    setSnapshot({
      storageAvailable: true,
      history: savedHistory.entries,
      unreadableHistory: savedHistory.unreadable,
      state: nextState,
    });
  }

  function updateConfig(patch: Partial<TConfig>): void {
    const next = { ...snapshot.config, ...patch };
    setSnapshot({ config: next });
    try {
      opts.persistence.saveConfig(next);
    } catch {
      // Ignore storage write failures; in-memory config stays updated.
    }
  }

  function recordCompletedGame(completed: TState): void {
    void opts.persistence.recordGame(completed).then((entry) => {
      if (!active || !entry) return;
      setSnapshot({ history: [entry, ...snapshot.history].slice(0, historyLimit) });
    });
  }

  async function deleteHistoryEntry(id: number): Promise<void> {
    setSnapshot({
      history: snapshot.history.filter((entry) => entry.id !== id),
      unreadableHistory: snapshot.unreadableHistory.filter((entry) => entry.id !== id),
    });
    await opts.persistence.deleteHistoryEntry(id).catch(() => {});
  }

  async function clearHistory(): Promise<void> {
    if (!snapshot.storageAvailable) return;
    await opts.persistence.clearHistory().catch(() => {});
    if (!active) return;
    setSnapshot({ history: [], unreadableHistory: [] });
  }

  function mount(): { promise: Promise<void>; cleanup: () => void } {
    active = true;
    const token = ++mountToken;
    const promise = hydrateAsync(token);
    return {
      promise,
      cleanup: () => {
        if (token === mountToken) {
          active = false;
          mountToken++;
        }
      },
    };
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    updateOptions(nextOptions: GameSessionOptions<TState, TConfig, THistory, TSearch>): void {
      opts = nextOptions;
    },
    commitState,
    commitMove,
    syncExternalSearch,
    hydrateAsync,
    mount,
    updateConfig,
    recordCompletedGame,
    deleteHistoryEntry,
    clearHistory,
  };
}
