import { normalizeBasePath } from "@/config/basePath";
import { findGameByPath } from "@/config/games";
import { requestPWAPersistentStorage } from "./pwaManager";

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type StandaloneLaunchMode = "browser" | "suite" | `game:${string}`;

export interface ResolveStandaloneLaunchModeOptions {
  isInstalled: boolean;
  pathname: string;
  search: string;
  baseUrl: string;
  storedMode: string | null;
  findGameSlug: (routePath: string) => string | undefined;
}

export interface StandaloneLaunchModeResult {
  mode: StandaloneLaunchMode;
  standaloneGameSlug: string | null;
}

export interface PWAInstallSnapshot {
  canInstall: boolean;
  isInstalled: boolean;
  isOfflineFile: boolean;
  standaloneGameSlug: string | null;
  initialDocumentRoute: string | null;
}

export interface PWAInstallMediaQueryLike {
  matches: boolean;
  addEventListener: (type: "change", listener: () => void) => void;
  removeEventListener: (type: "change", listener: () => void) => void;
}

export interface PWAInstallWindowLike {
  location: { pathname: string; search: string; protocol: string };
  navigator?: { standalone?: boolean; userAgent?: string };
  sessionStorage?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  };
  matchMedia: (query: string) => PWAInstallMediaQueryLike;
  addEventListener: (type: string, listener: EventListener) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
}

export interface PWAInstallManagerDeps {
  win?: PWAInstallWindowLike | null;
  baseUrl?: string;
  findGameSlug?: (routePath: string) => string | undefined;
  onInstalled?: () => void;
}

const LAUNCH_MODE_STORAGE_KEY = "aha:pwa-launch-mode";

const SERVER_SNAPSHOT: PWAInstallSnapshot = Object.freeze({
  canInstall: false,
  isInstalled: false,
  isOfflineFile: false,
  standaloneGameSlug: null,
  initialDocumentRoute: null,
});

/**
 * Strips `baseUrl` (e.g. `/` or `/Aha/`), ensures a leading `/`, and trims trailing slashes
 * (except for the root `/`).
 */
export function normalizeRoutePath(pathname: string, baseUrl = "/"): string {
  const normalizedBase = normalizeBasePath(baseUrl).slice(0, -1);
  let route = pathname || "/";
  if (normalizedBase && route.startsWith(normalizedBase)) {
    route = route.slice(normalizedBase.length) || "/";
  }
  if (!route.startsWith("/")) {
    route = `/${route}`;
  }
  if (route.length > 1 && route.endsWith("/")) {
    route = route.slice(0, -1);
  }
  return route;
}

/**
 * Determines whether the app was launched as a single-game standalone PWA, the full Aha! suite PWA,
 * or a normal browser tab.
 */
export function resolveStandaloneLaunchMode(
  options: ResolveStandaloneLaunchModeOptions,
): StandaloneLaunchModeResult {
  if (!options.isInstalled) {
    return { mode: "browser", standaloneGameSlug: null };
  }

  const params = new URLSearchParams(options.search);
  if (params.get("launch") === "suite") {
    return { mode: "suite", standaloneGameSlug: null };
  }

  if (options.storedMode === "suite") {
    return { mode: "suite", standaloneGameSlug: null };
  }

  if (options.storedMode?.startsWith("game:") && options.storedMode.length > 5) {
    return {
      mode: options.storedMode as `game:${string}`,
      standaloneGameSlug: options.storedMode.slice(5),
    };
  }

  const routePath = normalizeRoutePath(options.pathname, options.baseUrl);
  const slug = options.findGameSlug(routePath);
  if (slug) {
    return { mode: `game:${slug}`, standaloneGameSlug: slug };
  }

  return { mode: "suite", standaloneGameSlug: null };
}

export function isOfflineFileProtocol(
  win: Pick<PWAInstallWindowLike, "location"> | null | undefined = typeof window !== "undefined"
    ? window
    : null,
): boolean {
  return Boolean(win && win.location.protocol === "file:");
}

export function isStandalonePWA(
  win: Pick<PWAInstallWindowLike, "navigator" | "matchMedia"> | null | undefined = typeof window !==
  "undefined"
    ? window
    : null,
): boolean {
  if (!win) return false;
  const standaloneNav = Boolean(win.navigator?.standalone);
  return (
    standaloneNav ||
    win.matchMedia("(display-mode: standalone)").matches ||
    win.matchMedia("(display-mode: window-controls-overlay)").matches
  );
}

/**
 * DI-capable manager for PWA install prompts, standalone launch-mode locking, and
 * `display-mode` transitions, exposing a single cached snapshot for `useSyncExternalStore`.
 */
