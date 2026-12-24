import { describe, expect, it, vi } from "vite-plus/test";
import {
  createPWAInstallManager,
  type BeforeInstallPromptEvent,
  type PWAInstallMediaQueryLike,
  type PWAInstallWindowLike,
} from "./pwaInstallManager";

function createFakeWindow(options?: { pathname?: string; search?: string; standalone?: boolean }) {
  const listeners = new Map<string, Set<EventListener>>();
  const mqListeners = new Set<() => void>();
  let standalone = options?.standalone ?? false;
  const sessionData = new Map<string, string>();

  const mq: PWAInstallMediaQueryLike = {
    get matches() {
      return standalone;
    },
    addEventListener: (_type, fn) => mqListeners.add(fn),
    removeEventListener: (_type, fn) => mqListeners.delete(fn),
  };

  const win: PWAInstallWindowLike = {
    location: {
      pathname: options?.pathname ?? "/",
      search: options?.search ?? "",
      protocol: "https:",
    },
    navigator: { standalone: false },
    sessionStorage: {
      getItem: (k) => sessionData.get(k) ?? null,
      setItem: (k, v) => sessionData.set(k, v),
      removeItem: (k) => sessionData.delete(k),
    },
    matchMedia: () => mq,
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
  };

  return {
    win,
    listeners,
    mqListeners,
    sessionData,
    setStandalone(next: boolean) {
      standalone = next;
      for (const fn of mqListeners) fn();
    },
    dispatch(type: string, event: Event) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
  };
}

const findGameSlug = (routePath: string) => (routePath === "/Chat-Noir" ? "chat-noir" : undefined);

describe("createPWAInstallManager", () => {
  it("handles beforeinstallprompt, installApp accepted/dismissed, and clearDeferredPrompt", async () => {
    const fake = createFakeWindow({ pathname: "/Chat-Noir" });
    const manager = createPWAInstallManager({
      win: fake.win,
      baseUrl: "/",
      findGameSlug,
      onInstalled: vi.fn(),
    });
    const onNotify = vi.fn();
    manager.subscribe(onNotify);
    expect(manager.getSnapshot().canInstall).toBe(false);

    const promptEvent = {
      preventDefault: vi.fn(),
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
    } as unknown as BeforeInstallPromptEvent;

    fake.dispatch("beforeinstallprompt", promptEvent);
    expect(promptEvent.preventDefault).toHaveBeenCalled();
    expect(manager.getSnapshot().canInstall).toBe(true);
    expect(onNotify).toHaveBeenCalled();

    manager.clearDeferredPrompt();
    expect(manager.getSnapshot().canInstall).toBe(false);

    fake.dispatch("beforeinstallprompt", promptEvent);
    expect(await manager.installApp()).toBe(true);
    expect(manager.getSnapshot().canInstall).toBe(false);

    manager.destroy();
    expect(fake.listeners.get("beforeinstallprompt")?.size).toBe(0);
    expect(fake.mqListeners.size).toBe(0);
  });

  it("does not lock a normal browser tab on appinstalled, but locks standalone windows", () => {
    const fake = createFakeWindow({ pathname: "/Chat-Noir", standalone: false });
    const onInstalled = vi.fn();
    const manager = createPWAInstallManager({
      win: fake.win,
      baseUrl: "/",
      findGameSlug,
      onInstalled,
    });
    manager.init();

    // Browser tab appinstalled: marks installed without locking standaloneGameSlug.
    fake.dispatch("appinstalled", {} as Event);
    expect(manager.getSnapshot().isInstalled).toBe(true);
    expect(manager.getSnapshot().standaloneGameSlug).toBeNull();
    expect(onInstalled).toHaveBeenCalledTimes(1);

    // Standalone window transition locks to the active game and persists in sessionStorage.
    fake.setStandalone(false);
    expect(manager.getSnapshot().isInstalled).toBe(false);
    fake.setStandalone(true);
    expect(manager.getSnapshot().isInstalled).toBe(true);
    expect(manager.getSnapshot().standaloneGameSlug).toBe("chat-noir");
    expect(fake.sessionData.get("aha:pwa-launch-mode")).toBe("game:chat-noir");

    manager.destroy();
  });
});
