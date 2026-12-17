import { describe, expect, it } from "vite-plus/test";
import { createInMemoryKeyValueStore } from "./kvStore";
import { createPWAManager } from "./pwaManager";
import type {
  PWARegistrationLike,
  PWAServiceWorkerContainerLike,
  PWAServiceWorkerLike,
} from "./pwa.types";

function createFakeWorker(initialState: ServiceWorkerState = "installing"): {
  worker: PWAServiceWorkerLike;
  messages: unknown[];
  setState: (next: ServiceWorkerState) => void;
} {
  const listeners = new Set<() => void>();
  const messages: unknown[] = [];
  let state: ServiceWorkerState = initialState;

  const worker: PWAServiceWorkerLike = {
    get state() {
      return state;
    },
    postMessage(msg: unknown) {
      messages.push(msg);
    },
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
  };

  return {
    worker,
    messages,
    setState(next: ServiceWorkerState) {
      state = next;
      for (const fn of Array.from(listeners)) fn();
    },
  };
}

function createFakeSWEnv(options?: { hasController?: boolean; onUpdate?: () => Promise<void> }) {
  const controllerListeners = new Set<() => void>();
  const updateListeners = new Set<() => void>();
  let controller: PWAServiceWorkerLike | null = options?.hasController
    ? createFakeWorker("activated").worker
    : null;

  const registration: PWARegistrationLike = {
    active: controller,
    installing: null,
    waiting: null,
    async update() {
      await options?.onUpdate?.();
    },
    addEventListener(_type, listener) {
      updateListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      updateListeners.delete(listener);
    },
  };

  const container: PWAServiceWorkerContainerLike = {
    get controller() {
      return controller;
    },
    async register() {
      return registration;
    },
    addEventListener(_type, listener) {
      controllerListeners.add(listener);
    },
    removeEventListener(_type, listener) {
      controllerListeners.delete(listener);
    },
  };

  return {
    container,
    registration,
    emitUpdateFound(worker: PWAServiceWorkerLike) {
      registration.installing = worker;
      for (const fn of Array.from(updateListeners)) fn();
    },
    emitControllerChange(nextController: PWAServiceWorkerLike) {
      controller = nextController;
      registration.active = nextController;
      registration.waiting = null;
      for (const fn of Array.from(controllerListeners)) fn();
    },
  };
}

