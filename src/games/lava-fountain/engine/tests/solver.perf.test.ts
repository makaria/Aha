import { describe, expect, it } from "vite-plus/test";
import {
  clearSolverCache,
  createRandomGame,
  forEachAffectedIndex,
  isBoardSolved,
  solveLightsOutGF2,
} from "../index";
import type { Topology, TotemBoardConfig } from "../types";
import { applySolution } from "./helpers";

describe("Lava Fountain GF(2) solver performance", () => {
  it("meets synchronous latency budgets on max 16x16 UI boards and 30x30 stress boards", () => {
    const topologies: Topology[] = ["cross", "diagonal", "burst"];

    // 1. Max in-app UI size (16x16) across all 6 topology/boundary combinations:
    //    both cold factorization and 10 warm per-move solves must stay well within budget.
    for (const topology of topologies) {
      for (const wrap of [false, true]) {
        clearSolverCache();
        const config: TotemBoardConfig = { rows: 16, cols: 16, topology, wrap };
        const game = createRandomGame({
          preset: "custom",
          customRows: 16,
          customCols: 16,
          topology,
          wrap,
          seed: 500 + (wrap ? 1 : 0),
        });

        const tCold = performance.now();
        const cold = solveLightsOutGF2(game.board, config, { includeNullspaceBasis: false });
        const coldMs = performance.now() - tCold;

        expect(cold.solvable, `16x16 ${topology} wrap=${wrap}`).toBe(true);
        expect(isBoardSolved(applySolution(game.board, cold.optimalSolution!, config))).toBe(true);
        expect(coldMs, `16x16 ${topology} wrap=${wrap} cold=${coldMs.toFixed(2)}ms`).toBeLessThan(
          100,
        );

        const board = game.board.slice();
        const tWarm = performance.now();
        for (let step = 0; step < 10; step++) {
          const toggleIdx = (step * 29 + 7) % 256;
          forEachAffectedIndex(toggleIdx, config, (ni) => {
            board[ni] ^= 1;
          });
          const warm = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
          expect(warm.solvable).toBe(true);
        }
        const warmBatchMs = performance.now() - tWarm;
        expect(
          warmBatchMs,
          `16x16 ${topology} wrap=${wrap} 10x warm=${warmBatchMs.toFixed(2)}ms`,
        ).toBeLessThan(100);
      }
    }

    // 2. Programmatic 30x30 (900-cell) stress boards via structural reductions (Cross Flat & Burst Flat)
    for (const topology of ["cross", "burst"] as const) {
      clearSolverCache();
      const config: TotemBoardConfig = { rows: 30, cols: 30, topology, wrap: false };
      const board = Array.from<number>({ length: 900 }).fill(0);
      for (let k = 0; k < 25; k++) {
        forEachAffectedIndex((k * 37 + 11) % 900, config, (ni) => {
          board[ni] ^= 1;
        });
      }

      const t0 = performance.now();
      const cold = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
      expect(cold.solvable, `30x30 ${topology}`).toBe(true);
      expect(isBoardSolved(applySolution(board, cold.optimalSolution!, config))).toBe(true);

      for (let step = 0; step < 5; step++) {
        forEachAffectedIndex((step * 53 + 3) % 900, config, (ni) => {
          board[ni] ^= 1;
        });
        const warm = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
        expect(warm.solvable).toBe(true);
      }
      const totalMs = performance.now() - t0;
      expect(totalMs, `30x30 ${topology} cold+5x warm=${totalMs.toFixed(2)}ms`).toBeLessThan(100);
    }
  });

  it("solves 100x100 (10,000-cell) boards quickly via structural reductions", () => {
    const toggle100 = (
      board: number[],
      config: TotemBoardConfig,
      count: number,
      stride: number,
    ) => {
      for (let k = 0; k < count; k++) {
        forEachAffectedIndex((k * stride + 17) % 10_000, config, (ni) => {
          board[ni] ^= 1;
        });
      }
    };

    // Note: Intentionally excludes full-board Gauss-Jordan / Diagonal on 100x100 (O(N^3) with N=10,000).
    const cases: Array<{
      topology: "cross" | "burst";
      wrap: boolean;
      warmRuns: number;
      coldBudgetMs: number;
      warmBudgetMs: number;
    }> = [
      { topology: "cross", wrap: false, warmRuns: 5, coldBudgetMs: 150, warmBudgetMs: 100 },
      { topology: "cross", wrap: true, warmRuns: 2, coldBudgetMs: 300, warmBudgetMs: 200 },
      { topology: "burst", wrap: false, warmRuns: 5, coldBudgetMs: 150, warmBudgetMs: 100 },
      { topology: "burst", wrap: true, warmRuns: 5, coldBudgetMs: 150, warmBudgetMs: 100 },
    ];

    for (const { topology, wrap, warmRuns, coldBudgetMs, warmBudgetMs } of cases) {
      clearSolverCache();
      const config: TotemBoardConfig = { rows: 100, cols: 100, topology, wrap };
      const board = Array.from<number>({ length: 10_000 }).fill(0);
      toggle100(board, config, 40, 241);

      const tCold = performance.now();
      const cold = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
      const coldMs = performance.now() - tCold;

      expect(cold.solvable, `100x100 ${topology} wrap=${wrap}`).toBe(true);
      expect(isBoardSolved(applySolution(board, cold.optimalSolution!, config))).toBe(true);
      expect(coldMs, `100x100 ${topology} wrap=${wrap} cold=${coldMs.toFixed(2)}ms`).toBeLessThan(
        coldBudgetMs,
      );

      const tWarm = performance.now();
      for (let step = 0; step < warmRuns; step++) {
        toggle100(board, config, 1, 313 + step * 97);
        const warm = solveLightsOutGF2(board, config, { includeNullspaceBasis: false });
        expect(warm.solvable).toBe(true);
      }
      const warmMs = performance.now() - tWarm;
      expect(
        warmMs,
        `100x100 ${topology} wrap=${wrap} ${warmRuns}x warm=${warmMs.toFixed(2)}ms`,
      ).toBeLessThan(warmBudgetMs);
    }
  });
});
