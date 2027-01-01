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

const GAMES = ["Chat-Noir", "Mine-Sweeper", "Lava-Fountain"] as const;

test.describe("Cross-game unified skeleton consistency", () => {
  for (const vp of [
    { name: "Mobile (375x812)", width: 375, height: 812 },
    { name: "iPad (768x1024)", width: 768, height: 1024 },
  ]) {
    test(`aligns TopBar, ActionBar, ReplayBar, and BottomBar widths at ${vp.name}`, async ({
      page,
    }) => {
      const errors = trackRuntimeErrors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const topBarWidths: number[] = [];
      for (const route of GAMES) {
        await page.goto(route);
        const topBar = page.locator('[data-game-slot="top-bar"]');
        const actionBar = page.locator('[data-game-slot="action-bar"]');
        const replayBar = page.locator('[data-game-slot="replay-bar"]');
        const bottomBar = page.locator('[data-game-slot="bottom-bar"]');

        await expect(topBar).toBeVisible();
        await expect(actionBar).toBeVisible();
        await expect(bottomBar).toBeVisible();

        if ((await replayBar.count()) === 0) {
          await bottomBar.getByRole("button", { name: "Settings" }).click();
          await page.getByRole("switch", { name: /Replay Bar/ }).click();
          await page.keyboard.press("Escape");
          await page.waitForTimeout(150);
        }
        await expect(replayBar).toBeVisible();

        const [tw, aw, rw, bw] = await Promise.all([
          topBar.evaluate((el) => el.getBoundingClientRect().width),
          actionBar.evaluate((el) => el.getBoundingClientRect().width),
          replayBar.evaluate((el) => el.getBoundingClientRect().width),
          bottomBar.evaluate((el) => el.getBoundingClientRect().width),
        ]);

        expect(Math.abs(aw - tw)).toBeLessThanOrEqual(1);
        expect(Math.abs(rw - tw)).toBeLessThanOrEqual(1);
        expect(Math.abs(bw - tw)).toBeLessThanOrEqual(1);
        topBarWidths.push(tw);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }

      // All 3 games share the exact same container width at this viewport
      expect(Math.abs(topBarWidths[0] - topBarWidths[1])).toBeLessThanOrEqual(1);
      expect(Math.abs(topBarWidths[1] - topBarWidths[2])).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }

  test("starts DesktopSidebar closed, caps bars at max-w-3xl, and hugs Chat Noir hex board on Desktop (1280px)", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    const actionWidths: number[] = [];
    for (const route of GAMES) {
      await page.goto(route);
      await expect(page.locator("aside")).toBeHidden();
      await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);

      const aw = await page
        .locator('[data-game-slot="action-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width);

      expect(aw).toBeLessThanOrEqual(768);
      actionWidths.push(aw);

      if (route === "Mine-Sweeper") {
        const bw = await page
          .locator('[data-game-slot="bottom-bar"]')
          .evaluate((el) => el.getBoundingClientRect().width);
        expect(Math.abs(bw - aw)).toBeLessThanOrEqual(1);
      }

      if (route === "Chat-Noir") {
        const [svgW, cardW] = await Promise.all([
          page.locator('svg[role="grid"]').evaluate((el) => el.getBoundingClientRect().width),
          page
            .locator('svg[role="grid"]')
            .locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]")
            .evaluate((el) => el.getBoundingClientRect().width),
        ]);
        expect(cardW - svgW).toBeLessThanOrEqual(40);
      }
    }

    expect(Math.abs(actionWidths[0] - actionWidths[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(actionWidths[1] - actionWidths[2])).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  for (const vp of [
    { name: "Mobile (375x812)", width: 375, height: 812 },
    { name: "Small Tablet (640x800)", width: 640, height: 800 },
    { name: "iPad (768x1024)", width: 768, height: 1024 },
  ]) {
    test(`keeps GameTopBar single-line with zero overflow at ${vp.name}`, async ({ page }) => {
      const errors = trackRuntimeErrors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of GAMES) {
        await page.goto(route);
        const topBar = page.locator('[data-game-slot="top-bar"]');
        await expect(topBar).toBeVisible();

        const metrics = await topBar.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const buttons = Array.from(el.querySelectorAll("button")).filter(
            (b) => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0,
          );
          const tops = buttons.map((b) => b.getBoundingClientRect().top);
          return {
            height: rect.height,
            maxTopSpread: tops.length > 0 ? Math.max(...tops) - Math.min(...tops) : 0,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        });

        expect(metrics.height).toBeLessThanOrEqual(48);
        expect(metrics.maxTopSpread).toBeLessThanOrEqual(4);
        expect(metrics.overflow).toBeLessThanOrEqual(0);

        if (vp.width === 375) {
          await expect(topBar.getByRole("button", { name: "Daily" })).toHaveCount(0);
          await expect(
            topBar.getByRole("button", { name: "New Game", exact: true }).locator("span"),
          ).toBeHidden();
        }
        if (route === "Mine-Sweeper") {
          await expect(topBar.getByText("Beginner")).toHaveCount(0);
        }
      }

      expect(errors).toEqual([]);
    });
  }

  test("shows seedLabel in Settings instead of GameTopBar", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.goto("Mine-Sweeper?p=beginner&s=123456");
    const topBar = page.locator('[data-game-slot="top-bar"]');
    await expect(topBar.getByText("#123456")).toHaveCount(0);

    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog.getByText("Current Board")).toBeVisible();
    await expect(dialog.getByText("#123456")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("persists per-game Interface visibility settings independently and suppresses GameOverBanner", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Lava-Fountain?m=campaign&lvl=spark-3x3");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

    // Defaults: Action Bar, Game Over Banner, and Keyboard Shortcuts (desktop) start on;
    // Daily, Hint Button, and Replay Bar start hidden.
    const topBar = page.locator('[data-game-slot="top-bar"]');
    await expect(topBar.getByRole("button", { name: "Daily" })).toHaveCount(0);
    await expect(page.locator('[data-game-slot="action-bar"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /^Hint/ })).toHaveCount(0);
    await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);

    await topBar.getByRole("button", { name: "Settings" }).click();
    const sidebar = page.locator("aside");
    await expect(sidebar).toBeVisible();

    await expect(sidebar.getByRole("switch", { name: /Daily Button/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(sidebar.getByRole("switch", { name: /Action Bar/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(sidebar.getByRole("switch", { name: /Hint Button/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(sidebar.getByRole("switch", { name: /Replay Bar/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(sidebar.getByRole("switch", { name: /Game Over Banner/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(sidebar.getByRole("switch", { name: /Keyboard Shortcuts/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // Toggle all 5: Daily ON, Hint ON, Replay ON, Game Over Banner OFF, Action Bar OFF
    for (const label of [
      "Daily Button",
      "Hint Button",
      "Replay Bar",
      "Game Over Banner",
      "Action Bar",
    ]) {
      await sidebar.getByRole("switch", { name: new RegExp(label) }).click();
    }

    // Hint Button setting is hidden while Action Bar is off
    await expect(sidebar.getByRole("switch", { name: /Hint Button/ })).toHaveCount(0);
    await expect(topBar.getByRole("button", { name: "Daily" })).toBeVisible();
    await expect(page.locator('[data-game-slot="action-bar"]')).toHaveCount(0);
    await expect(page.locator('[data-game-slot="replay-bar"]')).toBeVisible();

    // Reload and verify persistence + Game Over Banner suppression on win
    await page.reload();
    await expect(topBar.getByRole("button", { name: "Daily" })).toBeVisible();
    await expect(page.locator('[data-game-slot="action-bar"]')).toHaveCount(0);
    await expect(page.locator('[data-game-slot="replay-bar"]')).toBeVisible();

    await page.getByTestId("totem-1-1").click();
    await expect(page.locator("[data-game-over-banner]")).toHaveCount(0);

    // Turning Action Bar back on restores Hint Button switch and button (once puzzle is not won)
    await topBar.getByRole("button", { name: "Settings" }).click();
    await sidebar.getByRole("switch", { name: /Action Bar/ }).click();
    await expect(sidebar.getByRole("switch", { name: /Hint Button/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.locator('[data-game-slot="action-bar"]')).toBeVisible();
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("button", { name: /^Hint/ })).toBeVisible();

    // Settings are per-game: Mine Sweeper still has defaults (Daily hidden; Action Bar visible; Hint & Replay hidden)
    await page.goto("Mine-Sweeper");
    await expect(topBar.getByRole("button", { name: "Daily" })).toHaveCount(0);
    await expect(page.locator('[data-game-slot="action-bar"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Hint", exact: true })).toHaveCount(0);
    await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("defaults Keyboard Shortcuts off on mobile and persists user opt-in", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("Chat-Noir?r=7&d=e&s=1");
    await expect(page.locator('svg [role="gridcell"]')).toHaveCount(49);

    await page
      .locator('[data-game-slot="bottom-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    const shortcutsSwitch = dialog.getByRole("switch", { name: /Keyboard Shortcuts/ });
    await expect(shortcutsSwitch).toHaveAttribute("aria-checked", "false");

    await shortcutsSwitch.click();
    await expect(shortcutsSwitch).toHaveAttribute("aria-checked", "true");

    await page.reload();
    await page
      .locator('[data-game-slot="bottom-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Settings" }).getByRole("switch", {
        name: /Keyboard Shortcuts/,
      }),
    ).toHaveAttribute("aria-checked", "true");

    expect(errors).toEqual([]);
  });

  test("keeps live play URLs move-free and restores active sessions locally across reload for all 3 games", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. Chat Noir
    await page.goto("Chat-Noir");
    await page.locator('svg [role="gridcell"][aria-label*=", open,"]').first().click();
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("Moves: 1");
    await expect(page).not.toHaveURL(/[?&]m=/);
    await page.waitForTimeout(200);
    await page.reload();
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("Moves: 1");
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await expect(page.locator('[data-game-slot="top-bar"]')).toContainText("Moves: 0");

    // 2. Mine Sweeper
    await page.goto("Mine-Sweeper");
    await page.locator('[role="grid"] [data-cell-idx="40"]').click();
    await expect(page.locator('[role="grid"] [data-cell-idx="40"]')).toHaveAttribute(
      "aria-label",
      /empty/,
    );
    await expect(page).not.toHaveURL(/[?&][fg]=/);
    await page.waitForTimeout(200);
    await page.reload();
    await expect(page.locator('[role="grid"] [data-cell-idx="40"]')).toHaveAttribute(
      "aria-label",
      /empty/,
    );
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await expect(page.locator('[role="grid"] [data-cell-idx="40"]')).toHaveAttribute(
      "aria-label",
      /hidden/,
    );

    // 3. Lava Fountain
    await page.goto("Lava-Fountain");
    const totem = page.getByTestId("totem-2-2");
    const initialState = await totem.getAttribute("data-state");
    await totem.click();
    await expect(totem).toHaveAttribute("data-state", initialState === "fire" ? "water" : "fire");
    await expect(page).not.toHaveURL(/[?&]mv=/);
    await page.waitForTimeout(200);
    await page.reload();
    await expect(totem).toHaveAttribute("data-state", initialState === "fire" ? "water" : "fire");
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await expect(page.locator(".lf-water-counter")).toContainText("00");

    expect(errors).toEqual([]);
  });

  test("locks DesktopSidebar Settings and History height to board height with internal scroll", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    for (const route of ["Chat-Noir", "Lava-Fountain"] as const) {
      await page.goto(route);
      const topBar = page.locator('[data-game-slot="top-bar"]');
      const boardStage = page.locator('[data-game-slot="board-stage"]');
      await expect(boardStage).toBeVisible();

      const before = await page.evaluate(() => ({
        pageHeight: document.documentElement.scrollHeight,
        boardHeight: document
          .querySelector('[data-game-slot="board-stage"]')!
          .getBoundingClientRect().height,
      }));

      // Open Settings: sidebar matches board height, scrolls internally, and does not change page height
      await topBar.getByRole("button", { name: "Settings" }).click();
      const sidebar = page.locator("aside");
      await expect(sidebar).toBeVisible();

      const settingsMetrics = await page.evaluate(() => {
        const aside = document.querySelector("aside")!;
        const scroller = aside.querySelector("[data-sidebar-scroll]")!;
        return {
          asideHeight: aside.getBoundingClientRect().height,
          pageHeight: document.documentElement.scrollHeight,
          overflowY: getComputedStyle(scroller).overflowY,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
        };
      });

      expect(Math.abs(settingsMetrics.asideHeight - before.boardHeight)).toBeLessThanOrEqual(1);
      expect(Math.abs(settingsMetrics.pageHeight - before.pageHeight)).toBeLessThanOrEqual(1);
      expect(settingsMetrics.overflowY).toBe("auto");
      expect(settingsMetrics.scrollHeight).toBeGreaterThan(settingsMetrics.clientHeight);

      // Scroll Settings down, then switch to History: scrollTop must reset to 0
      await sidebar.locator("[data-sidebar-scroll]").evaluate((el) => {
        el.scrollTop = 200;
      });
      await topBar.getByRole("button", { name: /^History/ }).click();
      const historyMetrics = await page.evaluate(() => ({
        asideHeight: document.querySelector("aside")!.getBoundingClientRect().height,
        pageHeight: document.documentElement.scrollHeight,
        scrollTop: document.querySelector("aside [data-sidebar-scroll]")!.scrollTop,
      }));

      expect(Math.abs(historyMetrics.asideHeight - before.boardHeight)).toBeLessThanOrEqual(1);
      expect(Math.abs(historyMetrics.pageHeight - before.pageHeight)).toBeLessThanOrEqual(1);
      expect(historyMetrics.scrollTop).toBe(0);

      // Switching back to Settings also starts at scrollTop === 0
      await topBar.getByRole("button", { name: "Settings" }).click();
      expect(await sidebar.locator("[data-sidebar-scroll]").evaluate((el) => el.scrollTop)).toBe(0);
    }

    expect(errors).toEqual([]);
  });

  test("pins SheetDialog title and Close button at top while scrolling body internally", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("Mine-Sweeper");

    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog).toBeVisible();

    const title = dialog.getByRole("heading", { name: "Settings" });
    const closeBtn = dialog.getByRole("button", { name: "Close" });
    const before = await page.evaluate(() => {
      const dlg = document.querySelector("dialog:modal")!;
      const scroller = dlg.querySelector("[data-sheet-scroll]")!;
      return {
        overflowY: getComputedStyle(scroller).overflowY,
        scrollHeight: scroller.scrollHeight,
        clientHeight: scroller.clientHeight,
      };
    });

    expect(before.overflowY).toBe("auto");
    expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);

    const titleTopBefore = await title.evaluate((el) => el.getBoundingClientRect().top);
    const closeTopBefore = await closeBtn.evaluate((el) => el.getBoundingClientRect().top);

    await dialog.locator("[data-sheet-scroll]").evaluate((el) => {
      el.scrollTop = 200;
    });

    const titleTopAfter = await title.evaluate((el) => el.getBoundingClientRect().top);
    const closeTopAfter = await closeBtn.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(titleTopAfter - titleTopBefore)).toBeLessThanOrEqual(1);
    expect(Math.abs(closeTopAfter - closeTopBefore)).toBeLessThanOrEqual(1);

    expect(errors).toEqual([]);
  });
});