export function createPWAInstallManager(deps: PWAInstallManagerDeps = {}) {
  const win: PWAInstallWindowLike | null =
    deps.win !== undefined ? deps.win : typeof window !== "undefined" ? window : null;
  const baseUrl =
    deps.baseUrl ?? (typeof import.meta !== "undefined" ? import.meta.env.BASE_URL : "/");
  const findGameSlug =
    deps.findGameSlug ?? ((routePath: string) => findGameByPath(routePath)?.slug);
  const onInstalled = deps.onInstalled ?? (() => void requestPWAPersistentStorage());

  let deferredPrompt: BeforeInstallPromptEvent | null = null;
  let installed = false;
  let initialDocumentRoute: string | null = null;
  let standaloneGameSlug: string | null = null;
  let listenersBound = false;
  let standaloneMq: PWAInstallMediaQueryLike | null = null;
  let onDisplayModeChange: (() => void) | null = null;
  let onBeforeInstallPrompt: EventListener | null = null;
  let onAppInstalled: EventListener | null = null;
  const subscribers = new Set<() => void>();

  let cachedSnapshot: PWAInstallSnapshot = SERVER_SNAPSHOT;

  function updateSnapshot(): void {
    const isOfflineFile = isOfflineFileProtocol(win);
    const canInstall = deferredPrompt !== null;
    if (
      cachedSnapshot.canInstall === canInstall &&
      cachedSnapshot.isInstalled === installed &&
      cachedSnapshot.isOfflineFile === isOfflineFile &&
      cachedSnapshot.standaloneGameSlug === standaloneGameSlug &&
      cachedSnapshot.initialDocumentRoute === initialDocumentRoute
    ) {
      return;
    }
    cachedSnapshot = {
      canInstall,
      isInstalled: installed,
      isOfflineFile,
      standaloneGameSlug,
      initialDocumentRoute,
    };
  }

  function notify(): void {
    updateSnapshot();
    for (const fn of subscribers) fn();
  }

  function readStoredLaunchMode(): string | null {
    try {
      return win?.sessionStorage?.getItem(LAUNCH_MODE_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  function writeStoredLaunchMode(mode: StandaloneLaunchMode): void {
    try {
      if (mode === "browser") {
        win?.sessionStorage?.removeItem(LAUNCH_MODE_STORAGE_KEY);
      } else {
        win?.sessionStorage?.setItem(LAUNCH_MODE_STORAGE_KEY, mode);
      }
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }

  function syncLaunchMode(): void {
    if (!win) return;
    const resolved = resolveStandaloneLaunchMode({
      isInstalled: installed,
      pathname: win.location.pathname,
      search: win.location.search,
      baseUrl,
      storedMode: readStoredLaunchMode(),
      findGameSlug,
    });
    standaloneGameSlug = resolved.standaloneGameSlug;
    writeStoredLaunchMode(resolved.mode);
  }

  function bindWindowListeners(): void {
    if (listenersBound || !win) return;
    listenersBound = true;

    initialDocumentRoute = normalizeRoutePath(win.location.pathname, baseUrl);
    installed = isStandalonePWA(win);
    syncLaunchMode();
    updateSnapshot();

    standaloneMq = win.matchMedia("(display-mode: standalone)");
    onDisplayModeChange = () => {
      const next = isStandalonePWA(win);
      if (next !== installed) {
        installed = next;
        syncLaunchMode();
        notify();
      }
    };
    standaloneMq.addEventListener("change", onDisplayModeChange);

    onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt = event as BeforeInstallPromptEvent;
      notify();
    };
    win.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);

    onAppInstalled = () => {
      deferredPrompt = null;
      installed = true;
      // Only lock launch mode when running inside a standalone PWA window; never hijack a normal browser tab.
      if (isStandalonePWA(win)) {
        syncLaunchMode();
      }
      notify();
      onInstalled();
    };
    win.addEventListener("appinstalled", onAppInstalled);
  }

  function init(): void {
    if (!win || isOfflineFileProtocol(win)) return;
    bindWindowListeners();
  }

  function subscribe(callback: () => void): () => void {
    bindWindowListeners();
    subscribers.add(callback);
    return () => {
      subscribers.delete(callback);
    };
  }

  function getSnapshot(): PWAInstallSnapshot {
    bindWindowListeners();
    return cachedSnapshot;
  }

  function getServerSnapshot(): PWAInstallSnapshot {
    return SERVER_SNAPSHOT;
  }

  function clearDeferredPrompt(): void {
    if (deferredPrompt === null) return;
    deferredPrompt = null;
    notify();
  }

  async function installApp(): Promise<boolean> {
    if (!deferredPrompt) return false;
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    notify();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      return outcome === "accepted";
    } catch {
      return false;
    }
  }

  function destroy(): void {
    if (!listenersBound) return;
    listenersBound = false;
    if (standaloneMq && onDisplayModeChange) {
      standaloneMq.removeEventListener("change", onDisplayModeChange);
    }
    if (win && onBeforeInstallPrompt) {
      win.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    }
    if (win && onAppInstalled) {
      win.removeEventListener("appinstalled", onAppInstalled);
    }
    standaloneMq = null;
    onDisplayModeChange = null;
    onBeforeInstallPrompt = null;
    onAppInstalled = null;
    subscribers.clear();
  }

  return {
    init,
    subscribe,
    getSnapshot,
    getServerSnapshot,
    clearDeferredPrompt,
    installApp,
    destroy,
  };
}

const defaultPWAInstallManager = createPWAInstallManager();

export const initPWAInstall = defaultPWAInstallManager.init;
export const subscribePWAInstall = defaultPWAInstallManager.subscribe;
export const getPWAInstallSnapshot = defaultPWAInstallManager.getSnapshot;
export const getPWAInstallServerSnapshot = defaultPWAInstallManager.getServerSnapshot;
export const clearDeferredPWAInstallPrompt = defaultPWAInstallManager.clearDeferredPrompt;
export const installPWAApp = defaultPWAInstallManager.installApp;
