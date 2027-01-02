import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".gif": "image/gif",
};

function trackRuntimeErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return errors;
}

async function waitForServiceWorkerReady(page: Page): Promise<void> {
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          if (!("serviceWorker" in navigator)) return false;
          const reg = await navigator.serviceWorker.ready;
          return Boolean(reg.active && navigator.serviceWorker.controller);
        }),
      { timeout: 15_000 },
    )
    .toBe(true);
}

test.describe("PWA offline, manifests, and opt-in updates", () => {
  test("installs full suite from home and plays every game completely offline", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);

    await page.goto("./");
    await waitForServiceWorkerReady(page);

    await page.locator("header").getByRole("button", { name: "Offline" }).click();
    const offlinePopover = page.locator("header [popover]:popover-open");
    await expect(offlinePopover.getByText(/Ready for offline play/)).toBeVisible();
    await page.keyboard.press("Escape");

    await context.setOffline(true);

    // Home still loads offline
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Aha!" })).toBeVisible();

    // Chat Noir (never visited online in this context) loads & plays offline with query params
    await page.goto("Chat-Noir?r=11&d=n&s=12345");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);
    const firstOpen = page.locator('svg [role="gridcell"][aria-label*=", open,"]').first();
    const coordPrefix = (await firstOpen.getAttribute("aria-label"))!.split(", open,")[0];
    const targetHex = page.locator(`svg [role="gridcell"][aria-label^="${coordPrefix},"]`);
    await targetHex.click();
    await expect(targetHex).toHaveAttribute("aria-label", /blocked wall/);

    // Mine Sweeper (never visited online in this context) loads & plays offline
    await page.goto("Mine-Sweeper?p=beginner&s=123456");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(81);
    const center = page.locator('[role="grid"] [data-cell-idx="40"]');
    await center.click();
    await expect(center).toHaveAttribute("aria-label", /empty/);

    // Lava Fountain (never visited online in this context) loads & plays offline
    await page.goto("Lava-Fountain");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);
    const totem = page.getByTestId("totem-2-2");
    const initialTotemState = await totem.getAttribute("data-state");
    await totem.click();
    await expect(totem).toHaveAttribute(
      "data-state",
      initialTotemState === "fire" ? "water" : "fire",
    );

    expect(errors).toEqual([]);
    await context.close();
  });

  test("supports direct per-game entry offline across trailing slash and query variants", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);

    await page.goto("Chat-Noir");
    await waitForServiceWorkerReady(page);
    await context.setOffline(true);

    for (const target of ["Chat-Noir", "Chat-Noir/", "Chat-Noir?r=11&d=n&s=999"]) {
      await page.goto(target);
      await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);
    }

    expect(errors).toEqual([]);
    await context.close();
  });

  test("serves rich root/game manifests and syncs head metadata across SPA navigation", async ({
    page,
    request,
    baseURL,
  }) => {
    const errors = trackRuntimeErrors(page);
    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;

    const rootRes = await request.get(`${baseURL}manifest.webmanifest`);
    expect(rootRes.status()).toBe(200);
    const rootManifest = (await rootRes.json()) as {
      id: string;
      start_url: string;
      scope: string;
      theme_color: string;
      display_override: string[];
      categories: string[];
      launch_handler: { client_mode: string[] };
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
      shortcuts: Array<{ name: string; url: string; icons?: Array<{ src: string }> }>;
    };
    expect(rootManifest.id).toBe(normalizedBase);
    expect(rootManifest.start_url).toBe(normalizedBase);
    expect(rootManifest.scope).toBe(normalizedBase);
    expect(rootManifest.theme_color).toBe("#defbed");
    expect(rootManifest.display_override).toEqual(["standalone", "minimal-ui"]);
    expect(rootManifest.categories).toEqual(["games", "puzzle", "education"]);
    expect(rootManifest.launch_handler).toEqual({ client_mode: ["navigate-existing", "auto"] });
    expect(rootManifest.icons.map((i) => `${i.sizes}:${i.purpose}`)).toEqual([
      "192x192:any",
      "512x512:any",
      "any:any",
      "512x512:maskable",
    ]);
    for (const icon of rootManifest.icons) {
      expect(icon.src.startsWith(normalizedBase)).toBe(true);
      expect(icon.src).toMatch(/\?v=[0-9a-f]{8}$/);
    }
    for (const shortcut of rootManifest.shortcuts) {
      for (const icon of shortcut.icons ?? []) {
        expect(icon.src.startsWith(normalizedBase)).toBe(true);
        expect(icon.src).toMatch(/\?v=[0-9a-f]{8}$/);
      }
    }
    expect(rootManifest.shortcuts.map((s) => s.url)).toEqual([
      `${normalizedBase}Chat-Noir/?launch=suite`,
      `${normalizedBase}Mine-Sweeper/?launch=suite`,
      `${normalizedBase}Lava-Fountain/?launch=suite`,
    ]);

    for (const [slug, route] of [
      ["chat-noir", "Chat-Noir"],
      ["mine-sweeper", "Mine-Sweeper"],
      ["lava-fountain", "Lava-Fountain"],
    ] as const) {
      const gameManifestRes = await request.get(`${baseURL}manifests/${slug}.webmanifest`);
      expect(gameManifestRes.status()).toBe(200);
      const gameManifest = (await gameManifestRes.json()) as {
        id: string;
        start_url: string;
        scope: string;
      };
      expect(gameManifest.id).toBe(`${normalizedBase}${route}`);
      expect(gameManifest.start_url).toBe(`${normalizedBase}${route}/`);
      expect(gameManifest.scope).toBe(`${normalizedBase}${route}`);
    }

    await page.goto("./");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /manifest\.webmanifest$/,
    );
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
      "href",
      /icon\.svg\?v=[0-9a-f]{8}$/,
    );
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
      "content",
      "Aha!",
    );
    await expect(
      page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]'),
    ).toHaveAttribute("content", "#defbed");

    await page
      .getByRole("link", { name: /Mine Sweeper/ })
      .first()
      .click();
    await expect(page).toHaveURL(/Mine-Sweeper/);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /manifests\/mine-sweeper\.webmanifest$/,
    );
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
      "href",
      /icons\/mine-sweeper\.svg\?v=[0-9a-f]{8}$/,
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      "href",
      /icons\/mine-sweeper-192\.png\?v=[0-9a-f]{8}$/,
    );
    await expect(
      page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]'),
    ).toHaveAttribute("content", "#d8dce1");
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
      "content",
      "Mine Sweeper",
    );

    expect(errors).toEqual([]);
  });

  test("supports opt-in update checks, real SW update prompt, dismiss, and applyUpdate reload", async ({
    browser,
  }) => {
    const distDir = path.resolve("dist");
    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    const originalSwText = await fs.readFile(path.join(distDir, "sw.js"), "utf8");
    const match = /const SW_REVISION = "([^"]+)";/.exec(originalSwText);
    expect(match).toBeTruthy();
    const oldRev = match![1];
    const newRev = `${oldRev}-e2e`;
    const bumpedSwText = originalSwText.replace(
      `const SW_REVISION = "${oldRev}";`,
      `const SW_REVISION = "${newRev}";`,
    );

    let serveUpdatedSw = false;

    const server = http.createServer(async (req, res) => {
      const reqPath = (req.url ?? "/").split("?")[0];
      if (!reqPath.startsWith(normalizedBase)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }

      const relPath = reqPath.slice(normalizedBase.length).replace(/^\/+/, "");
      if (relPath === "sw.js") {
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(serveUpdatedSw ? bumpedSwText : originalSwText);
        return;
      }

      let filePath = path.resolve(distDir, relPath);
      if (!filePath.startsWith(distDir)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }

      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, "index.html");
        }
      } catch {
        filePath = path.join(distDir, "index.html");
      }

      try {
        const data = await fs.readFile(filePath);
        const ext = path.extname(filePath);
        res.statusCode = 200;
        res.setHeader("Content-Type", MIME_TYPES[ext] ?? "application/octet-stream");
        res.end(data);
      } catch {
        res.statusCode = 404;
        res.end("Not found");
      }
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const { port } = server.address() as AddressInfo;
    const serverBaseURL = `http://127.0.0.1:${port}${normalizedBase}`;

    const context = await browser.newContext({ baseURL: serverBaseURL });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);

    try {
      await page.goto("./");
      await waitForServiceWorkerReady(page);

      // Open Offline menu: Auto-check defaults to false; manual check reports Up to date
      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      const offlinePopover = page.locator("header [popover]:popover-open");
      const autoSwitch = offlinePopover.getByRole("switch", { name: "Auto-check for updates" });
      await expect(autoSwitch).toHaveAttribute("aria-checked", "false");

      await offlinePopover.getByRole("button", { name: /Check for Updates/ }).click();
      await expect(offlinePopover.getByText("Up to date ✓")).toBeVisible();

      // Opt in and verify persistence across reload
      await autoSwitch.click();
      await expect(autoSwitch).toHaveAttribute("aria-checked", "true");
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem("app:pwa-auto-check-updates")), {
          timeout: 5000,
        })
        .toBe("true");
      await page.keyboard.press("Escape");

      await page.reload();
      await waitForServiceWorkerReady(page);

      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      await expect(
        page.locator("header [popover]:popover-open").getByRole("switch", {
          name: "Auto-check for updates",
        }),
      ).toHaveAttribute("aria-checked", "true");

      // Serve bumped SW_REVISION and trigger update check
      serveUpdatedSw = true;

      await page
        .locator("header [popover]:popover-open")
        .getByRole("button", { name: /Check for Updates/ })
        .click();
      await page.keyboard.press("Escape");

      // Persistent toast appears via popover="manual"
      const toast = page.locator('[aria-label="App update available"]:popover-open');
      await expect(toast).toBeVisible({ timeout: 10_000 });

      // Dismiss with "Later" -> toast hides, menu keeps "Update Now"
      await toast.getByRole("button", { name: "Later" }).click();
      await expect(toast).toHaveCount(0);

      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      const updateNowInMenu = page
        .locator("header [popover]:popover-open")
        .getByRole("button", { name: /Update Now/ });
      await expect(updateNowInMenu).toBeVisible();

      // Seed a legacy unrevisioned runtime cache to confirm activate prunes stale runtime caches
      await page.evaluate(async () => {
        const legacyCache = await caches.open("aha-runtime-v1");
        await legacyCache.put("./legacy-entry", new Response("stale"));
      });

      // Click "Update Now" -> activates new SW, cleans old precache + legacy runtime cache, and reloads
      await Promise.all([page.waitForEvent("load"), updateNowInMenu.click()]);
      await waitForServiceWorkerReady(page);

      const cacheKeys = await page.evaluate(async () => caches.keys());
      expect(cacheKeys).toContain(`aha-precache-${newRev}`);
      expect(cacheKeys).not.toContain(`aha-precache-${oldRev}`);
      expect(cacheKeys).not.toContain("aha-runtime-v1");

      expect(errors).toEqual([]);
    } finally {
      await context.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("busts cache with __sw_rev and aborts SW update if precached HTML fails revision verification", async ({
    browser,
  }) => {
    const distDir = path.resolve("dist");
    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    const originalSwText = await fs.readFile(path.join(distDir, "sw.js"), "utf8");
    const revMatch = /const SW_REVISION = "([^"]+)";/.exec(originalSwText);
    expect(revMatch).toBeTruthy();
    const oldRev = revMatch![1];
    const newRev = `${oldRev}-revcheck`;
    const bumpedSwText = originalSwText.replace(
      `const SW_REVISION = "${oldRev}";`,
      `const SW_REVISION = "${newRev}";`,
    );

    const manifestMatch = /const PRECACHE_MANIFEST = (\[[\s\S]*?\n\]);/.exec(originalSwText);
    expect(manifestMatch).toBeTruthy();
    const precacheManifest = JSON.parse(manifestMatch![1]) as Array<{
      url: string;
      revision: string;
      immutable: boolean;
    }>;
    const chatNoirEntry = precacheManifest.find((entry) => entry.url === "./Chat-Noir/index.html");
    expect(chatNoirEntry).toBeTruthy();
    const expectedChatNoirRev = chatNoirEntry!.revision;
    const realChatNoirHtml = await fs.readFile(
      path.join(distDir, "Chat-Noir", "index.html"),
      "utf8",
    );

    let serveUpdatedSw = false;
    let corruptChatNoirHtml = false;
    const chatNoirRequests: string[] = [];

    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
      const reqPath = reqUrl.pathname;
      if (!reqPath.startsWith(normalizedBase)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }

      const relPath = reqPath.slice(normalizedBase.length).replace(/^\/+/, "");
      if (relPath === "sw.js") {
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(serveUpdatedSw ? bumpedSwText : originalSwText);
        return;
      }

      if (relPath === "Chat-Noir/index.html") {
        chatNoirRequests.push(req.url ?? "");
        if (serveUpdatedSw) {
          const revParam = reqUrl.searchParams.get("__sw_rev");
          if (corruptChatNoirHtml || revParam !== expectedChatNoirRev) {
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end("<!doctype html><html><body>stale</body></html>");
            return;
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(realChatNoirHtml);
          return;
        }
      }

      let filePath = path.resolve(distDir, relPath);
      if (!filePath.startsWith(distDir)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }

      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, "index.html");
        }
      } catch {
        filePath = path.join(distDir, "index.html");
      }

      try {
        const data = await fs.readFile(filePath);
        const ext = path.extname(filePath);
        res.statusCode = 200;
        res.setHeader("Content-Type", MIME_TYPES[ext] ?? "application/octet-stream");
        res.end(data);
      } catch {
        res.statusCode = 404;
        res.end("Not found");
      }
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const { port } = server.address() as AddressInfo;
    const serverBaseURL = `http://127.0.0.1:${port}${normalizedBase}`;

    const context = await browser.newContext({ baseURL: serverBaseURL });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(`pageerror: ${err.message}`));

    try {
      // Phase 1: Install initial valid SW
      await page.goto("./");
      await waitForServiceWorkerReady(page);

      // Phase 2: Serve bumped SW + corrupted Chat-Noir/index.html -> install must abort
      serveUpdatedSw = true;
      corruptChatNoirHtml = true;

      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      const offlinePopover = page.locator("header [popover]:popover-open");
      await offlinePopover.getByRole("button", { name: /Check for Updates/ }).click();
      await expect(offlinePopover.getByText("Check failed")).toBeVisible({ timeout: 10_000 });
      await expect(offlinePopover.getByRole("button", { name: /Update Now/ })).toHaveCount(0);

      expect(chatNoirRequests.some((url) => url.includes(`__sw_rev=${expectedChatNoirRev}`))).toBe(
        true,
      );

      const abortState = await page.evaluate(async (targetNewRev) => {
        const keys = await caches.keys();
        const reg = await navigator.serviceWorker.ready;
        const activeRev = await new Promise<string | null>((resolve) => {
          const controller = reg.active;
          if (!controller) {
            resolve(null);
            return;
          }
          const channel = new MessageChannel();
          channel.port1.onmessage = (event) => {
            resolve((event.data as { revision?: string } | null)?.revision ?? null);
          };
          controller.postMessage({ type: "GET_VERSION" }, [channel.port2]);
        });
        let hasPoisonedChatNoir = false;
        const partialCacheName = `aha-precache-${targetNewRev}`;
        if (keys.includes(partialCacheName)) {
          const partialCache = await caches.open(partialCacheName);
          const match = await partialCache.match(new URL("./Chat-Noir/index.html", reg.scope).href);
          hasPoisonedChatNoir = Boolean(match);
        }
        return {
          keys,
          hasWaiting: Boolean(reg.waiting),
          activeRev,
          hasPoisonedChatNoir,
        };
      }, newRev);
      expect(abortState.keys).toContain(`aha-precache-${oldRev}`);
      expect(abortState.hasWaiting).toBe(false);
      expect(abortState.activeRev).toBe(oldRev);
      expect(abortState.hasPoisonedChatNoir).toBe(false);

      await page.goto("Chat-Noir");
      await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);
      await expect(page.locator("body")).not.toContainText("stale");

      // Phase 3: Bare URL still returns stale HTML, but ?__sw_rev=<rev> returns real HTML
      corruptChatNoirHtml = false;
      const recoveryErrors = trackRuntimeErrors(page);

      await page.goto("./");
      await waitForServiceWorkerReady(page);
      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      const recoveryPopover = page.locator("header [popover]:popover-open");
      await recoveryPopover.getByRole("button", { name: /Check for Updates/ }).click();

      const updateNowBtn = recoveryPopover.getByRole("button", { name: /Update Now/ });
      await expect(updateNowBtn).toBeVisible({ timeout: 10_000 });
      await Promise.all([page.waitForEvent("load"), updateNowBtn.click()]);
      await waitForServiceWorkerReady(page);

      const cacheKeysAfterUpdate = await page.evaluate(async () => caches.keys());
      expect(cacheKeysAfterUpdate).toContain(`aha-precache-${newRev}`);
      expect(cacheKeysAfterUpdate).not.toContain(`aha-precache-${oldRev}`);

      await context.setOffline(true);
      await page.goto("Chat-Noir");
      await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);

      expect(pageErrors).toEqual([]);
      expect(recoveryErrors).toEqual([]);
    } finally {
      await context.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("renders OfflineMenu and update prompt with zero horizontal overflow on Mobile & iPad", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);
    await page.emulateMedia({ colorScheme: "dark" });

    for (const vp of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("./");
      await waitForServiceWorkerReady(page);

      // Single OfflineMenu instance in header at every viewport
      await expect(page.locator("header").getByRole("button", { name: "Offline" })).toHaveCount(1);

      await page.locator("header").getByRole("button", { name: "Offline" }).click();
      await expect(page.locator("header [popover]:popover-open")).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.keyboard.press("Escape");
    }

    // Opening mobile Games drawer at 375x812 and resizing to 768x1024 closes modal cleanly
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: /Open games menu/ }).click();
    await expect(page.locator("dialog:modal")).toHaveCount(1);
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.locator("dialog:modal")).toHaveCount(0);
    await page.locator("header").getByRole("link", { name: "Chat Noir" }).click();
    await expect(page).toHaveURL(/Chat-Noir/);

    expect(errors).toEqual([]);
    await context.close();
  });

  test("locks single-game standalone PWA to that game while keeping ?launch=suite in suite mode", async ({
    browser,
    baseURL,
  }) => {
    // 1. Single-game standalone launch on Chat-Noir
    const singleContext = await browser.newContext({ baseURL });
    await singleContext.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = ((query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return origMatchMedia(query);
      }) as typeof window.matchMedia;
    });

    const singlePage = await singleContext.newPage();
    const singleErrors = trackRuntimeErrors(singlePage);

    await singlePage.goto("Chat-Noir");
    await expect(
      singlePage.locator("header").getByText("Chat Noir", { exact: true }),
    ).toBeVisible();
    await expect(singlePage.locator("header").getByRole("link", { name: "Home" })).toHaveCount(0);
    await expect(
      singlePage.locator("header").getByRole("link", { name: "Mine Sweeper" }),
    ).toHaveCount(0);
    await expect(
      singlePage.locator("header").getByRole("button", { name: /games menu/i }),
    ).toHaveCount(0);
    await expect(singlePage.locator("footer")).toHaveCount(0);

    await singlePage.locator("header").getByRole("button", { name: "Offline" }).click();
    const popover = singlePage.locator("header [popover]:popover-open");
    await expect(popover.getByText("Chat Noir is installed ✓")).toBeVisible();
    const openSuiteLink = popover.getByRole("link", { name: /Open All Games in Browser/ });
    await expect(openSuiteLink).toBeVisible();
    await expect(openSuiteLink).toHaveAttribute("target", "_blank");
    await expect(popover.getByRole("link", { name: /Save Local HTML File/i })).toHaveCount(0);
    await singlePage.keyboard.press("Escape");

    // Reload preserves single-game locked mode and fits cleanly on Mobile & iPad
    await singlePage.reload();
    await expect(singlePage.locator("header").getByRole("link", { name: "Home" })).toHaveCount(0);
    for (const vp of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
    ]) {
      await singlePage.setViewportSize(vp);
      const overflow = await singlePage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    expect(singleErrors).toEqual([]);
    await singleContext.close();

    // 2. Suite standalone launch via ?launch=suite shortcut keeps full suite navbar
    const suiteContext = await browser.newContext({ baseURL });
    await suiteContext.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = ((query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return origMatchMedia(query);
      }) as typeof window.matchMedia;
    });

    const suitePage = await suiteContext.newPage();
    const suiteErrors = trackRuntimeErrors(suitePage);
    await suitePage.goto("Chat-Noir?launch=suite");
    await expect(suitePage.locator("header").getByRole("link", { name: "Home" })).toBeVisible();
    await expect(
      suitePage.locator("header").getByRole("link", { name: "Mine Sweeper" }),
    ).toBeVisible();

    // Navigating inside an already-installed standalone PWA must not swap <link rel="manifest">
    const initialManifestHref = await suitePage
      .locator('link[rel="manifest"]')
      .getAttribute("href");
    await suitePage.locator("header").getByRole("link", { name: "Mine Sweeper" }).click();
    await expect(suitePage).toHaveURL(/Mine-Sweeper/);
    await expect(suitePage.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      initialManifestHref!,
    );
    await suitePage.locator("header").getByRole("link", { name: "Home" }).click();
    await expect(suitePage.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      initialManifestHref!,
    );

    expect(suiteErrors).toEqual([]);
    await suiteContext.close();
  });

  test("downloads standalone offline HTML without SW interception or runtime caching", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, acceptDownloads: true });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);

    await page.goto("Chat-Noir");
    await waitForServiceWorkerReady(page);

    await page.locator("header").getByRole("button", { name: "Offline" }).click();
    const popover = page.locator("header [popover]:popover-open");
    const saveLink = popover.getByRole("link", { name: /Save Local HTML File/i });
    await expect(saveLink).toBeVisible();

    const expectedOfflineHtml = await fs.readFile(
      path.resolve("dist/offline/chat-noir.html"),
      "utf8",
    );

    const [download] = await Promise.all([page.waitForEvent("download"), saveLink.click()]);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const downloadedHtml = await fs.readFile(downloadPath!, "utf8");
    expect(downloadedHtml).toBe(expectedOfflineHtml);
    expect(downloadedHtml).not.toContain('<link rel="modulepreload"');
    expect(downloadedHtml).not.toContain("/assets/");

    // Ensure direct navigation to offline/*.html under active SW is not rewritten to ./index.html
    const response = await page.goto("offline/chat-noir.html");
    expect(response?.status()).toBe(200);
    const navigatedHtml = await response!.text();
    expect(navigatedHtml).toBe(expectedOfflineHtml);

    const cachedOfflineUrls = await page.evaluate(async () => {
      const keys = await caches.keys();
      const hits: string[] = [];
      for (const key of keys) {
        if (!key.startsWith("aha-runtime-")) continue;
        const cache = await caches.open(key);
        const requests = await cache.keys();
        for (const req of requests) {
          if (req.url.includes("/offline/")) hits.push(req.url);
        }
      }
      return hits;
    });
    expect(cachedOfflineUrls).toEqual([]);

    expect(errors).toEqual([]);
    await context.close();
  });

  test("prompts Safari reload-to-install after SPA navigation so fresh HTML carries game manifest", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    await page.goto("./");
    await page
      .getByRole("link", { name: /Chat Noir/ })
      .first()
      .click();
    await expect(page).toHaveURL(/Chat-Noir/);

    await page.locator("header").getByRole("button", { name: "Offline" }).click();
    const offlinePopover = page.locator("header [popover]:popover-open");
    await offlinePopover.getByRole("button", { name: /Install Chat Noir App/ }).click();

    const reloadBtn = offlinePopover.getByRole("button", {
      name: /Reload for Chat Noir Icon & Name/,
    });
    await expect(reloadBtn).toBeVisible();

    await Promise.all([page.waitForEvent("load"), reloadBtn.click()]);
    await expect(page).toHaveURL(/Chat-Noir/);

    // After fresh document load, the ready-to-install hint opens without needing another reload
    const reopenedPopover = page.locator("header [popover]:popover-open");
    await expect(reopenedPopover).toBeVisible();
    await expect(
      reopenedPopover.getByText(/Ready to install Chat Noir with its own icon and name/),
    ).toBeVisible();
    await expect(
      reopenedPopover.getByRole("button", { name: /Reload for Chat Noir Icon & Name/ }),
    ).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("ships per-game boot shells and chunk preloads without leaking .vite metadata", async () => {
    const distDir = path.resolve("dist");
    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    await expect(fs.stat(path.join(distDir, ".vite"))).rejects.toThrow();

    for (const rootHtmlName of ["index.html", "404.html"]) {
      const rootHtml = await fs.readFile(path.join(distDir, rootHtmlName), "utf8");
      expect(rootHtml).toContain(
        `<link rel="manifest" href="${normalizedBase}manifest.webmanifest"`,
      );
    }

    for (const [slug, route, chunkPrefix] of [
      ["chat-noir", "Chat-Noir", "ChatNoir-"],
      ["mine-sweeper", "Mine-Sweeper", "MineSweeper-"],
      ["lava-fountain", "Lava-Fountain", "LavaFountain-"],
    ] as const) {
      const html = await fs.readFile(path.join(distDir, route, "index.html"), "utf8");
      expect(html).toContain(
        `<link rel="manifest" href="${normalizedBase}manifests/${slug}.webmanifest"`,
      );
      expect(html).toContain('data-boot-shell="game"');
      expect(html).toMatch(
        new RegExp(`<link rel="modulepreload" crossorigin href="[^"]*${chunkPrefix}[^"]+\\.js">`),
      );
      expect(html).toMatch(
        new RegExp(`<link rel="stylesheet" crossorigin href="[^"]*${chunkPrefix}[^"]+\\.css">`),
      );
    }
  });

  test("offers Start fresh in RouteErrorFallback when game URL has invalid or corrupt params", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();

    const cases = [
      {
        badUrl: "Chat-Noir?r=999",
        cleanPath: /\/Chat-Noir\/?$/,
        cellSelector: 'svg [role="gridcell"]',
        cellCount: 121,
      },
      {
        badUrl: "Mine-Sweeper?p=bogus",
        cleanPath: /\/Mine-Sweeper\/?$/,
        cellSelector: '[role="grid"] [role="gridcell"]',
        cellCount: 81,
      },
      {
        badUrl: "Lava-Fountain?m=bogus",
        cleanPath: /\/Lava-Fountain\/?$/,
        cellSelector: '[role="grid"] [role="gridcell"]',
        cellCount: 9,
      },
      {
        badUrl: "Chat-Noir?r=11&d=n&s=123&w=g",
        cleanPath: /\/Chat-Noir\/?$/,
        cellSelector: 'svg [role="gridcell"]',
        cellCount: 121,
      },
      {
        badUrl: "Mine-Sweeper?g=AAAA",
        cleanPath: /\/Mine-Sweeper\/?$/,
        cellSelector: '[role="grid"] [role="gridcell"]',
        cellCount: 81,
      },
      {
        badUrl: "Lava-Fountain?m=random&p=5x5&mv=____",
        cleanPath: /\/Lava-Fountain\/?$/,
        cellSelector: '[role="grid"] [role="gridcell"]',
        cellCount: 9,
      },
    ];

    for (const c of cases) {
      await page.goto(c.badUrl);
      const alert = page.getByRole("alert");
      await expect(alert).toBeVisible();
      await expect(alert.getByRole("button", { name: "Retry" })).toBeVisible();
      const startFresh = alert.getByRole("button", { name: "Start fresh" });
      await expect(startFresh).toBeVisible();

      const errorsAfterRecovery: string[] = [];
      const onPageError = (err: Error) => errorsAfterRecovery.push(`pageerror: ${err.message}`);
      const onConsole = (msg: { type(): string; text(): string }) => {
        if (msg.type() === "error") errorsAfterRecovery.push(`console.error: ${msg.text()}`);
      };
      page.on("pageerror", onPageError);
      page.on("console", onConsole);

      await Promise.all([page.waitForEvent("load"), startFresh.click()]);
      await expect(page).toHaveURL(c.cleanPath);
      await expect(page.locator(c.cellSelector)).toHaveCount(c.cellCount);
      await page.reload();
      await expect(page.locator(c.cellSelector)).toHaveCount(c.cellCount);
      expect(errorsAfterRecovery).toEqual([]);

      page.off("pageerror", onPageError);
      page.off("console", onConsole);
    }

    await context.close();

    // Single-game standalone PWA mode recovers from corrupt URL via Start fresh and survives reload
    const standaloneContext = await browser.newContext({ baseURL });
    await standaloneContext.addInitScript(() => {
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = ((query: string) => {
        if (query === "(display-mode: standalone)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList;
        }
        return origMatchMedia(query);
      }) as typeof window.matchMedia;
    });

    const standalonePage = await standaloneContext.newPage();
    await standalonePage.goto("Chat-Noir?r=11&d=n&s=123&w=g");
    const standaloneAlert = standalonePage.getByRole("alert");
    await expect(standaloneAlert.getByRole("button", { name: "Start fresh" })).toBeVisible();

    const standaloneErrors = trackRuntimeErrors(standalonePage);
    await Promise.all([
      standalonePage.waitForEvent("load"),
      standaloneAlert.getByRole("button", { name: "Start fresh" }).click(),
    ]);
    await expect(standalonePage).toHaveURL(/\/Chat-Noir\/?$/);
    await expect(standalonePage.locator('svg [role="gridcell"]')).toHaveCount(121);
    await standalonePage.reload();
    await expect(standalonePage.locator('svg [role="gridcell"]')).toHaveCount(121);
    expect(standaloneErrors).toEqual([]);
    await standaloneContext.close();
  });
});
