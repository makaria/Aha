import type { KeyValueStore } from "./kvStore";

export type OfflineReadyStatus = "unsupported" | "idle" | "installing" | "ready" | "error";

export type UpdateCheckStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "update-available"
  | "offline"
  | "error";

export type UpdateCheckSource = "manual" | "auto";

export interface PWAState {
  supported: boolean;
  offlineStatus: OfflineReadyStatus;
  isOnline: boolean;
  storagePersisted: boolean;
  autoCheckUpdates: boolean;
  checkStatus: UpdateCheckStatus;
  updateAvailable: boolean;
  promptVisible: boolean;
  updating: boolean;
  lastCheckedAt: number | null;
}

export interface PWAServiceWorkerLike {
  state: ServiceWorkerState;
  postMessage: (message: unknown) => void;
  addEventListener: (type: "statechange", listener: () => void) => void;
  removeEventListener: (type: "statechange", listener: () => void) => void;
}

export interface PWARegistrationLike {
  active: PWAServiceWorkerLike | null;
  installing: PWAServiceWorkerLike | null;
  waiting: PWAServiceWorkerLike | null;
  update: () => Promise<unknown>;
  addEventListener: (type: "updatefound", listener: () => void) => void;
  removeEventListener: (type: "updatefound", listener: () => void) => void;
}

export interface PWAServiceWorkerContainerLike {
  controller: PWAServiceWorkerLike | null;
  register: (scriptURL: string, options?: RegistrationOptions) => Promise<PWARegistrationLike>;
  addEventListener: (type: "controllerchange", listener: () => void) => void;
  removeEventListener: (type: "controllerchange", listener: () => void) => void;
}

export interface PWAStorageLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

export interface PWAManagerDeps {
  kvStore?: KeyValueStore;
  serviceWorker?: PWAServiceWorkerContainerLike | null;
  storage?: PWAStorageLike | null;
  isOnline?: () => boolean;
  onOnlineChange?: (listener: (online: boolean) => void) => () => void;
  onVisibilityChange?: (listener: (visible: boolean) => void) => () => void;
  reload?: () => void;
  now?: () => number;
  setIntervalFn?: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof setInterval>) => void;
  setTimeoutFn?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (id: ReturnType<typeof setTimeout>) => void;
  autoCheckThrottleMs?: number;
  autoCheckIntervalMs?: number;
  applyFallbackMs?: number;
}
