import { describe, expect, it } from "vite-plus/test";
import { buildRadius2Balls, generateVerifiedBoard, injectOuterWitnessWall } from "../board";
import {
  buildBoardTopology,
  computeMinVertexCut,
  simulateTrapGame,
  verifyStrongBlockerWin,
} from "../cat";
import {
  computeEscapeField,
  createChatNoirGame,
  fromIndex,
  getDailySeed,
  getNeighborIndices,
  getTargetWallCount,
  hexDistance,
  toIndex,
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
        // Any board marked verified is constructively winnable by StrongBlocker vs the tier's cat
        if (difficulty !== "easy" && gen.verified) {
          const res = verifyStrongBlockerWin(topo, state.blocked, catIdx, difficulty, {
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
    // Easy: 9, 12, 15, 19 on the classic sizes, scaling gently with side length.
    expect(getTargetWallCount(7, 7, "easy")).toBe(9);
    expect(getTargetWallCount(9, 9, "easy")).toBe(12);
    expect(getTargetWallCount(11, 11, "easy")).toBe(15);
    expect(getTargetWallCount(13, 13, "easy")).toBe(19);
    expect(getTargetWallCount(15, 15, "easy")).toBe(22);
    expect(getTargetWallCount(17, 17, "easy")).toBe(25);
    expect(getTargetWallCount(18, 18, "easy")).toBe(26);
    expect(getTargetWallCount(100, 100, "easy")).toBe(145);

    // Normal: 7, 9, 10, 11 on the classic sizes, then ~0.9n.
    expect(getTargetWallCount(7, 7, "normal")).toBe(7);
    expect(getTargetWallCount(9, 9, "normal")).toBe(9);
    expect(getTargetWallCount(11, 11, "normal")).toBe(10);
    expect(getTargetWallCount(13, 13, "normal")).toBe(11);
    expect(getTargetWallCount(100, 100, "normal")).toBe(90);

    // Hard (merged Hard + Expert, tuned against Apex Cat): Expert curve.
    expect(getTargetWallCount(7, 7, "hard")).toBe(6);
    expect(getTargetWallCount(9, 9, "hard")).toBe(8);
    expect(getTargetWallCount(11, 11, "hard")).toBe(9);
    expect(getTargetWallCount(13, 13, "hard")).toBe(10);
    expect(getTargetWallCount(16, 16, "hard")).toBe(12);
    expect(getTargetWallCount(18, 18, "hard")).toBe(14);
    expect(getTargetWallCount(100, 100, "hard")).toBe(78);

    for (const size of [7, 9, 11, 13, 15]) {
      const easy = getTargetWallCount(size, size, "easy");
      const normal = getTargetWallCount(size, size, "normal");
      const hard = getTargetWallCount(size, size, "hard");
      expect(easy).toBeGreaterThan(normal);
      expect(normal).toBeGreaterThan(hard);
    }

    // 9x9 boards stay within [target, target + 2] (constructive solvability budget,
    // including witness-guided anchor injection).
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

  it("injects a wall only into the outer portion of a witness (never near the cat)", () => {
    const topo = buildBoardTopology(13, 13);
    const cat = toIndex(6, 6, 13);
    const blocked = new Uint8Array(13 * 13);
    const balls = buildRadius2Balls(topo);
    const near = toIndex(6, 5, 13);
    const outer = toIndex(9, 6, 13);

    const placed = injectOuterWitnessWall(topo, blocked, cat, [near, outer], balls, 4);
    expect(placed).toBe(outer);
    expect(blocked[outer]).toBe(1);
    expect(blocked[near]).toBe(0);
    const hd = hexDistance(fromIndex(cat, 13), fromIndex(outer, 13));
    expect(hd).toBeGreaterThanOrEqual(3);

    // Injected walls also respect min wall spacing (skip cells adjacent to a wall).
    const blocked2 = new Uint8Array(13 * 13);
    blocked2[toIndex(8, 6, 13)] = 1;
    expect(injectOuterWitnessWall(topo, blocked2, cat, [outer], balls, 4)).toBe(-1);
  });

  it("enforces minWallSpacing >= 2 (no adjacent starting walls) on Hard boards", () => {
    for (const [size, seed] of [
      [7, 100_007],
      [9, 200_013],
      [11, 207_932],
      [11, 933_589],
      [13, 215_851],
    ] as const) {
      const res = generateVerifiedBoard({ rows: size, cols: size, difficulty: "hard", seed });
      const walls: number[] = [];
      for (let i = 0; i < res.blocked.length; i++) {
        if (res.blocked[i] !== 0) walls.push(i);
      }
      for (let a = 0; a < walls.length; a++) {
        for (let b = a + 1; b < walls.length; b++) {
          expect(
            hexDistance(fromIndex(walls[a], size), fromIndex(walls[b], size)),
          ).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it("solves the 5-wall 13x13 Apex escape problem with a dispersed 10+ wall net", () => {
    const topo = buildBoardTopology(13, 13);
    for (const seed of [200_013, 207_932]) {
      const res = generateVerifiedBoard({ rows: 13, cols: 13, difficulty: "hard", seed });
      expect(res.verified).toBe(true);
      expect(res.metrics.wallCount).toBeGreaterThanOrEqual(10);
      expect(res.metrics.maxLocalBall).toBeLessThanOrEqual(4);
      expect(res.metrics.nearCatWalls).toBeLessThanOrEqual(2);

      const strong = simulateTrapGame(topo, res.blocked, res.cat, "strong", "hard", { seed });
      expect(strong.blockerWon).toBe(true);
      const casual = simulateTrapGame(topo, res.blocked, res.cat, "casual", "hard", { seed });
      expect(casual.blockerWon).toBe(false);
    }
  });

  it("rejects Apex-stubborn clumped layouts for seed 933589 (11x11 Hard)", () => {
    const topo = buildBoardTopology(11, 11);
    const res = generateVerifiedBoard({ rows: 11, cols: 11, difficulty: "hard", seed: 933_589 });
    expect(res.verified).toBe(true);
    expect(res.metrics.wallCount).toBeGreaterThanOrEqual(9);
    const strong = simulateTrapGame(topo, res.blocked, res.cat, "strong", "hard", {
      seed: 933_589,
    });
    expect(strong.blockerWon).toBe(true);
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
