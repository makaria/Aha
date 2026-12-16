import { useCallback } from "react";
import { useLocalStore } from "@/hooks/useLocalStore";
import { unlockAudioContext } from "@/lib/audio";
import { createLocalStore } from "@/lib/localStore";

const soundStore = createLocalStore<boolean>({
  key: "app:sound-enabled",
  defaultValue: false,
  parse: (raw) => (typeof raw === "boolean" ? raw : false),
  legacyIdbKey: "app:sound-enabled",
});

export function getSoundEnabled(): boolean {
  return soundStore.getSnapshot();
}

export function setSoundEnabled(next: boolean): void {
  if (next) {
    unlockAudioContext();
  }
  soundStore.set(next);
}

/**
 * Shared app-wide sound preference (defaults to `false` / muted), synced across
 * Navbar, Settings, and all games via localStorage.
 */
export function useSoundPreference() {
  const soundEnabled = useLocalStore(soundStore);

  const toggleSound = useCallback(() => {
    setSoundEnabled(!getSoundEnabled());
  }, []);

  return {
    soundEnabled,
    setSoundEnabled,
    toggleSound,
  };
}
