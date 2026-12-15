import { useCallback, useSyncExternalStore } from "react";
import { unlockAudioContext } from "@/lib/audio";
import { idbGetConfig, idbSetConfig } from "@/lib/idb";

const SOUND_CONFIG_KEY = "app:sound-enabled";

let soundEnabled = false;
let hydrated = false;
let userOverridden = false;
const subscribers = new Set<() => void>();

function notify() {
  for (const fn of subscribers) fn();
}

function hydrateOnce() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  void idbGetConfig<boolean>(SOUND_CONFIG_KEY).then((saved) => {
    if (userOverridden || typeof saved !== "boolean") return;
    if (saved !== soundEnabled) {
      soundEnabled = saved;
      notify();
    }
  });
}

function subscribe(callback: () => void) {
  hydrateOnce();
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function getSnapshot() {
  hydrateOnce();
  return soundEnabled;
}

function getServerSnapshot() {
  return false;
}

export function getSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(next: boolean): void {
  userOverridden = true;
  if (next) {
    unlockAudioContext();
  }
  if (soundEnabled === next) return;
  soundEnabled = next;
  notify();
  void idbSetConfig(SOUND_CONFIG_KEY, next);
}

/**
 * Shared app-wide sound preference (defaults to `false` / muted), synced across
 * Navbar, Settings, and all games via IndexedDB.
 */
export function useSoundPreference() {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggleSound = useCallback(() => {
    setSoundEnabled(!soundEnabled);
  }, []);

  return {
    soundEnabled: enabled,
    setSoundEnabled,
    toggleSound,
  };
}
