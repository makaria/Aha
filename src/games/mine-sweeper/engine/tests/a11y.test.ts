import { describe, expect, it } from "vite-plus/test";
import {
  buildMineActionAnnouncement,
  buildMineWinAnnouncement,
  createMineSweeperGame,
  describeMineCellName,
  revealCell,
  summarizeMineBoard,
  toggleFlag,
  type MineSweeperState,
} from "../index";

function twoByTwoState(): MineSweeperState {
  const base = createMineSweeperGame({
    rows: 2,
    cols: 2,
    mines: 1,
    seed: 1,
    noGuess: false,
  });
  return {
    ...base,
    rows: 2,
    cols: 2,
    minesCount: 1,
    generated: true,
    firstClickIdx: 1,
    mines: Uint8Array.from([1, 0, 0, 0]),
    counts: Uint8Array.from([0, 1, 1, 1]),
    revealed: Uint8Array.from([0, 0, 0, 0]),
    flagged: Uint8Array.from([0, 0, 0, 0]),
    status: "playing",
  };
}

describe("mine sweeper a11y helpers", () => {
  it("formats 1-based cell coordinates", () => {
    expect(describeMineCellName(0, 9)).toBe("Row 1 Column 1");
    expect(describeMineCellName(10, 9)).toBe("Row 2 Column 2");
  });

  it("summarizes neutral board state without solver deductions", () => {
    const state = twoByTwoState();
    const summary = summarizeMineBoard(state);
    expect(summary).toContain("Mine Sweeper 2 by 2 board");
    expect(summary).toContain("Row 1: hidden, hidden.");
    expect(summary).toContain("Row 2: hidden, hidden.");
    expect(summary).not.toMatch(/safe|deduced|percent/i);
  });

  it("announces flag and unflag with remaining count", () => {
    const prev = twoByTwoState();
    const next = toggleFlag(prev, 1);
    expect(buildMineActionAnnouncement(prev, next, 1, "flag")).toBe(
      "Flagged Row 1 Column 2. 0 mines remaining.",
    );
    const unflagged = toggleFlag(next, 1);
    expect(buildMineActionAnnouncement(next, unflagged, 1, "unflag")).toBe(
      "Unflagged Row 1 Column 2. 1 mines remaining.",
    );
  });

  it("announces a single reveal and cascade reveal", () => {
    const prev = twoByTwoState();
    const next = revealCell(prev, 1);
    expect(buildMineActionAnnouncement(prev, next, 1, "reveal")).toBe(
      "Row 1 Column 2 shows 1 adjacent mine.",
    );

    // Reveal a cell with no adjacent mines -> flood reveals the single hidden safe cell too
    const cascadePrev: MineSweeperState = {
      ...prev,
      rows: 3,
      cols: 3,
      minesCount: 1,
      mines: Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0, 0]),
      counts: Uint8Array.from([0, 1, 0, 1, 1, 0, 0, 0, 0]),
    };
    const cascadeNext = revealCell(cascadePrev, 8);
    const msg = buildMineActionAnnouncement(cascadePrev, cascadeNext, 8, "reveal");
    expect(msg).toMatch(/^Revealed \d+ cells\./);
  });

  it("announces a detonated mine with coordinates", () => {
    const prev = twoByTwoState();
    const next = revealCell(prev, 0);
    expect(next.status).toBe("lose");
    const msg = buildMineActionAnnouncement(prev, next, 0, "reveal");
    expect(msg).toMatch(/^Row 1 Column 1 was a mine\./);
  });

  it("formats win announcement", () => {
    const state = { ...twoByTwoState(), elapsedMs: 12340 };
    expect(buildMineWinAnnouncement(state)).toBe("Board cleared in 12.34 seconds.");
  });
});
