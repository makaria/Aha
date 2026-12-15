import { describe, expect, it } from "vite-plus/test";
import {
  analyzeBoard,
  computeCounts,
  createMineSweeperGame,
  diagnoseLoss,
  generateNoGuessMines,
  PRESETS,
  toIndex,
} from "../index";
import { runDeductionPass } from "../solver/pipeline";
import { runStage3Tank } from "../solver/tank";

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

  it("does not promote fallback interiorProbability to guaranteed mines when Tank exceeds budget", () => {
    // 5x5 board with 6 mines: 5 in frontier + 1 in 2 interior cells (so 1 interior cell is SAFE).
    // With maxComponentVars=1, the frontier component exceeds budget -> interiorProbability = 6/2 = 1.
    // Because interiorExact is false, runDeductionPass must NOT mark interior cells as guaranteed mines.
    const rows = 5;
    const cols = 5;
    const mines = new Uint8Array(25);
    mines[0] = 1;
    mines[1] = 1;
    mines[2] = 1;
    mines[3] = 1;
    mines[5] = 1;
    mines[24] = 1;
    const counts = computeCounts(mines, rows, cols);
    const revealed = new Uint8Array(25);
    revealed[toIndex(2, 2, cols)] = 1;
    revealed[toIndex(1, 2, cols)] = 1;
    revealed[toIndex(2, 1, cols)] = 1;

    const tank = runStage3Tank([{ clueIdx: 6, cells: [0, 1, 2, 3, 5], mines: 5 }], 2, 6, 1);
    expect(tank.budgetExceeded).toBe(true);
    expect(tank.interiorExact).toBe(false);

    const pass = runDeductionPass(
      { rows, cols, minesCount: 6, counts, revealed, flagged: new Uint8Array(25) },
      { maxComponentVars: 1 },
    );
    expect(pass.mineCells.has(24)).toBe(false);
    expect(pass.mineCells.has(23)).toBe(false);
  });

  it("computes real forced-guess survival odds in diagnoseLoss even when an unflagged mine exists", () => {
    // 5x5 board, 2 mines at (0,0) and (4,0):
    // Reveal every cell except (0,0), (4,0), (4,1):
    // - (0,0) is a 100% deducible unflagged mine
    // - {(4,0), (4,1)} is a 50/50 forced guess!
    const rows = 5;
    const cols = 5;
    const mines = new Uint8Array(rows * cols);
    mines[toIndex(0, 0, cols)] = 1;
    mines[toIndex(4, 0, cols)] = 1;
    const counts = computeCounts(mines, rows, cols);
    const revealed = new Uint8Array(rows * cols);
    revealed.fill(1);
    revealed[toIndex(0, 0, cols)] = 0;
    revealed[toIndex(4, 0, cols)] = 0;
    revealed[toIndex(4, 1, cols)] = 0;

    const base = createMineSweeperGame({ rows, cols, mines: 2, seed: 1, noGuess: false });
    const stateBeforeClick = {
      ...base,
      generated: true,
      firstClickIdx: toIndex(2, 2, cols),
      mines,
      counts,
      revealed,
      revealedCount: 22,
      status: "playing" as const,
    };

    const diag = diagnoseLoss(stateBeforeClick);
    expect(diag.wasLogicalMiss).toBe(false);
    expect(diag.bestSurvivalPct).toBe(50);
  });
});
