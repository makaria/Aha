import { describe, expect, it } from "vite-plus/test";
import {
  canOptimalPlayerCatchCat,
  computeEscapeField,
  computeMinVertexCut,
  createChatNoirGame,
  getDailySeed,
  getNeighborIndices,
  getTargetWallCount,
  toIndex,
} from "../index";

describe("chat-noir layout guarantee & scalability", () => {
  it("guarantees a valid escape route and clear center buffer on any grid size up to 100x100", () => {
    const configs = [
      { rows: 7, cols: 7, difficulty: "easy" as const, seed: 100001 },
      { rows: 11, cols: 11, difficulty: "normal" as const, seed: 200002 },
      { rows: 12, cols: 12, difficulty: "hard" as const, seed: 300003 },
      { rows: 25, cols: 25, difficulty: "easy" as const, seed: 400004 },
      { rows: 100, cols: 100, difficulty: "hard" as const, seed: 500005 },
    ];

    for (const cfg of configs) {
      const state = createChatNoirGame(cfg);
      const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
      const field = computeEscapeField(state.rows, state.cols, state.blocked);

      expect(state.blocked[catIdx]).toBe(0);
      expect(Number.isFinite(field.dist[catIdx])).toBe(true);
      const openNeighbors = getNeighborIndices(catIdx, state.rows, state.cols).filter(
        (adj) => state.blocked[adj] === 0,
      );
      if (Math.min(state.rows, state.cols) <= 8) {
        expect(openNeighbors.length).toBeGreaterThanOrEqual(3);
      } else {
        expect(openNeighbors.length).toBe(6);
      }
    }
  });

  it("guarantees every 7x7 board is both escapable for the cat and winnable by an optimal player", () => {
    const difficulties = ["easy", "normal", "hard"] as const;
    for (const difficulty of difficulties) {
      for (let i = 0; i < 10; i++) {
        const seed = 100_000 + i * 7919;
        const state = createChatNoirGame({ rows: 7, cols: 7, difficulty, seed });
        const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
        const field = computeEscapeField(state.rows, state.cols, state.blocked);
        const minCut = computeMinVertexCut(state.cat, state.rows, state.cols, state.blocked);

        // Cat has a valid escape route (not already trapped)
        expect(Number.isFinite(field.dist[catIdx])).toBe(true);
        expect(minCut.size).toBeGreaterThanOrEqual(1);
        // Optimal ("evilest") player can provably catch even a perfect cat
        expect(canOptimalPlayerCatchCat(state.cat, state.rows, state.cols, state.blocked, 5)).toBe(
          true,
        );
      }
    }
  });

  it("scales target wall counts monotonically with grid size and difficulty", () => {
    const sizes = [7, 8, 9, 10, 11, 12, 15];
    for (const diff of ["easy", "normal", "hard"] as const) {
      let prev = 0;
      for (const size of sizes) {
        const count = getTargetWallCount(size, size, diff);
        expect(count).toBeGreaterThan(prev);
        prev = count;
      }
    }

    for (const size of sizes) {
      const easy = getTargetWallCount(size, size, "easy");
      const normal = getTargetWallCount(size, size, "normal");
      const hard = getTargetWallCount(size, size, "hard");
      expect(easy).toBeGreaterThan(normal);
      expect(normal).toBeGreaterThan(hard);
    }

    // 9x9 boards place the exact target wall count without extra tightening inflation.
    for (const diff of ["easy", "normal", "hard"] as const) {
      const state = createChatNoirGame({ rows: 9, cols: 9, difficulty: diff, seed: 12345 });
      const actualWalls = state.initialBlocked.reduce((acc, v) => acc + v, 0);
      expect(actualWalls).toBe(getTargetWallCount(9, 9, diff));
    }
  });

  it("produces identical daily seeds for the same date", () => {
    expect(getDailySeed("2026-12-07")).toBe(getDailySeed("2026-12-07"));
    expect(getDailySeed("2026-12-07")).not.toBe(getDailySeed("2026-12-08"));
  });
});
