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

test.describe("Lava Fountain E2E smoke", () => {
  test("plays board, supports Retry/New Game, and Hints (without Undo/Redo)", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Lava-Fountain");

    const cells = page.locator('[role="grid"] [role="gridcell"]');
    await expect(cells).toHaveCount(9);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Redo", exact: true })).toHaveCount(0);

    const cornerCell = page.getByTestId("totem-0-0");
    const initialState = await cornerCell.getAttribute("data-state");
    await cornerCell.click();
    await expect(page).not.toHaveURL(/[?&]mv=/);
    await expect(cornerCell).toHaveAttribute(
      "data-state",
      initialState === "fire" ? "water" : "fire",
    );

    // Clicking the same cell twice cancels out its effect
    await cornerCell.click();
    await expect(cornerCell).toHaveAttribute("data-state", initialState!);

    await page.getByRole("button", { name: "Retry" }).click();
    await expect(cornerCell).toHaveAttribute("data-state", initialState!);

    // Optimal GF(2) Hint (hidden by default; enable in Settings)
    await expect(page.getByRole("button", { name: /^Hint/ })).toHaveCount(0);
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await page
      .locator("aside")
      .getByRole("switch", { name: /Hint Button/ })
      .click();

    await page.getByRole("button", { name: /^Hint/ }).click();
    await expect(page.getByRole("button", { name: /^Hint \d+\/\d+/ })).toBeVisible();

    await page.getByRole("button", { name: "New Game" }).click();
    await expect(cells).toHaveCount(25);

    expect(errors).toEqual([]);
  });

  test("switches presets, Canvas mode, Totem Mind, Campaign, and Forge mode", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Lava-Fountain");

    // On desktop (>= 1024px), DesktopSidebar starts closed; open Settings via TopBar toggle
    const sidebar = page.locator("aside").filter({ hasText: "Board Size" });
    await expect(sidebar).toBeHidden();
    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await expect(sidebar).toBeVisible();

    // Enable Totem Mind
    const totemMind = sidebar.getByRole("switch", { name: /Totem Mind/ });
    await totemMind.click();
    await expect(totemMind).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("complementary", { name: "Totem Mind Analyzer" })).toBeVisible();

    // Switch to Custom 14x14
    await sidebar.getByRole("button", { name: "Custom" }).click();
    await sidebar.getByLabel("Rows").fill("14");
    await sidebar.getByLabel("Cols").fill("14");
    await sidebar.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(196);

    // Custom 12x10 can be typed and applied cleanly
    await sidebar.getByLabel("Rows").fill("12");
    await sidebar.getByLabel("Cols").fill("10");
    await sidebar.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(120);

    // Switch back to 3x3 and start Campaign Trial via Boards dialog
    await sidebar.getByRole("button", { name: "3×3", exact: true }).click();
    await page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }).click();
    const boardsDialog = page.getByRole("dialog", { name: "Trials & Forged Boards" });
    await expect(boardsDialog).toBeVisible();

    // Verify fixed dialog height across tabs, non-overlapping flush sticky tablist, and zero x-overflow
    const scroller = boardsDialog.locator("[data-sheet-scroll]");
    const trialsHeight = await boardsDialog.evaluate((el) => el.getBoundingClientRect().height);
    const beforeMetrics = await boardsDialog.evaluate((dlg) => {
      const s = dlg.querySelector("[data-sheet-scroll]")!;
      const tl = dlg.querySelector("[role=tablist]")!;
      const sticky = tl.parentElement!;
      const firstCard = dlg.querySelector("[role=tabpanel] .rounded-xl")!;
      return {
        scrollTopEdge: s.getBoundingClientRect().top,
        stickyTop: sticky.getBoundingClientRect().top,
        stickyBottom: sticky.getBoundingClientRect().bottom,
        tablistTop: tl.getBoundingClientRect().top,
        firstCardTop: firstCard.getBoundingClientRect().top,
      };
    });
    expect(Math.abs(beforeMetrics.stickyTop - beforeMetrics.scrollTopEdge)).toBeLessThanOrEqual(1);
    expect(beforeMetrics.firstCardTop).toBeGreaterThanOrEqual(beforeMetrics.stickyBottom - 0.5);

    await scroller.evaluate((el) => {
      el.scrollTop = 200;
    });
    const afterMetrics = await boardsDialog.evaluate((dlg) => {
      const s = dlg.querySelector("[data-sheet-scroll]")!;
      const tl = dlg.querySelector("[role=tablist]")!;
      const sticky = tl.parentElement!;
      return {
        scrollTop: s.scrollTop,
        overflowX: s.scrollWidth - s.clientWidth,
        stickyTop: sticky.getBoundingClientRect().top,
        tablistTop: tl.getBoundingClientRect().top,
      };
    });
    expect(afterMetrics.scrollTop).toBeGreaterThan(0);
    expect(afterMetrics.overflowX).toBeLessThanOrEqual(0);
    expect(Math.abs(afterMetrics.stickyTop - beforeMetrics.scrollTopEdge)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterMetrics.tablistTop - beforeMetrics.tablistTop)).toBeLessThanOrEqual(1);

    await boardsDialog.getByRole("tab", { name: /Forged Boards/ }).click();
    const forgedHeight = await boardsDialog.evaluate((el) => el.getBoundingClientRect().height);
    const forgedMetrics = await boardsDialog.evaluate((dlg) => {
      const tl = dlg.querySelector("[role=tablist]")!;
      const sticky = tl.parentElement!;
      const panelFirstChild = dlg.querySelector("[role=tabpanel] > div > div")!;
      return {
        stickyBottom: sticky.getBoundingClientRect().bottom,
        forgedHeaderTop: panelFirstChild.getBoundingClientRect().top,
      };
    });
    expect(Math.abs(forgedHeight - trialsHeight)).toBeLessThanOrEqual(1);
    expect(forgedMetrics.forgedHeaderTop).toBeGreaterThanOrEqual(forgedMetrics.stickyBottom - 0.5);
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
    await boardsDialog.getByRole("tab", { name: /Shaman Trials/ }).click();

    await boardsDialog.getByRole("button", { name: "Play I. Ember Spark" }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

    // Solve I. Ember Spark in 1 optimal click (center cell 1,1)!
    await page.getByTestId("totem-1-1").click();
    await expect(page.getByText(/Totems Calmed!/)).toBeVisible();

    // Game-over status renders inside the board rune header between the Fire and Moves counters
    const altar = page.locator(".lf-altar");
    await expect(altar).toContainText("Calmed in 1m");
    await expect(altar.locator(".lf-shrine-title")).toHaveCount(0);

    // Forge IV. Molten Core, save it, then load & delete from Forged Boards tab
    await page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }).click();
    await boardsDialog.getByRole("button", { name: "Forge IV. Molten Core" }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(25);
    await expect(page.getByText(/Solvable \(\d+m\)/)).toBeVisible();

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByLabel("Forged board name").fill("My Molten Core");
    await page.getByRole("button", { name: "Save Board" }).click();

    await expect(
      page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }),
    ).toHaveText("Boards (1)");
    await page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }).click();
    await boardsDialog.getByRole("tab", { name: /Forged Boards \(1\)/ }).click();
    await expect(boardsDialog.getByText("My Molten Core")).toBeVisible();
    await boardsDialog.getByRole("button", { name: "Play My Molten Core" }).click();
    await expect(page.getByTestId("totem-2-2")).toHaveAttribute("data-state", "fire");

    await page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }).click();
    await boardsDialog.getByRole("tab", { name: /Forged Boards \(1\)/ }).click();
    await boardsDialog.getByRole("button", { name: "Delete My Molten Core" }).click();
    await boardsDialog.getByRole("button", { name: "Confirm" }).click();
    await expect(boardsDialog.getByText("My Molten Core")).toHaveCount(0);
    await boardsDialog.getByRole("button", { name: "Close" }).click();

    // Save directly from Play mode without opening Boards dialog first
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByLabel("Forged board name").fill("Quick Play Save");
    await page.getByRole("button", { name: "Save Board" }).click();
    await expect(
      page.getByRole("button", { name: /Open Shaman Trials and Forged Boards/ }),
    ).toHaveText("Boards (1)");

    // Test Forge mode live solvability check and size change preserving Forge mode
    await page.getByRole("button", { name: "Forge", exact: true }).click();
    await page.getByRole("button", { name: "Clear All" }).click();
    await page.getByTestId("totem-0-0").click();
    await expect(page.getByText(/Solvable \(\d+m\)|Unsolvable/).first()).toBeVisible();
    await sidebar.getByRole("button", { name: "4×4", exact: true }).click();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(16);
    await expect(page.getByRole("button", { name: "Play Board" })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("serves per-game PWA manifest and runs standalone offline HTML", async ({ page }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Lava-Fountain");

    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /manifests\/lava-fountain\.webmanifest/,
    );

    const offlinePath = path.resolve("dist/offline/lava-fountain.html");
    await page.goto(pathToFileURL(offlinePath).href);
    await expect(page.getByRole("heading", { level: 1, name: /Lava Fountain/ })).toBeVisible();
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);
    await page.getByTestId("totem-0-0").click();

    expect(errors).toEqual([]);
  });

  test("fits Mobile (375x812) and iPad (768x1024) in dark mode with zero horizontal overflow", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.emulateMedia({ colorScheme: "dark" });

    for (const vp of [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("Lava-Fountain?m=campaign&lvl=spark-3x3");
      await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

      // Win the trial: the game-over status pill renders in the board rune header and
      // the topbar board-size badge must not truncate.
      await page.getByTestId("totem-1-1").click();
      await expect(page.getByText(/Totems Calmed!/)).toBeVisible();
      await expect(page.locator(".lf-altar")).toContainText(/Win · 1m|Calmed in 1m/);
      const badgeTruncated = await page
        .locator('[data-game-slot="top-bar"] span.truncate')
        .first()
        .evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(badgeTruncated).toBe(false);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    expect(errors).toEqual([]);
  });

  test("cycles Hint off on multi-solution board and shares fresh New Game URL immediately", async ({
    page,
    context,
  }) => {
    const errors = trackRuntimeErrors(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("Lava-Fountain?m=campaign&lvl=ragnaros-crown-5x5");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(25);

    await page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" })
      .click();
    await page
      .locator("aside")
      .getByRole("switch", { name: /Hint Button/ })
      .click();

    const hintBtn = page.getByRole("button", { name: /^Hint/ });
    await hintBtn.click();
    await expect(hintBtn).toHaveText(/^Hint 1\/\d+/);
    const match = /^Hint 1\/(\d+)/.exec((await hintBtn.textContent()) ?? "");
    const total = Number(match![1]);
    expect(total).toBeGreaterThan(1);

    for (let i = 1; i < total; i++) {
      await hintBtn.click();
    }
    await hintBtn.click();
    await expect(hintBtn).toHaveText("Hint");

    // Clicking New Game then Share immediately copies the new seed URL
    await page.getByRole("button", { name: "New Game" }).click();
    await expect(page).toHaveURL(/m=random.*s=\d+/);
    const expectedUrl = page.url();
    const expectedSeed = new URL(expectedUrl).searchParams.get("s");
    expect(expectedSeed).toBeTruthy();

    await page.getByRole("button", { name: "Share" }).first().click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`s=${expectedSeed}`);

    expect(errors).toEqual([]);
  });

  test("scrubs replay timeline, highlights active cell, auto-plays, and restores replay URL", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.goto("Lava-Fountain?m=campaign&lvl=spark-3x3");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

    // ReplayBar is hidden by default; enable it in Settings
    await expect(page.locator('[data-game-slot="replay-bar"]')).toHaveCount(0);
    const settingsBtn = page
      .locator('[data-game-slot="top-bar"]')
      .getByRole("button", { name: "Settings" });
    await settingsBtn.click();
    await page
      .locator("aside")
      .getByRole("switch", { name: /Replay Bar/ })
      .click();
    await settingsBtn.click();
    await page.waitForTimeout(150);

    // Disabled 0/0 ReplayBar is visible before move 1 and first click causes zero vertical jump
    const scrubber = page.getByRole("slider", { name: "Replay step scrubber" });
    await expect(scrubber).toBeVisible();
    await expect(scrubber).toBeDisabled();
    await expect(page.getByText("0/0")).toBeVisible();

    const altarTopBefore = await page
      .locator(".lf-altar")
      .evaluate((el) => el.getBoundingClientRect().top);

    await page.getByTestId("totem-1-1").click();
    await expect(page.getByText(/Totems Calmed!/)).toBeVisible();

    const altarTopAfter = await page
      .locator(".lf-altar")
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(altarTopAfter - altarTopBefore)).toBeLessThanOrEqual(0.5);

    await expect(scrubber).toBeEnabled();
    await expect(page.getByText("1/1", { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/[?&]mv=/);

    // Scrub back to step 0 -> board resets to Fire and URL includes mv= & step=0
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByText("0/1", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/[?&]step=0/);
    await expect(page.getByTestId("totem-1-1")).toHaveAttribute("data-state", "fire");
    const replayUrl = page.url();

    // Step forward -> highlights replay cell and restores Water win state
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("1/1", { exact: true })).toBeVisible();
    await expect(page.getByTestId("totem-1-1")).toHaveAttribute("data-replay-step", "true");
    await expect(page.getByTestId("totem-1-1")).toHaveAttribute("data-state", "water");

    // Reloading the ?mv=...&step=0 URL restores replay at 0/1 and Play advances to 1/1
    await page.goto(replayUrl);
    await expect(page.getByText("0/1", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Play replay" }).click();
    await expect(page.getByText("1/1", { exact: true })).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("totem-1-1")).toHaveAttribute("data-replay-step", "true");

    expect(errors).toEqual([]);
  });

  test("prefers navigator.share on ActionBar and GameOverBanner when supported", async ({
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

    await page.goto("Lava-Fountain?m=campaign&lvl=spark-3x3");
    await expect(page.locator('[role="grid"] [role="gridcell"]')).toHaveCount(9);

    // Desktop ActionBar Share uses navigator.share and keeps label "Share"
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

    // Win and click Share inside GameOverBanner -> also uses navigator.share
    await page.getByTestId("totem-1-1").click();
    const banner = page.locator("[data-game-over-banner]");
    await expect(banner).toContainText("Totems Calmed!");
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
    expect(payloads[0]?.text).toContain("Lava Fountain");
    expect(payloads[0]?.text).toMatch(/https?:\/\//);
    expect(payloads[1]?.text).toContain("Lava Fountain");
    expect(payloads[1]?.text).toMatch(/https?:\/\//);

    expect(errors).toEqual([]);
  });
});
