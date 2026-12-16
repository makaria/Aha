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
        await expect(replayBar).toBeVisible();
        await expect(bottomBar).toBeVisible();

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

      const [aw, rw] = await Promise.all([
        page
          .locator('[data-game-slot="action-bar"]')
          .evaluate((el) => el.getBoundingClientRect().width),
        page
          .locator('[data-game-slot="replay-bar"]')
          .evaluate((el) => el.getBoundingClientRect().width),
      ]);

      expect(aw).toBeLessThanOrEqual(768);
      expect(Math.abs(rw - aw)).toBeLessThanOrEqual(1);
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
});
