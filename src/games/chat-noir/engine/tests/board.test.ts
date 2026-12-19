import { describe, expect, it } from "vite-plus/test";
import {
  buildBoardTopology,
  computeEscapeField,
  computeMinVertexCut,
  createChatNoirGame,
  fromIndex,
  generateVerifiedBoard,
  getDailySeed,
  getNeighborIndices,
  getTargetWallCount,
  simulateTrapGame,
  toIndex,
  verifyStrongBlockerWin,
} from "../index";

describe("chat-noir board generator & layout", () => {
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

  it("guarantees every 7x7 board is escapable for the cat and verified boards are solvable", () => {
    const difficulties = ["easy", "normal", "hard"] as const;
    for (const difficulty of difficulties) {
      for (let i = 0; i < 10; i++) {
        const seed = 100_000 + i * 7919;
        const gen = generateVerifiedBoard({
          rows: 7,
          cols: 7,
          difficulty,
          seed,
          getMinCutCells: (cIdx, blk) =>
            computeMinVertexCut(fromIndex(cIdx, 7), 7, 7, blk).cutCells,
        });
        const state = createChatNoirGame({ rows: 7, cols: 7, difficulty, seed });
        const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
        const field = computeEscapeField(state.rows, state.cols, state.blocked);
        const minCut = computeMinVertexCut(state.cat, state.rows, state.cols, state.blocked);
        const topo = buildBoardTopology(state.rows, state.cols);

        // Cat has a valid escape route (not already trapped)
        expect(Number.isFinite(field.dist[catIdx])).toBe(true);
        expect(minCut.size).toBeGreaterThanOrEqual(1);
        // Any board marked verified is constructively winnable by StrongBlocker
        if (difficulty !== "easy" && gen.verified) {
          const verificationCat = difficulty === "hard" ? "minimax" : difficulty;
          const res = verifyStrongBlockerWin(topo, state.blocked, catIdx, verificationCat, {
            seed,
            topKOpening: 3,
            getMinCutCells: (cIdx, blk) =>
              computeMinVertexCut(fromIndex(cIdx, state.cols), state.rows, state.cols, blk)
                .cutCells,
          });
          expect(res.blockerWon).toBe(true);
        }
      }
    }
  });

  it("scales target wall counts cleanly across the 3-tier ladder", () => {
    // Easy: 8, 11, 14, 17 on the classic sizes, then capped for larger boards.
    expect(getTargetWallCount(7, 7, "easy")).toBe(8);
    expect(getTargetWallCount(9, 9, "easy")).toBe(11);
    expect(getTargetWallCount(11, 11, "easy")).toBe(14);
    expect(getTargetWallCount(13, 13, "easy")).toBe(17);
    expect(getTargetWallCount(15, 15, "easy")).toBe(21);
    expect(getTargetWallCount(17, 17, "easy")).toBe(22);
    expect(getTargetWallCount(18, 18, "easy")).toBe(25);
    expect(getTargetWallCount(100, 100, "easy")).toBe(28);

    // Normal: 6, 9, then capped at 10.
    expect(getTargetWallCount(7, 7, "normal")).toBe(6);
    expect(getTargetWallCount(9, 9, "normal")).toBe(9);
    expect(getTargetWallCount(11, 11, "normal")).toBe(10);
    expect(getTargetWallCount(13, 13, "normal")).toBe(10);
    expect(getTargetWallCount(100, 100, "normal")).toBe(10);

    // Hard (merged Hard + Expert): minimal, elastic cap on larger boards.
    expect(getTargetWallCount(7, 7, "hard")).toBe(5);
    expect(getTargetWallCount(9, 9, "hard")).toBe(7);
    expect(getTargetWallCount(11, 11, "hard")).toBe(6);
    expect(getTargetWallCount(13, 13, "hard")).toBe(5);
    expect(getTargetWallCount(16, 16, "hard")).toBe(5);
    expect(getTargetWallCount(18, 18, "hard")).toBe(4);
    expect(getTargetWallCount(100, 100, "hard")).toBe(4);

    for (const size of [7, 9, 11, 13, 15]) {
      const easy = getTargetWallCount(size, size, "easy");
      const normal = getTargetWallCount(size, size, "normal");
      const hard = getTargetWallCount(size, size, "hard");
      expect(easy).toBeGreaterThan(normal);
      expect(normal).toBeGreaterThan(hard);
    }

    // 9x9 boards stay within [target, target + 2] (constructive solvability budget).
    for (const diff of ["easy", "normal", "hard"] as const) {
      const state = createChatNoirGame({ rows: 9, cols: 9, difficulty: diff, seed: 12345 });
      const actualWalls = state.initialBlocked.reduce((acc, v) => acc + v, 0);
      const target = getTargetWallCount(9, 9, diff);
      expect(actualWalls).toBeGreaterThanOrEqual(target);
      expect(actualWalls).toBeLessThanOrEqual(target + 2);
    }
  });

  it("prevents a blank half-board (maxConsecutiveEmptySectors <= 2) on Hard >= 9x9", () => {
    for (const [size, seed] of [
      [9, 200013],
      [11, 207932],
      [13, 583235],
      [15, 215851],
    ] as const) {
      const res = generateVerifiedBoard({ rows: size, cols: size, difficulty: "hard", seed });
      expect(res.metrics.maxConsecutiveEmptySectors).toBeLessThanOrEqual(2);
      expect(res.metrics.coveredSectors).toBeGreaterThanOrEqual(3);
    }
  });

  it("produces identical daily seeds for the same date", () => {
    expect(getDailySeed("2026-12-07")).toBe(getDailySeed("2026-12-07"));
    expect(getDailySeed("2026-12-07")).not.toBe(getDailySeed("2026-12-08"));
  });
});

describe("chat-noir board generator", () => {
  it("produces bit-identical boards and games for identical seeds", () => {
    const g1 = generateVerifiedBoard({ rows: 11, cols: 11, difficulty: "hard", seed: 900_011 });
    const g2 = generateVerifiedBoard({ rows: 11, cols: 11, difficulty: "hard", seed: 900_011 });

    expect(g1.cat).toBe(g2.cat);
    expect(Array.from(g1.blocked)).toEqual(Array.from(g2.blocked));

    const topo = buildBoardTopology(11, 11);
    const sim1 = simulateTrapGame(topo, g1.blocked, g1.cat, "strong", "hard", { seed: 900_011 });
    const sim2 = simulateTrapGame(topo, g2.blocked, g2.cat, "strong", "hard", { seed: 900_011 });
    expect(sim1.blockerWon).toBe(sim2.blockerWon);
    expect(sim1.turns).toBe(sim2.turns);
    expect(sim1.blockerMoves).toEqual(sim2.blockerMoves);
  });

  it("enforces dispersion invariants on Hard >= 9x9", () => {
    for (const seed of [200_013, 207_932, 215_851]) {
      const res = generateVerifiedBoard({ rows: 11, cols: 11, difficulty: "hard", seed });
      expect(res.metrics.maxLocalBall).toBeLessThanOrEqual(4);
      expect(res.metrics.nearCatWalls).toBeLessThanOrEqual(2);
      // 11x11 Hard relaxes to minSectors=4 so players must actively net an open wedge.
      expect(res.metrics.coveredSectors).toBeGreaterThanOrEqual(4);
    }
  });
});