describe("pwaManager", () => {
  it("defaults autoCheckUpdates to false and never reloads on first install", async () => {
    const env = createFakeSWEnv({ hasController: false });
    const installing = createFakeWorker("installing");
    env.registration.installing = installing.worker;

    let reloads = 0;
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      reload: () => {
        reloads += 1;
      },
    });

    await manager.init("/");
    expect(manager.getSnapshot().autoCheckUpdates).toBe(false);
    expect(manager.getSnapshot().offlineStatus).toBe("installing");

    installing.setState("installed");
    expect(manager.getSnapshot().offlineStatus).toBe("ready");
    expect(manager.getSnapshot().updateAvailable).toBe(false);

    env.emitControllerChange(installing.worker);
    expect(reloads).toBe(0);
    manager.destroy();
  });

  it("detects a waiting update silently when opted out, then surfaces prompt on manual check or opt-in", async () => {
    const env = createFakeSWEnv({ hasController: true });
    const kvStore = createInMemoryKeyValueStore();
    const manager = createPWAManager({
      kvStore,
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      reload: () => {},
    });

    await manager.init("/");

    const nextWorker = createFakeWorker("installing");
    env.emitUpdateFound(nextWorker.worker);
    nextWorker.setState("installed");
    env.registration.installing = null;
    env.registration.waiting = nextWorker.worker;

    // Opted out -> updateAvailable is true, but unsolicited toast prompt stays hidden
    expect(manager.getSnapshot().updateAvailable).toBe(true);
    expect(manager.getSnapshot().promptVisible).toBe(false);

    // Manual check surfaces prompt immediately
    await manager.checkForUpdates("manual");
    expect(manager.getSnapshot().promptVisible).toBe(true);
    expect(manager.getSnapshot().checkStatus).toBe("update-available");

    manager.dismissPrompt();
    expect(manager.getSnapshot().promptVisible).toBe(false);
    expect(manager.getSnapshot().updateAvailable).toBe(true);
    manager.destroy();
  });

  it("reports up-to-date and persists lastCheckedAt on manual check when no update exists", async () => {
    let nowMs = 1_700_000_000_000;
    const kvStore = createInMemoryKeyValueStore();
    const env = createFakeSWEnv({ hasController: true });

    const manager = createPWAManager({
      kvStore,
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      now: () => nowMs,
      reload: () => {},
    });

    await manager.init("/");
    await manager.checkForUpdates("manual");

    expect(manager.getSnapshot().checkStatus).toBe("up-to-date");
    expect(manager.getSnapshot().lastCheckedAt).toBe(nowMs);
    expect(await kvStore.get<number>("app:pwa-last-checked-at")).toBe(nowMs);

    nowMs += 5000;
    await manager.checkForUpdates("manual");
    expect(manager.getSnapshot().lastCheckedAt).toBe(nowMs);
    manager.destroy();
  });

  it("handles offline manual checks cleanly without throwing", async () => {
    let online = false;
    const env = createFakeSWEnv({ hasController: true });
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => online,
      reload: () => {},
    });

    await manager.init("/");
    await manager.checkForUpdates("manual");
    expect(manager.getSnapshot().checkStatus).toBe("offline");
    expect(manager.getSnapshot().isOnline).toBe(false);

    online = true;
    await manager.checkForUpdates("manual");
    expect(manager.getSnapshot().checkStatus).toBe("up-to-date");
    manager.destroy();
  });

  it("awaits installing -> installed during manual check and applies update with SKIP_WAITING + single reload", async () => {
    const nextWorker = createFakeWorker("installing");
    let envRef: ReturnType<typeof createFakeSWEnv>;
    const env = createFakeSWEnv({
      hasController: true,
      async onUpdate() {
        envRef.emitUpdateFound(nextWorker.worker);
      },
    });
    envRef = env;

    let reloads = 0;
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      reload: () => {
        reloads += 1;
      },
    });

    await manager.init("/");
    const checkPromise = manager.checkForUpdates("manual");
    await Promise.resolve();
    expect(manager.getSnapshot().checkStatus).toBe("checking");

    env.registration.waiting = nextWorker.worker;
    env.registration.installing = null;
    nextWorker.setState("installed");
    await checkPromise;

    expect(manager.getSnapshot().updateAvailable).toBe(true);
    expect(manager.getSnapshot().promptVisible).toBe(true);

    manager.applyUpdate();
    expect(manager.getSnapshot().updating).toBe(true);
    expect(nextWorker.messages).toEqual([{ type: "SKIP_WAITING" }]);

    env.emitControllerChange(nextWorker.worker);
    env.emitControllerChange(nextWorker.worker);
    expect(reloads).toBe(1);
    manager.destroy();
  });

  it("persists autoCheckUpdates opt-in and cleans up interval scheduler when disabled", async () => {
    const kvStore = createInMemoryKeyValueStore();
    const env = createFakeSWEnv({ hasController: true });
    let clearedCount = 0;

    const manager = createPWAManager({
      kvStore,
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      setIntervalFn: () => 42 as unknown as ReturnType<typeof setInterval>,
      clearIntervalFn: () => {
        clearedCount += 1;
      },
      reload: () => {},
    });

    await manager.init("/");
    manager.setAutoCheckUpdates(true);
    expect(manager.getSnapshot().autoCheckUpdates).toBe(true);
    expect(await kvStore.get<boolean>("app:pwa-auto-check-updates")).toBe(true);

    manager.setAutoCheckUpdates(false);
    expect(manager.getSnapshot().autoCheckUpdates).toBe(false);
    expect(await kvStore.get<boolean>("app:pwa-auto-check-updates")).toBe(false);
    expect(clearedCount).toBeGreaterThanOrEqual(1);
    manager.destroy();
  });

  it("clears updateAvailable and promptVisible on secondary tabs when controllerchange fires", async () => {
    const env = createFakeSWEnv({ hasController: true });
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      reload: () => {},
    });

    await manager.init("/");

    const nextWorker = createFakeWorker("installing");
    env.emitUpdateFound(nextWorker.worker);
    nextWorker.setState("installed");
    env.registration.installing = null;
    env.registration.waiting = nextWorker.worker;
    await manager.checkForUpdates("manual");

    expect(manager.getSnapshot().updateAvailable).toBe(true);
    expect(manager.getSnapshot().promptVisible).toBe(true);

    // Another tab activated the waiting SW -> secondary tab sees controllerchange without userRequestedUpdate
    env.emitControllerChange(nextWorker.worker);
    expect(manager.getSnapshot().updateAvailable).toBe(false);
    expect(manager.getSnapshot().promptVisible).toBe(false);
    expect(manager.getSnapshot().updating).toBe(false);
    manager.destroy();
  });

  it("re-posts the active locale after a new service worker takes control", async () => {
    const env = createFakeSWEnv({ hasController: true });
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => true,
      reload: () => {},
    });

    await manager.init("/");
    manager.cacheLocale("zh-TW");

    const nextWorker = createFakeWorker("installing");
    env.emitUpdateFound(nextWorker.worker);
    nextWorker.setState("installed");
    env.registration.installing = null;
    env.registration.waiting = nextWorker.worker;
    env.emitControllerChange(nextWorker.worker);

    expect(nextWorker.messages).toContainEqual({ type: "CACHE_LOCALE", locale: "zh-TW" });
    manager.destroy();
  });

  it("surfaces offline checkStatus when manual check coalesces onto an in-flight auto check", async () => {
    let online = true;
    const env = createFakeSWEnv({ hasController: true });
    const manager = createPWAManager({
      kvStore: createInMemoryKeyValueStore(),
      serviceWorker: env.container,
      storage: null,
      isOnline: () => online,
      reload: () => {},
    });

    await manager.init("/");
    online = false;
    const autoCheck = manager.checkForUpdates("auto");
    const manualCheck = manager.checkForUpdates("manual");
    await Promise.all([autoCheck, manualCheck]);

    expect(manager.getSnapshot().checkStatus).toBe("offline");
    manager.destroy();
  });
});
