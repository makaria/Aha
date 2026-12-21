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

test.describe("Mine Sweeper E2E smoke", () => {
  test("reveals safe opening, flags tiles, highlights CSP hint, and starts New Game", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    const cells = page.locator('[role="grid"] [role="gridcell"]');
    await expect(cells).toHaveCount(81);

    // First click in center -> guaranteed safe opening without mutating URL with ?f= or ?g=
    const center = page.locator('[role="grid"] [data-cell-idx="40"]');
    await center.click();
    await expect(center).toHaveAttribute("aria-label", /empty/);
    await expect(page).not.toHaveURL(/[?&][fg]=/);

    // Switch to Flag mode and flag a hidden tile
    await page.getByRole("button", { name: "Flag", exact: true }).click();
    const hiddenCell = page
      .locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]')
      .first();
    const hiddenIdx = await hiddenCell.getAttribute("data-cell-idx");
    await hiddenCell.click();
    await expect(page.locator(`[role="grid"] [data-cell-idx="${hiddenIdx}"]`)).toHaveAttribute(
      "aria-label",
      /flagged/,
    );

    // Unflag and switch back to Reveal
    await page.locator(`[role="grid"] [data-cell-idx="${hiddenIdx}"]`).click();
    await page.getByRole("button", { name: "Reveal", exact: true }).click();

    // Hint is hidden by default; enable in Settings then verify 1-click Hint highlights .ms-hint-ring
    await expect(page.getByRole("button", { name: "Hint", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Hint Button/ }).click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Hint", exact: true }).click();
    await expect(page.locator('[role="grid"] .ms-hint-ring')).toHaveCount(1);

    // Smiley button starts a new game with a fresh seed
    const urlBefore = page.url();
    await page.getByRole("button", { name: "Start new game" }).click();
    await expect(page).not.toHaveURL(urlBefore);

    // TopBar New Game button also starts a new game with a fresh seed
    const urlBeforeTopNew = page.url();
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await expect(page).not.toHaveURL(urlBeforeTopNew);

    expect(errors).toEqual([]);
  });

  test("switches presets (Beginner -> Intermediate -> Expert) and Inspector toggles", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");
    await expect(page.getByRole("heading", { level: 1, name: "Mine Sweeper" })).toBeVisible();

    await page.getByRole("button", { name: "Settings" }).click();
    await page
      .getByRole("group", { name: "Difficulty preset" })
      .getByRole("button", { name: /Intermediate/ })
      .click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(256);

    // Settings stays open so user can switch presets or adjust toggles without reopening
    await page
      .getByRole("group", { name: "Difficulty preset" })
      .getByRole("button", { name: /Expert/ })
      .click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(480);
    await page.keyboard.press("Escape");

    // Open center and enable Solver Logic + Mine Probabilities via Settings sheet
    await page.locator('[role="grid"] [data-cell-idx="255"]').click();
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Solver Logic/ }).click();
    await page.getByRole("switch", { name: /Mine Probabilities/ }).click();
    await expect(page.getByRole("switch", { name: /Mine Probabilities/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByText("Solver Logic · 3-Step Reasoning")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("selects Custom preset on the second row and applies custom board dimensions", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    await page.getByRole("button", { name: "Settings" }).click();
    const group = page.getByRole("group", { name: "Difficulty preset" });
    const customBtn = group.getByRole("button", { name: /Custom/ });
    await expect(customBtn).toBeVisible();
    await expect(page.getByLabel("Cols")).toHaveCount(0);

    await customBtn.click();
    await expect(customBtn).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("Cols").fill("10");
    await page.getByLabel("Rows").fill("8");
    await page.getByLabel("Mines").fill("5");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(80);
    await expect(customBtn).toHaveAttribute("aria-pressed", "true");

    // Selecting a preset closes the custom input again
    await group.getByRole("button", { name: /Beginner/ }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(81);
    await expect(page.getByLabel("Cols")).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("serves per-game PWA manifest and runs standalone offline HTML over file://", async ({
    page,
    request,
    baseURL,
  }) => {
    const errors = trackRuntimeErrors(page);

    const rawBase = process.env.BASE_PATH ?? "/";
    const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    const manifestRes = await request.get(`${baseURL}manifests/mine-sweeper.webmanifest`);
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as { id: string; name: string };
    expect(manifest.id).toBe(`${normalizedBase}Mine-Sweeper`);
    expect(manifest.name).toBe("Mine Sweeper");

    const offlineUrl = pathToFileURL(path.resolve("dist/offline/mine-sweeper.html")).href;
    await page.goto(offlineUrl);
    await expect(page.getByRole("heading", { level: 1, name: /Mine Sweeper/ })).toBeVisible();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(81);
    await page.locator('[role="grid"] [data-cell-idx="40"]').click();
    await expect(page.locator('[role="grid"] [data-cell-idx="40"]')).toHaveAttribute(
      "aria-label",
      /empty/,
    );

    expect(errors).toEqual([]);
  });

  test("adapts to dark mode and has zero overflow on Mobile (375px) and iPad (768px) including Expert", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.emulateMedia({ colorScheme: "dark" });

    for (const vp of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("Mine-Sweeper?p=expert&s=123456");
      await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(480);

      const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bodyBg).toBe("rgb(18, 21, 26)");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    expect(errors).toEqual([]);
  });

  test("fits Expert without scrollbar on iPad (768px) and resets board scroll on Mobile (375px)", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    // iPad portrait (768px): Expert (30x24px = 720px) should fit cleanly with zero horizontal scrollbar
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("Mine-Sweeper?p=expert&s=123456");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(480);

    const well = page.locator(".ms-well").last();
    const ipadExpert = await well.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(ipadExpert.scrollWidth).toBeLessThanOrEqual(ipadExpert.clientWidth);
    expect(ipadExpert.pageOverflow).toBeLessThanOrEqual(0);

    // Mobile (375px): Expert scrolls; switching to Beginner / Intermediate / New Game resets scrollLeft to 0
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileExpert = await well.evaluate((el) => {
      el.scrollLeft = 240;
      return {
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });
    expect(mobileExpert.scrollWidth).toBeGreaterThan(mobileExpert.clientWidth);
    expect(mobileExpert.scrollLeft).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Settings" }).click();
    await page
      .getByRole("group", { name: "Difficulty preset" })
      .getByRole("button", { name: /Beginner/ })
      .click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(81);
    await page.keyboard.press("Escape");

    const beginnerMetrics = await well.evaluate((el) => {
      const wellRect = el.getBoundingClientRect();
      const firstCell = el.querySelector('[data-cell-idx="0"]')?.getBoundingClientRect();
      const lastColCell = el.querySelector('[data-cell-idx="8"]')?.getBoundingClientRect();
      return {
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        wellLeft: wellRect.left,
        wellRight: wellRect.right,
        firstCellLeft: firstCell?.left ?? -1,
        lastColRight: lastColCell?.right ?? -1,
        focusableCount: el.querySelectorAll('[role="gridcell"][tabindex="0"]').length,
      };
    });

    expect(beginnerMetrics.scrollLeft).toBe(0);
    expect(beginnerMetrics.scrollWidth).toBeLessThanOrEqual(beginnerMetrics.clientWidth);
    expect(beginnerMetrics.firstCellLeft).toBeGreaterThanOrEqual(beginnerMetrics.wellLeft);
    expect(beginnerMetrics.lastColRight).toBeLessThanOrEqual(beginnerMetrics.wellRight);
    expect(beginnerMetrics.focusableCount).toBe(1);

    // Starting a New Game on a scrolled Expert board also resets scrollLeft to 0
    await page.getByRole("button", { name: "Settings" }).click();
    await page
      .getByRole("group", { name: "Difficulty preset" })
      .getByRole("button", { name: /Expert/ })
      .click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(480);
    await page.keyboard.press("Escape");

    await well.evaluate((el) => {
      el.scrollLeft = 240;
    });
    expect(await well.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Start new game" }).click();
    expect(await well.evaluate((el) => el.scrollLeft)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("shares mid-game replay link, restores state from ?g=, scrubs timeline, and has zero overflow", async ({
    page,
    context,
  }) => {
    const errors = trackRuntimeErrors(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    // Disabled 0/0 ReplayBar is visible before first click so first click causes zero vertical jump
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Replay Bar/ }).click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);

    const scrubber = page.getByRole("slider", { name: "Replay step scrubber" });
    await expect(scrubber).toBeVisible();
    await expect(scrubber).toBeDisabled();
    await expect(page.getByText("0/0")).toBeVisible();
    const cabinetTopBefore = await page
      .locator(".ms-cabinet")
      .evaluate((el) => el.getBoundingClientRect().top);

    // First click in center -> keeps live URL clean (no ?f= or ?g=), zero layout jump
    await page.locator('[role="grid"] [data-cell-idx="40"]').click();
    await expect(page).not.toHaveURL(/[?&][fg]=/);
    const cabinetTopAfter = await page
      .locator(".ms-cabinet")
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(cabinetTopAfter - cabinetTopBefore)).toBeLessThanOrEqual(0.5);
    await expect(scrubber).toBeEnabled();
    await expect(page.getByText("1/1")).toBeVisible();

    // Flag a hidden tile while still playing
    await page.getByRole("button", { name: "Flag", exact: true }).click();
    const hiddenCell = page
      .locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]')
      .first();
    const flaggedIdx = await hiddenCell.getAttribute("data-cell-idx");
    expect(flaggedIdx).not.toBeNull();
    await hiddenCell.click();

    // Replay bar appears with 2/2 and bottom Share lazily builds ?g=...
    await expect(page.getByText("2/2")).toBeVisible();
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();

    const copiedText = await page.evaluate(() => navigator.clipboard.readText());
    const copiedUrl = copiedText.split("\n").pop()?.trim() ?? "";
    expect(copiedUrl).toContain("g=");
    expect(copiedUrl).not.toContain("f=");

    // Navigate to the shared mid-game replay URL and verify exact playing state is restored
    await page.goto(copiedUrl);
    await expect(page.getByText("2/2")).toBeVisible();
    await expect(page.locator(`[role="grid"] [data-cell-idx="${flaggedIdx}"]`)).toHaveAttribute(
      "aria-label",
      /flagged/,
    );

    // Scrub backwards and forwards
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByText("1/2", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/[?&]t=1/);

    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("2/2", { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/[?&]t=/);

    // Zero horizontal overflow with ReplayBar visible on Mobile (375px) and iPad (768px)
    for (const vp of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    // Verify ?ng=0 loads Classic mode (no "No-Guess" pill and switch unchecked)
    await page.goto("Mine-Sweeper?p=beginner&s=123456&ng=0");
    await expect(page.getByText("No-Guess", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("switch", { name: /No-Guess Mode/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await page.keyboard.press("Escape");

    expect(errors).toEqual([]);
  });

  test("keeps elapsed timer monotonic across flag, reveal, and resets on New Game", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Hint Button/ }).click();
    await page.keyboard.press("Escape");

    const timerLcd = page.locator('[title="Elapsed seconds"]');
    await expect(timerLcd).toHaveText("000");

    // First click starts the timer
    await page.locator('[role="grid"] [data-cell-idx="40"]').click();
    await expect
      .poll(async () => Number(await timerLcd.textContent()), { timeout: 5000 })
      .toBeGreaterThanOrEqual(1);
    const secBeforeFlag = Number(await timerLcd.textContent());

    // Flag a hidden tile -> timer must NOT reset to 000
    await page.getByRole("button", { name: "Flag", exact: true }).click();
    const hiddenCell = page
      .locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]')
      .first();
    await hiddenCell.click();
    await page.waitForTimeout(350);
    const secAfterFlag = Number(await timerLcd.textContent());
    expect(secAfterFlag).toBeGreaterThanOrEqual(secBeforeFlag);

    // Reveal another tile -> timer must NOT reset to 000
    await page.getByRole("button", { name: "Reveal", exact: true }).click();
    await page.getByRole("button", { name: "Hint", exact: true }).click();
    const hinted = page.locator('[role="grid"] .ms-hint-ring').first();
    await hinted.click();
    await page.waitForTimeout(350);
    const secAfterReveal = Number(await timerLcd.textContent());
    expect(secAfterReveal).toBeGreaterThanOrEqual(secAfterFlag);

    // New Game resets timer to 000
    await page.getByRole("button", { name: "Start new game" }).click();
    await expect(timerLcd).toHaveText("000");

    expect(errors).toEqual([]);
  });

  test("highlights replay actions (reveal, flag, unflag), animates flags, and auto-plays from step 0", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Mine-Sweeper?p=beginner&s=123456");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Replay Bar/ }).click();
    await page.keyboard.press("Escape");

    // Step 1: Reveal center (idx 40 = R5, C5) — live play must NOT show replay action highlight
    await page.locator('[role="grid"] [data-cell-idx="40"]').click();
    await expect(page.locator('[role="grid"] [data-replay-action]')).toHaveCount(0);

    // Step 2: Flag a hidden cell
    await page.getByRole("button", { name: "Flag", exact: true }).click();
    const hiddenCell = page
      .locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]')
      .first();
    const targetIdx = await hiddenCell.getAttribute("data-cell-idx");
    expect(targetIdx).not.toBeNull();
    await hiddenCell.click();

    // Step 3: Unflag the same cell
    await page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"]`).click();
    await expect(page.getByText("3/3")).toBeVisible();
    await expect(page.locator('[role="grid"] [data-replay-action]')).toHaveCount(0);

    // Scrub back to step 1 -> highlights reveal on cell 40 and shows label
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByText("2/3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByText("1/3", { exact: true })).toBeVisible();
    await expect(page.locator('[role="grid"] [data-cell-idx="40"]')).toHaveAttribute(
      "data-replay-action",
      "reveal",
    );
    await expect(page.getByText(/Revealed R5, C5/)).toBeVisible();

    // Step forward to flag -> highlights flag + applies .ms-flag-enter
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("2/3", { exact: true })).toBeVisible();
    await expect(page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"]`)).toHaveAttribute(
      "data-replay-action",
      "flag",
    );
    await expect(
      page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"] .ms-flag-enter`),
    ).toHaveCount(1);
    await expect(page.getByText(/Flagged R\d+, C\d+/)).toBeVisible();

    // Step forward to unflag (final step 3/3) -> highlights unflag even at N/N
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("3/3", { exact: true })).toBeVisible();
    await expect(page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"]`)).toHaveAttribute(
      "data-replay-action",
      "unflag",
    );
    await expect(page.getByText(/Unflagged R\d+, C\d+/)).toBeVisible();

    // Jump to step 0 and press Play -> must advance past step 1 all the way to 3/3
    await page.getByRole("button", { name: "First step" }).click();
    await expect(page.getByText("0/3", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Play replay" }).click();
    await expect(page.getByText("3/3", { exact: true })).toBeVisible({ timeout: 5000 });
    await expect(page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"]`)).toHaveAttribute(
      "data-replay-action",
      "unflag",
    );

    // Making a live move clears the replay action highlight
    await page.locator(`[role="grid"] [data-cell-idx="${targetIdx}"]`).click();
    await expect(page.getByText("4/4", { exact: true })).toBeVisible();
    await expect(page.locator('[role="grid"] [data-replay-action]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("matches uniform GamePageFrame bar widths on iPad (768px) and Desktop (1280px)", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);

    // iPad portrait (768px): all bars span full frame width (matching top-bar) with zero overflow
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("Mine-Sweeper?p=expert&s=123456");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(480);

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("switch", { name: /Replay Bar/ }).click();
    await page.keyboard.press("Escape");

    const ipadWidths = await Promise.all([
      page.locator('[data-game-slot="top-bar"]').evaluate((el) => el.getBoundingClientRect().width),
      page
        .locator('[data-game-slot="action-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
      page
        .locator('[data-game-slot="replay-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
      page
        .locator('[data-game-slot="bottom-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
    ]);
    for (const w of ipadWidths) {
      expect(Math.abs(w - ipadWidths[0])).toBeLessThanOrEqual(1);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    // Desktop (1280px): action/replay/bottom bars share uniform max-w-3xl (<= 768px) width,
    // narrower than the Expert cabinet, with zero overflow
    await page.setViewportSize({ width: 1280, height: 720 });
    const [aw, rw, bw, cabinetW] = await Promise.all([
      page
        .locator('[data-game-slot="action-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
      page
        .locator('[data-game-slot="replay-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
      page
        .locator('[data-game-slot="bottom-bar"]')
        .evaluate((el) => el.getBoundingClientRect().width),
      page.locator(".ms-cabinet").evaluate((el) => el.getBoundingClientRect().width),
    ]);
    expect(aw).toBeLessThanOrEqual(768);
    expect(aw).toBeLessThan(cabinetW);
    expect(Math.abs(rw - aw)).toBeLessThanOrEqual(1);
    expect(Math.abs(bw - aw)).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "Settings" }).click();
    const settingsDialog = page.getByRole("dialog", { name: "Settings" });
    await expect(settingsDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(settingsDialog).toBeHidden();

    expect(errors).toEqual([]);
  });

  test("shows non-centered GameOverBanner with native Share and Dismiss on mobile", async ({
    page,
  }) => {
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

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("Mine-Sweeper?p=custom&r=5&c=5&m=8&s=1&ng=0");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(25);

    await page.locator('[role="grid"] [data-cell-idx="12"]').click();

    const banner = page.locator("[data-game-over-banner]");
    for (let i = 0; i < 16; i++) {
      if (await banner.isVisible()) break;
      await page.locator('[role="grid"] [role="gridcell"][aria-label$=", hidden"]').first().click();
    }
    await expect(banner).toBeVisible();

    const bannerClass = (await banner.getAttribute("class")) ?? "";
    expect(bannerClass).toMatch(/\b(top-3|bottom-3)\b/);
    expect(bannerClass).not.toContain("top-1/2");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await banner.getByRole("button", { name: "Share" }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __sharedPayloads: unknown[] }).__sharedPayloads.length,
        ),
      )
      .toBe(1);

    const payloads = await page.evaluate(
      () =>
        (
          window as unknown as {
            __sharedPayloads: Array<{ title?: string; text?: string; url?: string }>;
          }
        ).__sharedPayloads,
    );
    expect(payloads[0]?.title).toBeTruthy();
    expect(payloads[0]?.text).toBeTruthy();
    expect(payloads[0]?.url).toMatch(/^http/);

    await banner.getByRole("button", { name: "Dismiss banner" }).click();
    await expect(banner).toBeHidden();

    expect(errors).toEqual([]);
  });
});
