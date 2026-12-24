import { normalizeBasePath } from "@/config/basePath";
import { localStorageKeyValueStore } from "./kvStore";
import type {
  PWAManagerDeps,
  PWARegistrationLike,
  PWAServiceWorkerLike,
  PWAState,
  UpdateCheckSource,
} from "./pwa.types";

export type {
  OfflineReadyStatus,
  PWAManagerDeps,
  PWARegistrationLike,
  PWAServiceWorkerContainerLike,
  PWAServiceWorkerLike,
  PWAState,
  PWAStorageLike,
  UpdateCheckSource,
  UpdateCheckStatus,
} from "./pwa.types";

const AUTO_CHECK_KEY = "app:pwa-auto-check-updates";
const LAST_CHECKED_KEY = "app:pwa-last-checked-at";
const DEFAULT_THROTTLE_MS = 30 * 60 * 1000;
const DEFAULT_INTERVAL_MS = 60 * 60 * 1000;
const DEFAULT_APPLY_FALLBACK_MS = 4000;

const SERVER_SNAPSHOT: PWAState = {
  supported: false,
  offlineStatus: "unsupported",
  isOnline: true,
  storagePersisted: false,
  autoCheckUpdates: false,
  checkStatus: "idle",
  updateAvailable: false,
  promptVisible: false,
  updating: false,
  lastCheckedAt: null,
};

