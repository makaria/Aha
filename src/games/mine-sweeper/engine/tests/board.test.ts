import { describe, expect, it } from "vite-plus/test";
import {
  chordCell,
  compute3BV,
  computeCounts,
  createMineSweeperGame,
  forEachNeighbor,
  revealCell,
  toggleFlag,
  toIndex,
} from "../index";

describe("Mine Sweeper board & mechanics", () => {
  it("guarantees a safe 3x3 opening on first click", () => {
    const base = createMineSweeperGame({ preset: "intermediate", seed: 424242, noGuess: false });
    const startIdx = toIndex(8, 8, base.cols);
    const next = revealCell(base, startIdx);

    expect(next.generated).toBe(true);
    expect(next.status).toBe("playing");
    expect(next.mines[startIdx]).toBe(0);
    expect(next.counts[startIdx]).toBe(0);
    forEachNeighbor(startIdx, next.rows, next.cols, (nIdx) => {
      expect(next.mines[nIdx]).toBe(0);
      expect(next.revealed[nIdx]).toBe(1);
    });
  });

  it("computes exact 3BV on a known miniature board", () => {
    // 3x3 board with 1 mine at (2, 2):
    // (0,0)=0, (1,0)=0, (2,0)=0
    // (0,1)=0, (1,1)=1, (2,1)=1
    // (0,2)=0, (1,2)=1, (2,2)=M
    // All 8 non-mine cells are touched by the single zero opening -> 3BV === 1!
    const mines = new Uint8Array(9);
    mines[toIndex(2, 2, 3)] = 1;
    const counts = computeCounts(mines, 3, 3);
    expect(compute3BV(mines, counts, 3, 3)).toBe(1);
  });

  it("supports chording when adjacent flags match clue count", () => {
    const base = createMineSweeperGame({ rows: 5, cols: 5, mines: 1, seed: 101, noGuess: false });
    const mines = new Uint8Array(25);
    mines[toIndex(0, 0, 5)] = 1;
    const counts = computeCounts(mines, 5, 5);

    const state = {
      ...base,
      generated: true,
      firstClickIdx: toIndex(4, 4, 5),
      mines,
      counts,
      threeBv: compute3BV(mines, counts, 5, 5),
      status: "playing" as const,
    };

    // Reveal (1, 1) which has clue = 1 (mine at (0,0))
    const s1 = revealCell(state, toIndex(1, 1, 5));
    expect(s1.revealed[toIndex(1, 1, 5)]).toBe(1);
    expect(s1.counts[toIndex(1, 1, 5)]).toBe(1);

    // Flag (0, 0) and chord (1, 1) -> reveals all other 7 neighbors and wins
    const s2 = toggleFlag(s1, toIndex(0, 0, 5));
    const s3 = chordCell(s2, toIndex(1, 1, 5));
    expect(s3.revealed[toIndex(0, 1, 5)]).toBe(1);
    expect(s3.revealed[toIndex(1, 0, 5)]).toBe(1);
    expect(s3.status).toBe("win");
  });
});
