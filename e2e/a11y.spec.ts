import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const gameLive = (page: import("@playwright/test").Page) =>
  page.locator('[data-live-announcement="game"]');
const appLive = (page: import("@playwright/test").Page) =>
  page.locator('[data-live-announcement="app"]');

test.describe("Accessibility: keyboard and screen-reader play", () => {
  test("skip link, route focus management, app announcer, and persistent page heading", async ({
    page,
  }) => {
    await page.goto("/");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();

    // Navigating to a game moves focus to <main> and announces the destination
    await page
      .locator("main")
      .getByRole("link", { name: /Mine Sweeper/ })
      .click();
    await expect(page).toHaveURL(/Mine-Sweeper/);
    await expect(page.locator("#main-content")).toBeFocused();
    await expect(appLive(page)).toHaveText("Mine Sweeper loaded.");

    // Mobile viewport still exposes exactly one accessible h1 (visually hidden)
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole("heading", { level: 1, name: "Mine Sweeper" })).toHaveCount(1);
  });

  test("Mine Sweeper: keyboard-only play, announcements, describe/jump, and shortcut opt-out", async ({
    page,
  }) => {
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    // Observation parity: default labels contain raw board state only
    const hidden = page.locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]');
    await expect(hidden.first()).toHaveCount(1);
    const rawLabel = (await hidden.first().getAttribute("aria-label")) ?? "";
    expect(rawLabel).toMatch(/^Row \d+, Column \d+, hidden$/);
    expect(rawLabel).not.toMatch(/hint|safe|deduced|percent/i);

    // Keyboard reveal on the initial roving focus cell (center)
    await page.locator('[role="grid"] [data-cell-idx="40"]').focus();
    await page.keyboard.press("Enter");
    await expect(gameLive(page)).toContainText(/shows \d+ adjacent|shows empty|Revealed \d+ cells/);

    // Grid navigation: arrows, Home/End, PageDown
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-cell-idx")))
      .toBe("41");
    await page.keyboard.press("Home");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-cell-idx")))
      .toBe("36");
    await page.keyboard.press("End");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-cell-idx")))
      .toBe("44");
    await page.keyboard.press("PageDown");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-cell-idx")))
      .toBe("80");

    // Flag the focused hidden cell with F and hear the consequence + remaining count
    await hidden.first().focus();
    const flagTarget = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el?.getAttribute("aria-label") ?? "";
    });
    await page.keyboard.press("f");
    await expect(gameLive(page)).toContainText(
      /Flagged Row \d+ Column \d+\. \d+ mines remaining\./,
    );
    expect(flagTarget).toMatch(/^Row \d+, Column \d+, hidden$/);

    // Describe whole board (D) and jump to hint (J)
    await page.keyboard.press("d");
    await expect(gameLive(page)).toContainText("Mine Sweeper 9 by 9 board");
    await expect(gameLive(page)).toContainText("Row 1 is the top row");
    await page.keyboard.press("j");
    await expect(gameLive(page)).toContainText(/Hint at Row \d+ Column \d+/);

    // SheetDialog focuses its heading on open and restores focus on Escape
    const settingsBtn = page.getByRole("button", { name: "Settings" });
    await settingsBtn.click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
    await expect(dialog.locator("[data-sheet-scroll]")).toHaveAttribute("tabindex", "0");

    // Shortcut opt-out: turning off Keyboard Shortcuts disables single-key shortcuts
    await dialog.getByRole("switch", { name: "Keyboard Shortcuts" }).click();
    await expect(dialog.getByRole("switch", { name: "Keyboard Shortcuts" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await page.keyboard.press("Escape");
    await expect(settingsBtn).toBeFocused();
    const urlBefore = page.url();
    await page.keyboard.press("r");
    await page.waitForTimeout(100);
    expect(page.url()).toBe(urlBefore);
  });

  test("Lava Fountain: keyboard toggle, live diff announcement, describe, and raw-state labels", async ({
    page,
  }) => {
    await page.goto("Lava-Fountain?m=campaign&lvl=spark-3x3");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

    const cell00 = page.getByTestId("totem-0-0");
    const label = (await cell00.getAttribute("aria-label")) ?? "";
    expect(label).toMatch(/^Row 1 Column 1: (Fire|Water) Totem/);
    expect(label).not.toMatch(/recommended|pressed odd|replay step|footprint/i);

    await cell00.focus();
    await page.keyboard.press("d");
    await expect(gameLive(page)).toContainText("Lava Fountain 3 by 3 board");
    await expect(gameLive(page)).toContainText(/\d+ fire totems, \d+ water totems/);

    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-testid")))
      .toBe("totem-0-1");

    await page.keyboard.press("Enter");
    await expect(gameLive(page)).toContainText(/Pressed Row 1 Column 2\./);
    await expect(gameLive(page)).toContainText(/Toggled \d+ totem/);

    // Reset the trial, then win it: the win is announced and updates the live region
    await page.keyboard.press("r");
    await expect(gameLive(page)).toContainText(/Restarted puzzle/);
    await page.getByTestId("totem-1-1").click();
    await expect(gameLive(page)).toContainText(/All totems calmed in \d+ moves!/);
  });

  test("Chat Noir: keyboard wall placement, hop announcement, describe, and jump to cat/hint", async ({
    page,
  }) => {
    await page.goto("Chat-Noir?s=12345&d=normal&r=9&c=9");
    const cells = page.locator('svg [role="gridcell"]');
    await expect(cells).toHaveCount(81);

    const firstOpen = page.locator('svg [role="gridcell"][aria-label*=", open,"]').first();
    const initialLabel = (await firstOpen.getAttribute("aria-label")) ?? "";
    expect(initialLabel).toMatch(/^Row \d+, Column \d+, open, \d+ steps from edge$/);
    expect(initialLabel).not.toMatch(/hint|what-if|last wall|shortest path/i);

    await firstOpen.focus();
    await page.keyboard.press("Enter");
    await expect(gameLive(page)).toContainText(/Placed wall at row \d+ column \d+\./);
    await expect(gameLive(page)).toContainText(/Neko (hopped|is trapped|escaped)/);

    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-cell-idx")))
      .not.toBeNull();

    await page.keyboard.press("d");
    await expect(gameLive(page)).toContainText("Chat Noir 9 by 9 hexagonal board");
    await expect(gameLive(page)).toContainText(/Neko the cat is at Row \d+ Column \d+/);

    await page.keyboard.press("j");
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? ""))
      .toContain("Black Cat");

    await page.keyboard.press("k");
    await expect(gameLive(page)).toContainText(/Hint: try blocking row \d+ column \d+/);
    const hintText = (await gameLive(page).textContent()) ?? "";
    const hinted = /blocking row (\d+) column (\d+)/i.exec(hintText);
    expect(hinted).not.toBeNull();
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? ""))
      .toContain(`Row ${hinted![1]}, Column ${hinted![2]},`);
  });
});

test.describe("Accessibility: axe-core smoke", () => {
  for (const route of ["/", "Mine-Sweeper", "Lava-Fountain", "Chat-Noir"]) {
    test(`no serious/critical axe violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("#main-content")).toBeVisible();
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        serious.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target) })),
      ).toEqual([]);
    });
  }
});
