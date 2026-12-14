import { describe, expect, it } from "vite-plus/test";
import {
  analyzeBoard,
  computeCounts,
  createMineSweeperGame,
  generateNoGuessMines,
  PRESETS,
  toIndex,
} from "../index";

describe("Mine Sweeper CSP solver & No-Guess generation", () => {
  it("solves classic 1-2-1 pattern via Stage 2 subset reduction", () => {
    // 5x5 board:
    // Row 0: hidden unknowns (0..4) with mines at (1,0) and (3,0)
    // Rows 1..4: revealed -> Row 1 shows [1, 1, 2, 1, 1]
    // Subset reduction on (1,1) vs (0,1) deduces (2,0) safe, then (1,0) & (3,0) mines!
    const rows = 5;
    const cols = 5;
    const mines = new Uint8Array(25);
    mines[toIndex(1, 0, cols)] = 1;
    mines[toIndex(3, 0, cols)] = 1;
    const counts = computeCounts(mines, rows, cols);
    const revealed = new Uint8Array(25);
    for (let y = 1; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        revealed[toIndex(x, y, cols)] = 1;
      }
    }

    const base = createMineSweeperGame({ rows, cols, mines: 2, seed: 7, noGuess: false });
    const state = {
      ...base,
      generated: true,
      firstClickIdx: toIndex(2, 4, cols),
      mines,
      counts,
      revealed,
      revealedCount: 20,
      status: "playing" as const,
    };

    const analysis = analyzeBoard(state);
    expect(analysis.safeCells.has(toIndex(2, 0, cols))).toBe(true);
    expect(analysis.mineCells.has(toIndex(1, 0, cols))).toBe(true);
    expect(analysis.mineCells.has(toIndex(3, 0, cols))).toBe(true);
  });

  it("computes exact endgame 0% interior deduction via Stage 3 Tank Solver", () => {
    // 5x5 board, 1 total mine at (1, 0):
    // Reveal (0, 0), (0, 1), (0, 2), (1, 2) so (0, 0) ONLY touches (1, 0) and (1, 1) with clue 1.
    // Total remaining mines = 1 MUST be in {(1,0), (1,1)}, so all unrevealed interior cells are 0% safe!
    const rows = 5;
    const cols = 5;
    const mines = new Uint8Array(25);
    mines[toIndex(1, 0, cols)] = 1;
    const counts = computeCounts(mines, rows, cols);
    const revealed = new Uint8Array(25);
    revealed[toIndex(0, 0, cols)] = 1;
    revealed[toIndex(0, 1, cols)] = 1;
    revealed[toIndex(0, 2, cols)] = 1;
    revealed[toIndex(1, 2, cols)] = 1;

    const base = createMineSweeperGame({ rows, cols, mines: 1, seed: 1, noGuess: false });
    const state = {
      ...base,
      generated: true,
      firstClickIdx: 0,
      mines,
      counts,
      revealed,
      revealedCount: 4,
      status: "playing" as const,
    };

    const analysis = analyzeBoard(state);
    expect(analysis.interiorProbability).toBe(0);
    expect(analysis.safeCells.has(toIndex(4, 4, cols))).toBe(true);
    expect(analysis.probabilities.get(toIndex(1, 0, cols))).toBeCloseTo(0.5, 5);
    expect(analysis.probabilities.get(toIndex(1, 1, cols))).toBeCloseTo(0.5, 5);
  });

  it("generates No-Guess Beginner, Intermediate, and Expert boards quickly and deterministically", () => {
    for (const preset of [PRESETS.beginner, PRESETS.intermediate, PRESETS.expert]) {
      const safeIdx = toIndex(
        Math.floor(preset.cols / 2),
        Math.floor(preset.rows / 2),
        preset.cols,
      );
      const t0 = performance.now();
      const mines = generateNoGuessMines(preset.rows, preset.cols, preset.mines, 123456, safeIdx);
      const elapsed = performance.now() - t0;

      let count = 0;
      for (let i = 0; i < mines.length; i++) count += mines[i];
      expect(count).toBe(preset.mines);
      expect(mines[safeIdx]).toBe(0);
      expect(elapsed).toBeLessThan(1500);
    }
  });
});