function defaultOnlineListener(listener: (online: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onOnline = () => listener(true);
  const onOffline = () => listener(false);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}

function defaultVisibilityListener(listener: (visible: boolean) => void): () => void {
  if (typeof document === "undefined") return () => {};
  const onChange = () => listener(document.visibilityState === "visible");
  document.addEventListener("visibilitychange", onChange);
  return () => {
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function createPWAManager(deps: PWAManagerDeps = {}) {
  const kvStore = deps.kvStore ?? localStorageKeyValueStore;
  const serviceWorker =
    deps.serviceWorker !== undefined
      ? deps.serviceWorker
      : typeof navigator !== "undefined" && "serviceWorker" in navigator
        ? navigator.serviceWorker
        : null;
  const storage =
    deps.storage !== undefined
      ? deps.storage
      : typeof navigator !== "undefined" && "storage" in navigator
        ? navigator.storage
        : null;
  const getOnline =
    deps.isOnline ?? (() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const onOnlineChange = deps.onOnlineChange ?? defaultOnlineListener;
  const onVisibilityChange = deps.onVisibilityChange ?? defaultVisibilityListener;
  const reloadPage =
    deps.reload ??
    (() => {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    });
  const now = deps.now ?? (() => Date.now());
  const setIntervalFn = deps.setIntervalFn ?? ((fn, ms) => setInterval(fn, ms));
  const clearIntervalFn = deps.clearIntervalFn ?? ((id) => clearInterval(id));
  const setTimeoutFn = deps.setTimeoutFn ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimeoutFn = deps.clearTimeoutFn ?? ((id) => clearTimeout(id));
  const autoCheckThrottleMs = deps.autoCheckThrottleMs ?? DEFAULT_THROTTLE_MS;
  const autoCheckIntervalMs = deps.autoCheckIntervalMs ?? DEFAULT_INTERVAL_MS;
  const applyFallbackMs = deps.applyFallbackMs ?? DEFAULT_APPLY_FALLBACK_MS;

  const supported = serviceWorker !== null;
  let state: PWAState = {
    ...SERVER_SNAPSHOT,
  };

  const subscribers = new Set<() => void>();
  let registration: PWARegistrationLike | null = null;
  let initPromise: Promise<void> | null = null;
  let hydrationPromise: Promise<void> | null = null;
  let activeCheckPromise: Promise<void> | null = null;
  let activeCheckIsManual = false;
  let autoCheckOverridden = false;
  let hadController = Boolean(serviceWorker?.controller);
  let userRequestedUpdate = false;
  let didReload = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let cleanupNetworkAndVisibility: (() => void) | null = null;
  let cleanupAutoScheduler: (() => void) | null = null;
  let cleanupRegistration: (() => void) | null = null;
  let pendingLocale: string | null = null;
  let activeLocale: string | null = null;

  function emit() {
    for (const listener of subscribers) listener();
  }

  function setState(patch: Partial<PWAState>) {
    let changed = false;
    for (const key of Object.keys(patch) as Array<keyof PWAState>) {
      if (state[key] !== patch[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    state = { ...state, ...patch };
    emit();
  }

  function hydratePreferences(): Promise<void> {
    if (hydrationPromise) return hydrationPromise;
    hydrationPromise = (async () => {
      const [savedAuto, savedLastChecked] = await Promise.all([
        kvStore.get<boolean>(AUTO_CHECK_KEY).catch(() => null),
        kvStore.get<number>(LAST_CHECKED_KEY).catch(() => null),
      ]);

      const patch: Partial<PWAState> = {
        supported,
        isOnline: getOnline(),
      };
      if (supported && state.offlineStatus === "unsupported") {
        patch.offlineStatus = "idle";
      }
      if (!autoCheckOverridden && typeof savedAuto === "boolean") {
        patch.autoCheckUpdates = savedAuto;
      }
      if (typeof savedLastChecked === "number" && Number.isFinite(savedLastChecked)) {
        patch.lastCheckedAt = savedLastChecked;
      }
      setState(patch);
    })();
    return hydrationPromise;
  }

  function triggerReloadOnce() {
    if (didReload) return;
    didReload = true;
    if (fallbackTimer !== null) {
      clearTimeoutFn(fallbackTimer);
      fallbackTimer = null;
    }
    reloadPage();
  }

  function recordCheckedAt(): number {
    const timestamp = now();
    setState({ lastCheckedAt: timestamp });
    void kvStore.set(LAST_CHECKED_KEY, timestamp).catch(() => {});
    return timestamp;
  }

  function markUpdateWaiting(promptIfAllowed: boolean) {
    const shouldShowPrompt = promptIfAllowed || state.autoCheckUpdates;
    setState({
      updateAvailable: true,
      checkStatus: "update-available",
      promptVisible: state.promptVisible || shouldShowPrompt,
    });
  }

  function watchInstallingWorker(
    worker: PWAServiceWorkerLike,
    options?: {
      onSettled?: (outcome: "installed" | "redundant") => void;
      isManual?: () => boolean;
    },
  ) {
    let settled = false;
    const handleStateChange = () => {
      if (worker.state === "installed") {
        const isUpdate = hadController || Boolean(serviceWorker?.controller);
        if (isUpdate) {
          markUpdateWaiting(options?.isManual?.() ?? activeCheckIsManual);
        } else {
          setState({ offlineStatus: "ready" });
        }
        if (!settled) {
          settled = true;
          worker.removeEventListener("statechange", handleStateChange);
          options?.onSettled?.("installed");
        }
      } else if (worker.state === "activated") {
        setState({ offlineStatus: "ready" });
        if (!settled) {
          settled = true;
          worker.removeEventListener("statechange", handleStateChange);
          options?.onSettled?.("installed");
        }
      } else if (worker.state === "redundant") {
        if (!hadController && state.offlineStatus === "installing") {
          setState({ offlineStatus: "error" });
        }
        if (!settled) {
          settled = true;
          worker.removeEventListener("statechange", handleStateChange);
          options?.onSettled?.("redundant");
        }
      }
    };

    if (
      worker.state === "installed" ||
      worker.state === "activated" ||
      worker.state === "redundant"
    ) {
      handleStateChange();
      return;
    }

    worker.addEventListener("statechange", handleStateChange);
  }

  function postLocaleToWorker(locale: string): boolean {
    const target = registration?.active ?? serviceWorker?.controller ?? null;
    if (!target) return false;
    target.postMessage({ type: "CACHE_LOCALE", locale });
    return true;
  }

  function flushPendingLocale(): void {
    if (pendingLocale !== null && postLocaleToWorker(pendingLocale)) {
      pendingLocale = null;
    }
  }

  function cacheLocale(locale: string): void {
    if (!serviceWorker) return;
    activeLocale = locale;
    if (postLocaleToWorker(locale)) {
      pendingLocale = null;
      return;
    }
    pendingLocale = locale;
  }

  function attachRegistration(reg: PWARegistrationLike) {
    cleanupRegistration?.();
    registration = reg;

    if (reg.active) {
      setState({ offlineStatus: "ready" });
    } else if (reg.installing || reg.waiting) {
      setState({ offlineStatus: "installing" });
    }

    if (reg.waiting && (hadController || Boolean(serviceWorker?.controller))) {
      markUpdateWaiting(activeCheckIsManual);
    }

    if (reg.installing) {
      watchInstallingWorker(reg.installing);
    }

    const onUpdateFound = () => {
      if (reg.installing) {
        if (!reg.active) {
          setState({ offlineStatus: "installing" });
        }
        watchInstallingWorker(reg.installing);
      }
    };
    reg.addEventListener("updatefound", onUpdateFound);

    const onControllerChange = () => {
      hadController = true;
      // A newly activated SW starts with an empty precache cache; re-post the active locale so
      // its catalog chunk is cached even when browser language differs from the saved locale.
      if (activeLocale !== null) pendingLocale = activeLocale;
      flushPendingLocale();
      if (userRequestedUpdate) {
        setState({ offlineStatus: "ready" });
        triggerReloadOnce();
      } else {
        setState({
          offlineStatus: "ready",
          updateAvailable: false,
          promptVisible: false,
          updating: false,
          checkStatus: state.checkStatus === "update-available" ? "up-to-date" : state.checkStatus,
        });
      }
    };
    serviceWorker?.addEventListener("controllerchange", onControllerChange);
    flushPendingLocale();

    cleanupRegistration = () => {
      reg.removeEventListener("updatefound", onUpdateFound);
      serviceWorker?.removeEventListener("controllerchange", onControllerChange);
    };
  }

  function stopAutoScheduler() {
    cleanupAutoScheduler?.();
    cleanupAutoScheduler = null;
  }

  function startAutoScheduler() {
    stopAutoScheduler();
    if (!state.autoCheckUpdates || !supported) return;

    const maybeAutoCheck = () => {
      if (!state.autoCheckUpdates || !state.isOnline) return;
      const last = state.lastCheckedAt ?? 0;
      if (now() - last < autoCheckThrottleMs) return;
      void checkForUpdates("auto");
    };

    const unsubVis = onVisibilityChange((visible) => {
      if (visible) maybeAutoCheck();
    });
    const unsubOnline = onOnlineChange((online) => {
      if (online) maybeAutoCheck();
    });
    const intervalId = setIntervalFn(() => {
      maybeAutoCheck();
    }, autoCheckIntervalMs);

    cleanupAutoScheduler = () => {
      unsubVis();
      unsubOnline();
      clearIntervalFn(intervalId);
    };
  }

  function bindGlobalObservers() {
    if (cleanupNetworkAndVisibility) return;
    const unsubOnline = onOnlineChange((online) => {
      setState({ isOnline: online });
    });
    cleanupNetworkAndVisibility = () => {
      unsubOnline();
    };
  }

  async function requestPersistentStorage(): Promise<boolean> {
    if (!storage) return false;
    try {
      if (typeof storage.persisted === "function" && (await storage.persisted())) {
        setState({ storagePersisted: true });
        return true;
      }
      if (typeof storage.persist === "function") {
        const granted = await storage.persist();
        setState({ storagePersisted: granted });
        return granted;
      }
    } catch {
      // Ignore storage persistence errors in restricted browsers.
    }
    return false;
  }

  async function init(baseUrl = "/"): Promise<void> {
    bindGlobalObservers();
    await hydratePreferences();

    if (storage?.persisted) {
      void storage
        .persisted()
        .then((persisted) => {
          setState({ storagePersisted: persisted });
        })
        .catch(() => {});
    }

    if (!serviceWorker) {
      setState({ supported: false, offlineStatus: "unsupported" });
      return;
    }

    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        hadController = Boolean(serviceWorker.controller);
        const normalizedBase = normalizeBasePath(baseUrl);
        const reg = await serviceWorker.register(`${normalizedBase}sw.js`, {
          scope: normalizedBase,
          updateViaCache: "none",
        });
        attachRegistration(reg);
        if (state.autoCheckUpdates) {
          startAutoScheduler();
        }
      } catch {
        setState({ offlineStatus: "error" });
      }
    })();

    return initPromise;
  }

  async function waitForInstallSettlement(
    worker: PWAServiceWorkerLike,
  ): Promise<"installed" | "redundant"> {
    return new Promise((resolve) => {
      watchInstallingWorker(worker, {
        isManual: () => activeCheckIsManual,
        onSettled: resolve,
      });
    });
  }

  async function checkForUpdates(source: UpdateCheckSource = "manual"): Promise<void> {
    const isManual = source === "manual";
    if (isManual) {
      activeCheckIsManual = true;
    }

    if (activeCheckPromise) {
      return activeCheckPromise;
    }

    activeCheckPromise = (async () => {
      await hydratePreferences();

      if (!serviceWorker) return;

      if (!getOnline()) {
        setState({ isOnline: false });
        if (activeCheckIsManual) {
          setState({ checkStatus: "offline" });
        }
        return;
      }

      if (!registration && initPromise) {
        await initPromise;
      }
      if (!registration) {
        if (activeCheckIsManual) setState({ checkStatus: "error" });
        return;
      }

      if (registration.waiting) {
        markUpdateWaiting(activeCheckIsManual);
        recordCheckedAt();
        return;
      }

      setState({ checkStatus: "checking" });

      try {
        await registration.update();
        if (registration.waiting) {
          markUpdateWaiting(activeCheckIsManual);
          recordCheckedAt();
          return;
        }
        if (registration.installing) {
          const outcome = await waitForInstallSettlement(registration.installing);
          if (outcome === "redundant") {
            setState({ checkStatus: "error" });
            return;
          }
          if (registration.waiting || state.updateAvailable) {
            markUpdateWaiting(activeCheckIsManual);
            recordCheckedAt();
            return;
          }
        }

        recordCheckedAt();
        if (!state.updateAvailable) {
          setState({ checkStatus: "up-to-date" });
        }
      } catch {
        setState({ checkStatus: getOnline() ? "error" : "offline" });
      }
    })().finally(() => {
      activeCheckPromise = null;
      activeCheckIsManual = false;
    });

    return activeCheckPromise;
  }

  function setAutoCheckUpdates(enabled: boolean): void {
    autoCheckOverridden = true;
    setState({ autoCheckUpdates: enabled });
    void kvStore.set(AUTO_CHECK_KEY, enabled).catch(() => {});

    if (enabled) {
      startAutoScheduler();
      if (state.updateAvailable) {
        setState({ promptVisible: true });
      } else if (getOnline() && registration) {
        void checkForUpdates("auto");
      }
    } else {
      stopAutoScheduler();
    }
  }

  function applyUpdate(): void {
    if (!registration?.waiting) return;
    userRequestedUpdate = true;
    setState({ updating: true, promptVisible: false });
    registration.waiting.postMessage({ type: "SKIP_WAITING" });

    if (fallbackTimer === null) {
      fallbackTimer = setTimeoutFn(() => {
        fallbackTimer = null;
        if (userRequestedUpdate) {
          triggerReloadOnce();
        }
      }, applyFallbackMs);
    }
  }

  function dismissPrompt(): void {
    setState({ promptVisible: false });
  }

  function subscribe(listener: () => void): () => void {
    void hydratePreferences();
    bindGlobalObservers();
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }

  function getSnapshot(): PWAState {
    return state;
  }

  function getServerSnapshot(): PWAState {
    return SERVER_SNAPSHOT;
  }

  function destroy(): void {
    stopAutoScheduler();
    cleanupNetworkAndVisibility?.();
    cleanupNetworkAndVisibility = null;
    cleanupRegistration?.();
    cleanupRegistration = null;
    if (fallbackTimer !== null) {
      clearTimeoutFn(fallbackTimer);
      fallbackTimer = null;
    }
    subscribers.clear();
  }

  return {
    init,
    subscribe,
    getSnapshot,
    getServerSnapshot,
    checkForUpdates,
    setAutoCheckUpdates,
    applyUpdate,
    dismissPrompt,
    requestPersistentStorage,
    cacheLocale,
    destroy,
  };
}

const defaultManager = createPWAManager();

export const initPWA = defaultManager.init;
export const subscribePWA = defaultManager.subscribe;
export const getPWASnapshot = defaultManager.getSnapshot;
export const getPWAServerSnapshot = defaultManager.getServerSnapshot;
export const checkForPWAUpdates = defaultManager.checkForUpdates;
export const setAutoCheckPWAUpdates = defaultManager.setAutoCheckUpdates;
export const applyPWAUpdate = defaultManager.applyUpdate;
export const dismissPWAUpdatePrompt = defaultManager.dismissPrompt;
export const requestPWAPersistentStorage = defaultManager.requestPersistentStorage;
export const cacheLocaleInServiceWorker = defaultManager.cacheLocale;
