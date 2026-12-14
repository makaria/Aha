import { useCallback, useSyncExternalStore } from "react";
import {
  applyPWAUpdate,
  checkForPWAUpdates,
  dismissPWAUpdatePrompt,
  getPWAServerSnapshot,
  getPWASnapshot,
  setAutoCheckPWAUpdates,
  subscribePWA,
} from "@/lib/pwaManager";

/**
 * Subscribes to the shared PWA lifecycle manager (offline cache readiness, online status,
 * persistent storage status, opt-in auto-update preference, and pending update prompts).
 */
export function usePWA() {
  const state = useSyncExternalStore(subscribePWA, getPWASnapshot, getPWAServerSnapshot);

  const checkForUpdates = useCallback(() => checkForPWAUpdates("manual"), []);
  const setAutoCheckUpdates = useCallback((enabled: boolean) => {
    setAutoCheckPWAUpdates(enabled);
  }, []);
  const applyUpdate = useCallback(() => {
    applyPWAUpdate();
  }, []);
  const dismissUpdatePrompt = useCallback(() => {
    dismissPWAUpdatePrompt();
  }, []);

  return {
    ...state,
    checkForUpdates,
    setAutoCheckUpdates,
    applyUpdate,
    dismissUpdatePrompt,
  };
}
