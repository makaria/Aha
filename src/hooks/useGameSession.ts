import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  createGameSessionController,
  createNoopUrlAdapter,
  NOOP_URL_ADAPTER,
  shouldRestoreActiveSession,
  type GameSessionOptions,
  type UrlSyncAdapter,
} from "@/lib/gameSessionController";

export {
  createNoopUrlAdapter,
  NOOP_URL_ADAPTER,
  shouldRestoreActiveSession,
  type GameSessionOptions as UseGameSessionOptions,
  type UrlSyncAdapter,
};

/**
 * Thin React binding over `createGameSessionController` providing reactive state,
 * live `stateRef`/`configRef`, mount-time async IndexedDB hydration, and URL sync.
 */
export function useGameSession<
  TState,
  TConfig extends object,
  THistory extends { id: number },
  TSearch extends object,
>(options: GameSessionOptions<TState, TConfig, THistory, TSearch>) {
  const controllerRef = useRef<ReturnType<
    typeof createGameSessionController<TState, TConfig, THistory, TSearch>
  > | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createGameSessionController(options);
  }
  const controller = controllerRef.current;
  controller.updateOptions(options);

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  const stateRef = useRef(snapshot.state);
  stateRef.current = snapshot.state;
  const configRef = useRef(snapshot.config);
  configRef.current = snapshot.config;

  const search = (options.urlAdapter ?? (NOOP_URL_ADAPTER as unknown as UrlSyncAdapter<TSearch>))
    .search;

  useEffect(() => {
    controller.syncExternalSearch(search);
  }, [controller, search]);

  useEffect(() => {
    const { cleanup } = controller.mount();
    return cleanup;
  }, [controller]);

  return {
    state: snapshot.state,
    stateRef,
    config: snapshot.config,
    configRef,
    history: snapshot.history,
    unreadableHistory: snapshot.unreadableHistory,
    storageAvailable: snapshot.storageAvailable,
    commitState: controller.commitState,
    commitMove: controller.commitMove,
    updateConfig: controller.updateConfig,
    recordCompletedGame: controller.recordCompletedGame,
    deleteHistoryEntry: controller.deleteHistoryEntry,
    clearHistory: controller.clearHistory,
  };
}
