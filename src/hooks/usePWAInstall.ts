import { useCallback, useEffect, useSyncExternalStore } from "react";
import { findGameByPath } from "@/config/games";
import { versionedPublicAsset } from "@/config/publicAssets";
import { requestPWAPersistentStorage } from "@/lib/pwaManager";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface RouteManifestMeta {
  manifestPath: string;
  iconPath: string;
  appleIconPath: string;
  themeColor: string;
  shortTitle: string;
  /** Active locale (re-runs the manifest swap when the language changes). */
  locale?: string;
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

const LAUNCH_MODE_STORAGE_KEY = "aha:pwa-launch-mode";

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let initialDocumentRoute: string | null = null;
let standaloneGameSlug: string | null = null;
let listenersBound = false;
const subscribers = new Set<() => void>();

function notify() {
  for (const fn of subscribers) fn();
}

/**
 * Strips `baseUrl` (e.g. `/` or `/Aha/`), ensures a leading `/`, and trims trailing slashes
 * (except for the root `/`).
 */
export function normalizeRoutePath(pathname: string, baseUrl = "/"): string {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  let route = pathname || "/";
  if (normalizedBase && normalizedBase !== "/" && route.startsWith(normalizedBase)) {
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

function readStoredLaunchMode(): string | null {
  try {
    return window.sessionStorage.getItem(LAUNCH_MODE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredLaunchMode(mode: StandaloneLaunchMode): void {
  try {
    if (mode === "browser") {
      window.sessionStorage.removeItem(LAUNCH_MODE_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(LAUNCH_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

/** True when running inside an installed standalone PWA window (not a regular browser tab). */
export function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneNav =
    typeof navigator !== "undefined" &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return (
    standaloneNav ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches
  );
}

function detectInstalled(): boolean {
  return isStandalonePWA();
}

function syncLaunchMode(): void {
  if (typeof window === "undefined") return;
  const resolved = resolveStandaloneLaunchMode({
    isInstalled: installed,
    pathname: window.location.pathname,
    search: window.location.search,
    baseUrl: import.meta.env.BASE_URL,
    storedMode: readStoredLaunchMode(),
    findGameSlug: (routePath) => findGameByPath(routePath)?.slug,
  });
  standaloneGameSlug = resolved.standaloneGameSlug;
  writeStoredLaunchMode(resolved.mode);
}

function bindWindowListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;

  initialDocumentRoute = normalizeRoutePath(window.location.pathname, import.meta.env.BASE_URL);
  installed = detectInstalled();
  syncLaunchMode();

  const standaloneMq = window.matchMedia("(display-mode: standalone)");
  const onDisplayModeChange = () => {
    const next = detectInstalled();
    if (next !== installed) {
      installed = next;
      syncLaunchMode();
      notify();
    }
  };
  standaloneMq.addEventListener("change", onDisplayModeChange);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    // Only lock launch mode when running inside a standalone PWA window; never hijack a normal browser tab.
    if (detectInstalled()) {
      syncLaunchMode();
    }
    notify();
    void requestPWAPersistentStorage();
  });
}

export function initPWAInstall(): void {
  if (typeof window === "undefined" || isOfflineFileProtocol()) return;
  bindWindowListeners();
}

function subscribe(callback: () => void) {
  bindWindowListeners();
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function getPromptSnapshot() {
  bindWindowListeners();
  return deferredPrompt !== null;
}

function getInstalledSnapshot() {
  bindWindowListeners();
  return installed;
}

function getStandaloneGameSlugSnapshot() {
  bindWindowListeners();
  return standaloneGameSlug;
}

function getInitialDocumentRouteSnapshot() {
  bindWindowListeners();
  return initialDocumentRoute;
}

function getServerBoolSnapshot() {
  return false;
}

function getServerNullSnapshot() {
  return null;
}

export function isOfflineFileProtocol(): boolean {
  return typeof window !== "undefined" && window.location.protocol === "file:";
}

function updateLinkHref(selector: string, nextHref: string, replaceNode = false): boolean {
  const link = document.querySelector<HTMLLinkElement>(selector);
  if (!link || link.getAttribute("href") === nextHref) {
    return false;
  }
  if (replaceNode) {
    const fresh = link.cloneNode(false) as HTMLLinkElement;
    fresh.setAttribute("href", nextHref);
    link.replaceWith(fresh);
  } else {
    link.setAttribute("href", nextHref);
  }
  return true;
}

function updateMetaContent(selector: string, nextContent: string): void {
  const meta = document.querySelector<HTMLMetaElement>(selector);
  if (meta && meta.getAttribute("content") !== nextContent) {
    meta.setAttribute("content", nextContent);
  }
}

/**
 * Syncs `<link rel="manifest">`, SVG/Apple icons, light `theme-color`, and `apple-mobile-web-app-title`
 * with the active route so each game can be installed as its own standalone PWA while `/` installs the full Aha! suite.
 */
export function useRouteManifest({
  manifestPath,
  iconPath,
  appleIconPath,
  themeColor,
  shortTitle,
  locale,
}: RouteManifestMeta) {
  useEffect(() => {
    if (typeof document === "undefined" || isOfflineFileProtocol()) return;

    const base = import.meta.env.BASE_URL;
    const standalone = isStandalonePWA();

    // Keep the installed PWA's manifest and Apple install metadata stable across in-app
    // navigation so iOS/WebKit never re-evaluates a narrower per-game scope mid-session.
    if (!standalone) {
      const manifestChanged = updateLinkHref(
        'link[rel="manifest"]',
        `${base}${manifestPath}`,
        true,
      );
      if (manifestChanged && deferredPrompt !== null) {
        deferredPrompt = null;
        notify();
      }

      updateLinkHref(
        'link[rel="apple-touch-icon"]',
        `${base}${versionedPublicAsset(appleIconPath)}`,
        true,
      );
      updateMetaContent('meta[name="apple-mobile-web-app-title"]', shortTitle);
    }

    updateLinkHref(
      'link[rel="icon"][type="image/svg+xml"]',
      `${base}${versionedPublicAsset(iconPath)}`,
      true,
    );
    updateMetaContent(
      'meta[name="theme-color"][media="(prefers-color-scheme: light)"]',
      themeColor,
    );
  }, [manifestPath, iconPath, appleIconPath, themeColor, shortTitle, locale]);
}

export function usePWAInstall() {
  const canInstall = useSyncExternalStore(subscribe, getPromptSnapshot, getServerBoolSnapshot);
  const isInstalled = useSyncExternalStore(subscribe, getInstalledSnapshot, getServerBoolSnapshot);
  const activeStandaloneGameSlug = useSyncExternalStore(
    subscribe,
    getStandaloneGameSlugSnapshot,
    getServerNullSnapshot,
  );
  const docRoute = useSyncExternalStore(
    subscribe,
    getInitialDocumentRouteSnapshot,
    getServerNullSnapshot,
  );

  const installApp = useCallback(async () => {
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
  }, []);

  return {
    canInstall,
    isInstalled,
    isOfflineFile: isOfflineFileProtocol(),
    standaloneGameSlug: activeStandaloneGameSlug,
    initialDocumentRoute: docRoute,
    installApp,
  };
}
