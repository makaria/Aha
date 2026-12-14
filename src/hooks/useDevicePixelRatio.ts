import { useSyncExternalStore } from "react";

function getSnapshot(): number {
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
}

function getServerSnapshot(): number {
  return 1;
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  let mediaQuery: MediaQueryList | null = null;

  const cleanupMedia = () => {
    mediaQuery?.removeEventListener("change", onDprChange);
    mediaQuery = null;
  };

  const watchCurrentDpr = () => {
    cleanupMedia();
    if (typeof window.matchMedia !== "function") return;
    mediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mediaQuery.addEventListener("change", onDprChange);
  };

  function onDprChange() {
    watchCurrentDpr();
    callback();
  }

  watchCurrentDpr();
  window.addEventListener("resize", onDprChange);

  return () => {
    cleanupMedia();
    window.removeEventListener("resize", onDprChange);
  };
}

/**
 * Reactively tracks `window.devicePixelRatio` across browser zoom (`Cmd -`/`Cmd +`)
 * and multi-monitor moves.
 */
export function useDevicePixelRatio(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
