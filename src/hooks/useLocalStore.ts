import { useSyncExternalStore } from "react";
import type { LocalStore } from "@/lib/localStore.types";

/**
 * Subscribes a component to a localStorage-backed store. During SSR/hydration the server
 * snapshot (default value) is used so prerendered HTML stays stable.
 */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => store.defaultValue);
}
