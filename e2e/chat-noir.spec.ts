import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";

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

test.describe("Chat Noir E2E smoke", () => {
  test("renders board, places walls, syncs URL, and supports Undo and New Game", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Chat-Noir");

    const cells = page.locator('svg [role="gridcell"]');
    await expect(cells).toHaveCount(121);

    const catGroup = page.locator("svg g.cn-cat");
    await expect(catGroup).toBeVisible();
    await expect(catGroup.locator("path").first()).toBeVisible();
    await expect(catGroup.locator(".cn-cat-eye")).toHaveCount(2);

    const firstOpen = page.locator('svg [role="gridcell"][aria-label*=", open,"]').first();
    const initialLabel = await firstOpen.getAttribute("aria-label");
    expect(initialLabel).toBeTruthy();
    const coordPrefix = initialLabel!.split(", open,")[0];
    const targetCell = page.locator(`svg [role="gridcell"][aria-label^="${coordPrefix},"]`);

    await targetCell.click();
    await expect(targetCell).toHaveAttribute("aria-label", /blocked wall/);
    await expect(page).not.toHaveURL(/[?&]m=/);
    await expect(catGroup.locator("path").first()).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(targetCell).toHaveAttribute("aria-label", /, open,/);

    // Both U and Z keyboard shortcuts undo a move
    await targetCell.click();
    await expect(targetCell).toHaveAttribute("aria-label", /blocked wall/);
    await page.keyboard.press("u");
    await expect(targetCell).toHaveAttribute("aria-label", /, open,/);

    await targetCell.click();
    await expect(targetCell).toHaveAttribute("aria-label", /blocked wall/);
    await page.keyboard.press("z");
    await expect(targetCell).toHaveAttribute("aria-label", /, open,/);

    const urlBeforeNew = page.url();
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await expect(page).not.toHaveURL(urlBeforeNew);
    await expect(cells).toHaveCount(121);

    expect(errors).toEqual([]);
  });

  test("switches difficulty, grid size (SVG <-> Canvas), and inspector toggles", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Chat-Noir");

    // On desktop (>= 1024px), DesktopSidebar starts closed; open Settings via TopBar toggle
    const topBar = page.locator('[data-game-slot="top-bar"]');
    const topBarSettingsBtn = topBar.getByRole("button", { name: "Settings" });
    const topBarHistoryBtn = topBar.getByRole("button", { name: /^History/ });
    const sidebar = page.locator("aside");
    await expect(sidebar).toBeHidden();
    await expect(topBarSettingsBtn).toHaveAttribute("aria-pressed", "false");
    const idleBg = await topBarSettingsBtn.evaluate((el) => getComputedStyle(el).backgroundColor);

    await topBarSettingsBtn.click();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /^History/ })).toHaveCount(0);
    await expect(sidebar.getByRole("button", { name: "Settings" })).toHaveCount(0);
    await expect(topBarSettingsBtn).toHaveAttribute("aria-pressed", "true");
    await expect(topBarSettingsBtn).not.toHaveCSS("background-color", idleBg);

    // Verify board size presets are 7x7, 9x9, 11x11, 13x13, Custom (no 15x15/20x20)
    await expect(page.getByRole("button", { name: "7×7" })).toBeVisible();
    await expect(page.getByRole("button", { name: "9×9" })).toBeVisible();
    await expect(page.getByRole("button", { name: "11×11" })).toBeVisible();
    await expect(page.getByRole("button", { name: "13×13" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Custom", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "15×15" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "20×20" })).toHaveCount(0);
    await expect(page.getByLabel("Size", { exact: true })).toHaveCount(0);

    // Switch difficulty to Hard and verify wall count updates across 9x9 -> 11x11 -> 13x13
    await page
      .getByRole("group", { name: "Difficulty" })
      .getByRole("button", { name: "Hard" })
      .click();
    await expect(page).toHaveURL(/[?&]d=h/);
    await expect(page.getByText("Escape Master")).toBeVisible();
    await page.getByRole("button", { name: "9×9" }).click();
    await expect(page.getByText("8+ walls")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "11×11" }).click();
    await expect(page.getByText("9+ walls")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "13×13" }).click();
    await expect(page.getByText("10+ walls")).toBeVisible({ timeout: 15000 });
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(169);

    // Switch to 25x25 via Custom board size -> Canvas renderer
    await page.getByRole("button", { name: "Custom", exact: true }).click();
    await page.getByLabel("Size", { exact: true }).fill("25");
    await page.getByRole("button", { name: "Apply" }).click();
    const canvas = page.locator('canvas[aria-label*="interactive canvas board"]');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box && box.width > 200 && box.height > 200).toBe(true);

    // Switch back to 11x11 -> SVG renderer and custom form hides
    await page.getByRole("button", { name: "11×11" }).click();
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);
    await expect(page.getByLabel("Size", { exact: true })).toHaveCount(0);
    // Hard generation runs in a worker; wait for the generated walls to commit before hinting.
    await expect(
      page.locator('svg [role="gridcell"][aria-label*="blocked wall"]').first(),
    ).toBeVisible({ timeout: 15000 });

    // Toggle Cat's Mind & Hint Button, then test direct Hint button
    await page.getByRole("switch", { name: /Cat's Mind/ }).click();
    await expect(page.getByRole("tab", { name: /1\. Measure Exits/ })).toBeVisible();

    await expect(page.getByRole("button", { name: "Hint", exact: true })).toHaveCount(0);
    await page.getByRole("switch", { name: /Hint Button/ }).click();
    const hintBtn = page.getByRole("button", { name: "Hint", exact: true });
    await expect(hintBtn).toBeVisible();
    await hintBtn.click();
    await expect(page.locator("svg .animate-hint-pulse")).toHaveCount(1);

    // TopBar History/Settings toggles switch & close <aside> in place
    await topBarHistoryBtn.click();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("heading", { name: /^Play History/ })).toBeVisible();
    await expect(topBarHistoryBtn).toHaveAttribute("aria-pressed", "true");
    await expect(topBarSettingsBtn).toHaveAttribute("aria-pressed", "false");

    await topBarHistoryBtn.click();
    await expect(sidebar).toBeHidden();
    await expect(topBarHistoryBtn).toHaveAttribute("aria-pressed", "false");

    expect(errors).toEqual([]);
  });

  test("opens and dismisses native modal dialog and popover menus", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Chat-Noir");

    // Native modal <dialog> for Guide
    await page.getByRole("button", { name: /Guide/i }).click();
    const modal = page.locator("dialog:modal");
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute("closedby", "any");
    const originalLink = modal.getByRole("link", { name: /Chat Noir \(gamedesign\.jp\)/i });
    await expect(originalLink).toBeVisible();
    await expect(originalLink).toHaveAttribute(
      "href",
      "https://www.gamedesign.jp/flash/chatnoir/chatnoir.html",
    );
    await expect(originalLink).toHaveAttribute("target", "_blank");
    await expect(originalLink).toHaveAttribute("rel", "noopener noreferrer");
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);

    // Native [popover="auto"] for Offline and Share menus
    await page.locator("header").getByRole("button", { name: "Offline" }).click();
    const offlinePopover = page.locator("header [popover]:popover-open");
    await expect(offlinePopover).toBeVisible();
    await expect(offlinePopover.getByText("Install Chat Noir App")).toBeVisible();
    await expect(offlinePopover.getByText("Save Local HTML File")).toBeVisible();

    await page.getByRole("button", { name: "Share" }).click();
    await expect(offlinePopover).toHaveCount(0);
    await expect(page.locator("[popover]:popover-open")).toHaveCount(1);

    expect(errors).toEqual([]);
  });

  test("serves per-game PWA manifest and runs standalone offline HTML over file://", async ({
    page,
    request,
    baseURL,
  }) => {
    const errors = trackRuntimeErrors(page);

    // Per-game PWA manifest check
    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    const manifestRes = await request.get(`${baseURL}manifests/chat-noir.webmanifest`);
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      id: string;
      name: string;
      icons: Array<{ sizes: string; purpose?: string }>;
    };
    expect(manifest.id).toBe(`${normalizedBase}Chat-Noir`);
    expect(manifest.name).toBe("Chat Noir");
    expect(manifest.icons.map((i) => i.sizes)).toEqual(["192x192", "512x512", "any", "512x512"]);
    expect(manifest.icons.every((i) => i.purpose !== "any maskable")).toBe(true);

    // Standalone file:// offline HTML check
    const offlineUrl = pathToFileURL(path.resolve("dist/offline/chat-noir.html")).href;
    await page.goto(offlineUrl);

    const cells = page.locator('svg [role="gridcell"]');
    await expect(cells).toHaveCount(121);

    const firstOpen = page.locator('svg [role="gridcell"][aria-label*=", open,"]').first();
    const initialLabel = await firstOpen.getAttribute("aria-label");
    expect(initialLabel).toBeTruthy();
    const coordPrefix = initialLabel!.split(", open,")[0];
    const targetCell = page.locator(`svg [role="gridcell"][aria-label^="${coordPrefix},"]`);

    await targetCell.click();
    await expect(targetCell).toHaveAttribute("aria-label", /blocked wall/);

    expect(errors).toEqual([]);
  });

  test("adapts automatically to system dark color scheme", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("Chat-Noir");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe("rgb(19, 25, 21)");

    const openHexFill = await page
      .locator('svg [role="gridcell"][aria-label*=", open,"] polygon')
      .first()
      .getAttribute("fill");
    expect(openHexFill).toBe("#3f6212");

    expect(errors).toEqual([]);
  });

  test("fits cleanly with zero horizontal overflow on Mobile (375px) and iPad (768px)", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    for (const vp of [
      { width: 375, height: 812, seed: 12345 },
      { width: 768, height: 1024, seed: 12346 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto(`Chat-Noir?r=11&d=n&s=${vp.seed}`);
      await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);

      // ReplayBar is hidden by default; enable it on first viewport to test zero-jump 0/0 -> 2/2 scrubbing
      if (vp.width === 375) {
        await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);
        await page.getByRole("button", { name: "Settings" }).click();
        await page.getByRole("switch", { name: /Replay Bar/ }).click();
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
      }

      // Disabled 0/0 ReplayBar is already visible before move 1 so placing the first wall causes zero vertical jump
      const scrubber = page.getByRole("slider", { name: "Replay step scrubber" });
      await expect(scrubber).toBeVisible();
      await expect(scrubber).toBeDisabled();
      await expect(page.getByText("0/0")).toBeVisible();
      const boardTopBefore = await page
        .locator('svg[role="grid"]')
        .evaluate((el) => el.getBoundingClientRect().top);

      // Play 2 moves so the ReplayBar timeline scrubber becomes active
      await page.locator('svg [role="gridcell"][aria-label*=", open,"]').first().click();
      const boardTopAfter = await page
        .locator('svg[role="grid"]')
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(Math.abs(boardTopAfter - boardTopBefore)).toBeLessThanOrEqual(0.5);

      await page.locator('svg [role="gridcell"][aria-label*=", open,"]').nth(5).click();
      await expect(scrubber).toBeEnabled();
      await expect(page.getByText("2/2")).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      if (vp.width === 375) {
        const cardMetrics = await page.locator('svg[role="grid"]').evaluate((svg) => {
          const card = svg.parentElement?.parentElement;
          const svgRect = svg.getBoundingClientRect();
          const cardRect = card!.getBoundingClientRect();
          return {
            left: cardRect.left,
            right: cardRect.right,
            borderRadius: getComputedStyle(card!).borderRadius,
            verticalPadding: cardRect.height - svgRect.height,
          };
        });
        expect(cardMetrics.left).toBeGreaterThan(0);
        expect(cardMetrics.right).toBeLessThan(375);
        expect(cardMetrics.borderRadius).not.toBe("0px");
        expect(cardMetrics.verticalPadding).toBeLessThan(48);
      }
    }

    expect(errors).toEqual([]);
  });

  test("shows touch placement tip only on long press, not on quick tap", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("Chat-Noir?r=11&d=n&s=12345");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);

    const openCells = page.locator('svg [role="gridcell"][aria-label*=", open,"]');
    const firstBox = await openCells.first().boundingBox();
    const secondBox = await openCells.nth(2).boundingBox();
    expect(firstBox && secondBox).toBeTruthy();

    // Quick touch tap: places wall immediately without flashing "release to place"
    await page.locator('svg[role="grid"]').evaluate(
      (svg, pt) => {
        svg.setPointerCapture = () => {};
        svg.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            pointerId: 1,
            pointerType: "touch",
            clientX: pt.x,
            clientY: pt.y,
          }),
        );
        svg.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            pointerId: 1,
            pointerType: "touch",
            clientX: pt.x,
            clientY: pt.y,
          }),
        );
      },
      { x: firstBox!.x + firstBox!.width / 2, y: firstBox!.y + firstBox!.height / 2 },
    );
    await expect(page.getByText(/release to place/)).toHaveCount(0);
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("1m ·");

    // Long press (>= 250ms): shows tip while holding and hides on release
    await page.locator('svg[role="grid"]').evaluate(
      (svg, pt) => {
        svg.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            pointerId: 2,
            pointerType: "touch",
            clientX: pt.x,
            clientY: pt.y,
          }),
        );
      },
      { x: secondBox!.x + secondBox!.width / 2, y: secondBox!.y + secondBox!.height / 2 },
    );
    await expect(page.getByText(/release to place/)).toBeVisible();

    await page.locator('svg[role="grid"]').evaluate(
      (svg, pt) => {
        svg.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            pointerId: 2,
            pointerType: "touch",
            clientX: pt.x,
            clientY: pt.y,
          }),
        );
      },
      { x: secondBox!.x + secondBox!.width / 2, y: secondBox!.y + secondBox!.height / 2 },
    );
    await expect(page.getByText(/release to place/)).toHaveCount(0);
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("2m ·");

    expect(errors).toEqual([]);
  });

  test("keeps Canvas clickable and resizes backing store on browser zoom out (DPR 2 -> 1)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);
    await page.goto("Chat-Noir?r=25&d=n&s=12345");

    const canvas = page.locator('canvas[aria-label*="interactive canvas board"]');
    await expect(canvas).toBeVisible();
    // Wait for initial camera framing to settle before snapshotting the zoom label.
    await page.waitForTimeout(250);

    const zoomLabel = page.locator("span.font-mono", { hasText: /^\d+%$/ });
    const initialZoom = await zoomLabel.textContent();

    const cdp = await context.newCDPSession(page);
    // Simulate browser zoom out (CSS viewport grows while deviceScaleFactor drops).
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1600,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const c = document.querySelector<HTMLCanvasElement>(
            'canvas[aria-label*="interactive canvas board"]',
          );
          if (!c) return -1;
          const r = c.getBoundingClientRect();
          return Math.abs(c.width - Math.round(r.width * window.devicePixelRatio));
        }),
      )
      .toBeLessThanOrEqual(2);

    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.click(box!.x + box!.width / 2 + 24, box!.y + box!.height / 2);

    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("Moves: 1");
    await expect(page).not.toHaveURL(/[?&]m=/);
    expect(await zoomLabel.textContent()).toBe(initialZoom);
    expect(errors).toEqual([]);
    await context.close();
  });

  test("shares seed link on turn 0 before any move", async ({ page, context }) => {
    const errors = trackRuntimeErrors(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("Chat-Noir");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(121);

    await page.getByRole("button", { name: "Share" }).click();
    await page.getByRole("button", { name: /Copy Step Link/ }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/[?&]s=\d+/);

    expect(errors).toEqual([]);
  });

  test("prefers navigator.share on GameOverBanner when supported", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.addInitScript(() => {
      const payloads: unknown[] = [];
      (window as unknown as { __sharedPayloads: unknown[] }).__sharedPayloads = payloads;
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: () => true,
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: unknown) => {
          payloads.push(data);
        },
      });
    });

    await page.goto("Chat-Noir?r=7&s=1");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(49);

    // ActionBar Share uses navigator.share directly (not the copy popover menu) and keeps label
    const actionShareBtn = page.getByRole("button", { name: "Share" }).first();
    await actionShareBtn.click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __sharedPayloads: unknown[] }).__sharedPayloads.length,
        ),
      )
      .toBe(1);
    await expect(actionShareBtn.locator("span:not(.invisible)").last()).toHaveText("Share");

    const bannerHeading = page.getByText(/Neko escaped! Free at last!|Poor Neko! Trapped/);
    for (let i = 0; i < 15; i++) {
      if (await bannerHeading.isVisible()) break;
      await page.locator('svg [role="gridcell"][aria-disabled="false"]').first().click();
    }
    await expect(bannerHeading).toBeVisible();

    const banner = bannerHeading.locator("../..");
    await banner.getByRole("button", { name: "Share" }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __sharedPayloads: unknown[] }).__sharedPayloads.length,
        ),
      )
      .toBe(2);

    const payloads = await page.evaluate(
      () =>
        (window as unknown as { __sharedPayloads: Array<{ text?: string; url?: string }> })
          .__sharedPayloads,
    );
    expect(payloads[0]?.text).toContain("Chat Noir");
    expect(payloads[0]?.text).toMatch(/https?:\/\//);
    expect(payloads[1]?.text).toContain("Chat Noir");
    expect(payloads[1]?.text).toMatch(/https?:\/\//);

    expect(errors).toEqual([]);
  });

  test("creates, saves, reloads, and shares a custom board with moved cat", async ({
    page,
    context,
  }) => {
    const errors = trackRuntimeErrors(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("Chat-Noir?r=9&d=n&s=123");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(81);

    // Edit Mode controls are hidden by default until enabled in Settings
    await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open saved custom boards" })).toHaveCount(0);
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await page.getByRole("switch", { name: /Edit Mode/ }).click();
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();

    // Switch to Edit mode
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByRole("button", { name: "Play Board" })).toBeVisible();

    // Verify clean 2-row Edit toolbar on Mobile (375px)
    await page.setViewportSize({ width: 375, height: 812 });
    const rowTop = (label: string) =>
      page
        .locator('[data-game-slot="action-bar"]')
        .getByRole("button", { name: label, exact: true })
        .evaluate((el) => el.getBoundingClientRect().top);
    const [editTop, saveTop, playBoardTop, wallsTop, moveCatTop, clearTop] = await Promise.all([
      rowTop("Edit"),
      rowTop("Save"),
      rowTop("Play Board"),
      rowTop("Walls"),
      rowTop("Move Cat"),
      rowTop("Clear"),
    ]);
    expect(
      Math.max(editTop, saveTop, playBoardTop) - Math.min(editTop, saveTop, playBoardTop),
    ).toBeLessThanOrEqual(4);
    expect(
      Math.max(wallsTop, moveCatTop, clearTop) - Math.min(wallsTop, moveCatTop, clearTop),
    ).toBeLessThanOrEqual(4);
    expect(wallsTop).toBeGreaterThan(playBoardTop + 20);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 720 });

    // Move cat to Row 3, Column 3
    await page.getByRole("button", { name: "Move Cat" }).click();
    await page.locator('svg [role="gridcell"][aria-label^="Row 3, Column 3,"]').click();
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 3, Column 3,"]'),
    ).toHaveAttribute("aria-label", /Black Cat/);

    // Switch to Walls tool and clear all, then place one custom wall at Row 2, Column 2
    await page.getByRole("button", { name: "Walls", exact: true }).click();
    await page.getByRole("button", { name: "Clear" }).click();
    await page.locator('svg [role="gridcell"][aria-label^="Row 2, Column 2,"]').click();
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 2, Column 2,"]'),
    ).toHaveAttribute("aria-label", /blocked wall/);

    // Save custom board to IndexedDB library
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByLabel("Custom board name").fill("Corner Test");
    await page.getByRole("button", { name: "Save Board" }).click();

    // Verify Share link omits f=1 and opens in Play mode with exact wall + cat
    await page.getByRole("button", { name: "Share" }).click();
    await page.getByRole("button", { name: /Copy Step Link/ }).click();
    const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(shareUrl).not.toMatch(/[?&]f=1/);
    expect(shareUrl).toMatch(/[?&]cat=/);

    await page.goto(shareUrl);
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 3, Column 3,"]'),
    ).toHaveAttribute("aria-label", /Black Cat/);
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 2, Column 2,"]'),
    ).toHaveAttribute("aria-label", /blocked wall/);

    // Verify saved board is listed in Boards dialog and can be played
    await page.getByRole("button", { name: "Open saved custom boards" }).click();
    const dialog = page.getByRole("dialog", { name: "Custom Boards" });
    await expect(dialog.getByText(/Corner Test/)).toBeVisible();
    await dialog.getByRole("button", { name: "Play Corner Test" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 3, Column 3,"]'),
    ).toHaveAttribute("aria-label", /Black Cat/);

    // Switching difficulty on a custom board keeps the custom cat and walls intact
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await page
      .getByRole("group", { name: "Difficulty" })
      .getByRole("button", { name: "Hard" })
      .click();
    await expect(page).toHaveURL(/[?&]d=h/);
    await expect(page).not.toHaveURL(/[?&]s=/);
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("Hard");
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 3, Column 3,"]'),
    ).toHaveAttribute("aria-label", /Black Cat/);
    await expect(
      page.locator('svg [role="gridcell"][aria-label^="Row 2, Column 2,"]'),
    ).toHaveAttribute("aria-label", /blocked wall/);

    expect(errors).toEqual([]);
  });

  test("gates Auto-Trap behind Game Over Banner setting, animates to win, and excludes from history", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("Chat-Noir?r=7&d=e&s=1");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(49);

    // Auto-Trap is never shown in ActionBar (even when Hint Button is enabled)
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    const sidebar = page.locator("aside");
    await sidebar.getByRole("switch", { name: /Hint Button/ }).click();
    await expect(page.getByRole("button", { name: "Auto-Trap" })).toHaveCount(0);

    // Hint Button switch hides when Action Bar is off; Auto-Trap hides when Game Over Banner is off
    await expect(sidebar.getByRole("switch", { name: /Auto-Trap/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await sidebar.getByRole("switch", { name: /Action Bar/ }).click();
    await expect(sidebar.getByRole("switch", { name: /Hint Button/ })).toHaveCount(0);
    await sidebar.getByRole("switch", { name: /Action Bar/ }).click();
    await expect(sidebar.getByRole("switch", { name: /Hint Button/ })).toBeVisible();

    await sidebar.getByRole("switch", { name: /Game Over Banner/ }).click();
    await expect(sidebar.getByRole("switch", { name: /Auto-Trap/ })).toHaveCount(0);
    await sidebar.getByRole("switch", { name: /Game Over Banner/ }).click();
    await expect(sidebar.getByRole("switch", { name: /Auto-Trap/ })).toBeVisible();

    // Close Settings and intentionally lose by clicking open hexes away from the cat
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();

    const banner = page.locator("[data-game-over-banner]");
    for (let i = 0; i < 12; i++) {
      if (await banner.isVisible()) break;
      const openCell = page.locator('svg [role="gridcell"][aria-label*=", open,"]').last();
      await openCell.click();
    }
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("button", { name: "Auto-Trap" })).toHaveCount(0);

    // History records the loss (1)
    const historyBtn = page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: /^History/ });
    await expect(historyBtn).toContainText("(1)");

    // Enable Auto-Trap in Settings → button appears on the Lose banner
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await sidebar.getByRole("switch", { name: /Auto-Trap/ }).click();

    const autoTrapBtn = banner.getByRole("button", { name: "Auto-Trap" });
    await expect(autoTrapBtn).toBeVisible();
    await autoTrapBtn.click();

    await expect(page.getByText("Trapped by Auto-Trap (not counted in stats).")).toBeVisible({
      timeout: 15000,
    });

    // History stays at 1 because Auto-Trap games are excluded from stats
    await expect(historyBtn).toContainText("(1)");

    expect(errors).toEqual([]);
  });
});
