import { describe, expect, it } from "vite-plus/test";
import { clearSolverCache, createRandomGame, isBoardSolved, solveLightsOutGF2 } from "../index";
import type { Topology, TotemBoardConfig } from "../types";
import { applySolution, referenceSolveGF2 } from "./helpers";

describe("Lava Fountain GF(2) solver correctness", () => {
  it("matches independent naive GF(2) reference across all topologies, wrap, and dimensions", () => {
    clearSolverCache();
    const topologies: Topology[] = ["cross", "diagonal", "burst"];
    const dims: [number, number][] = [
      [2, 2],
      [2, 3],
      [3, 2],
      [3, 3],
      [4, 4],
      [5, 5],
      [6, 6],
    ];

    for (const topology of topologies) {
      for (const wrap of [false, true]) {
        for (const [rows, cols] of dims) {
          const config: TotemBoardConfig = { rows, cols, topology, wrap };
          const n = rows * cols;

          // 1. All-zero board
          const zeroRes = solveLightsOutGF2(Array.from<number>({ length: n }).fill(0), config);
          expect(zeroRes.solvable).toBe(true);
          expect(zeroRes.optimalMoves).toBe(0);

          // 2. Single-cell board (tests both solvable and unsolvable cases)
          const singleBoard = Array.from<number>({ length: n }).fill(0);
          singleBoard[0] = 1;
          const refSingle = referenceSolveGF2(singleBoard, config);
          const fastSingle = solveLightsOutGF2(singleBoard, config);
          expect(fastSingle.solvable, `single ${topology} wrap=${wrap} ${rows}x${cols}`).toBe(
            refSingle.solvable,
          );
          expect(fastSingle.rank, `single rank ${topology} wrap=${wrap} ${rows}x${cols}`).toBe(
            refSingle.rank,
          );
          expect(
            fastSingle.nullity,
            `single nullity ${topology} wrap=${wrap} ${rows}x${cols}`,
          ).toBe(refSingle.nullity);
          if (refSingle.solvable) {
            expect(
              fastSingle.optimalMoves,
              `single opt ${topology} wrap=${wrap} ${rows}x${cols}`,
            ).toBe(refSingle.optimalMoves);
            expect(
              isBoardSolved(applySolution(singleBoard, fastSingle.optimalSolution!, config)),
            ).toBe(true);
          }

          // 3. Deterministic random solvable board
          const game = createRandomGame({
            preset: "custom",
            customRows: rows,
            customCols: cols,
            topology,
            wrap,
            seed: rows * 100 + cols * 10 + (wrap ? 1 : 0),
          });
          const ref = referenceSolveGF2(game.board, config);
          const fast = solveLightsOutGF2(game.board, config, { includeNullspaceBasis: true });
          expect(fast.solvable).toBe(ref.solvable);
          expect(fast.rank).toBe(ref.rank);
          expect(fast.nullity).toBe(ref.nullity);
          expect(fast.optimalMoves).toBe(ref.optimalMoves);
          expect(isBoardSolved(applySolution(game.board, fast.optimalSolution!, config))).toBe(
            true,
          );

          // Verify nullspace basis vectors truly map to zero
          expect(fast.nullspaceBasis).toHaveLength(fast.nullity);
          const zeros = Array.from<number>({ length: n }).fill(0);
          for (const bv of fast.nullspaceBasis) {
            expect(isBoardSolved(applySolution(zeros, bv, config))).toBe(true);
          }
        }
      }
    }
  });

  it("solves 5x5 all-lit board with nullity 2 and optimal 15 moves", () => {
    const config: TotemBoardConfig = { rows: 5, cols: 5, topology: "cross", wrap: false };
    const board = Array.from<number>({ length: 25 }).fill(1);
    const result = solveLightsOutGF2(board, config);

    expect(result.solvable).toBe(true);
    expect(result.nullity).toBe(2);
    expect(result.optimalMoves).toBe(15);
    expect(result.optimalSolutions).toHaveLength(4);
    expect(result.optimalSolution).not.toBeNull();

    const cleared = applySolution(board, result.optimalSolution!, config);
    expect(isBoardSolved(cleared)).toBe(true);
  });

  it("detects unsolvable 5x5 boards accurately", () => {
    const config: TotemBoardConfig = { rows: 5, cols: 5, topology: "cross", wrap: false };
    const board = Array.from<number>({ length: 25 }).fill(0);
    board[0] = 1; // Single corner lit is unsolvable on 5x5
    const result = solveLightsOutGF2(board, config);
    expect(result.solvable).toBe(false);
    expect(result.optimalSolution).toBeNull();
  });

  it("solves 6x6 classic with unique solution (nullity 0)", () => {
    const config: TotemBoardConfig = { rows: 6, cols: 6, topology: "cross", wrap: false };
    const board = Array.from<number>({ length: 36 }).fill(1);
    const result = solveLightsOutGF2(board, config);
    expect(result.solvable).toBe(true);
    expect(result.nullity).toBe(0);
    expect(result.optimalSolutions).toHaveLength(1);
    expect(isBoardSolved(applySolution(board, result.optimalSolution!, config))).toBe(true);
  });

  it("solves high-nullity specialized configs (nullity 16, 27, 56)", () => {
    // 10x10 toroidal cross (nullity 16, exact via 2-row boundary reduction)
    const crossWrap10: TotemBoardConfig = { rows: 10, cols: 10, topology: "cross", wrap: true };
    const cwGame = createRandomGame({
      preset: "custom",
      customRows: 10,
      customCols: 10,
      topology: "cross",
      wrap: true,
      seed: 901,
    });
    const cwRes = solveLightsOutGF2(cwGame.board, crossWrap10, { includeNullspaceBasis: false });
    expect(cwRes.solvable).toBe(true);
    expect(cwRes.nullity).toBe(16);
    expect(cwRes.nullspaceBasis).toEqual([]);
    expect(isBoardSolved(applySolution(cwGame.board, cwRes.optimalSolution!, crossWrap10))).toBe(
      true,
    );

    // 10x10 toroidal diagonal (nullity 16, exact via checkerboard split)
    const diagWrap10: TotemBoardConfig = { rows: 10, cols: 10, topology: "diagonal", wrap: true };
    const dwGame = createRandomGame({
      preset: "custom",
      customRows: 10,
      customCols: 10,
      topology: "diagonal",
      wrap: true,
      seed: 902,
    });
    const dwRes = solveLightsOutGF2(dwGame.board, diagWrap10);
    expect(dwRes.solvable).toBe(true);
    expect(dwRes.nullity).toBe(16);
    expect(isBoardSolved(applySolution(dwGame.board, dwRes.optimalSolution!, diagWrap10))).toBe(
      true,
    );

    // 14x14 flat burst (nullity 27, exact via Kronecker Gale-Berlekamp)
    const burst14: TotemBoardConfig = { rows: 14, cols: 14, topology: "burst", wrap: false };
    const secret14 = Array.from<number>({ length: 196 }).fill(0);
    for (const idx of [0, 15, 73, 120, 195]) secret14[idx] = 1;
    const b14 = applySolution(Array.from<number>({ length: 196 }).fill(0), secret14, burst14);
    const b14Res = solveLightsOutGF2(b14, burst14);
    expect(b14Res.solvable).toBe(true);
    expect(b14Res.nullity).toBe(27);
    expect(b14Res.optimalMoves).toBeLessThanOrEqual(5);
    expect(isBoardSolved(applySolution(b14, b14Res.optimalSolution!, burst14))).toBe(true);

    // 15x15 toroidal burst (nullity 56, valid solution via Kronecker coset descent)
    const burstWrap15: TotemBoardConfig = { rows: 15, cols: 15, topology: "burst", wrap: true };
    const bw15 = createRandomGame({
      preset: "custom",
      customRows: 15,
      customCols: 15,
      topology: "burst",
      wrap: true,
      seed: 903,
    });
    const bw15Res = solveLightsOutGF2(bw15.board, burstWrap15);
    expect(bw15Res.solvable).toBe(true);
    expect(bw15Res.nullity).toBe(56);
    expect(isBoardSolved(applySolution(bw15.board, bw15Res.optimalSolution!, burstWrap15))).toBe(
      true,
    );
  });

  it("matches naive GF(2) reference on rectangular transposed burst paths", () => {
    const cases: Array<{ rows: number; cols: number; wrap: boolean; seed: number }> = [
      // fC.nullity === 0, fR.nullity === 1 (independent columns via transpose)
      { rows: 5, cols: 3, wrap: false, seed: 301 },
      // fR.nullity === 1, fC.nullity === 1 with kR < kC (Gale-Berlekamp transpose branch)
      { rows: 5, cols: 8, wrap: false, seed: 302 },
    ];
    for (const { rows, cols, wrap, seed } of cases) {
      const config: TotemBoardConfig = { rows, cols, topology: "burst", wrap };
      const game = createRandomGame({
        preset: "custom",
        customRows: rows,
        customCols: cols,
        topology: "burst",
        wrap,
        seed,
      });
      const ref = referenceSolveGF2(game.board, config);
      const fast = solveLightsOutGF2(game.board, config, { includeNullspaceBasis: true });
      expect(fast.solvable).toBe(ref.solvable);
      expect(fast.rank).toBe(ref.rank);
      expect(fast.nullity).toBe(ref.nullity);
      expect(fast.optimalMoves).toBe(ref.optimalMoves);
      expect(isBoardSolved(applySolution(game.board, fast.optimalSolution!, config))).toBe(true);
      expect(fast.nullspaceBasis).toHaveLength(fast.nullity);
    }
  });

  it("solves large 12x12 and 16x16 boards synchronously", () => {
    const state12 = createRandomGame({
      preset: "custom",
      customRows: 12,
      customCols: 12,
      seed: 42,
    });
    expect(state12.parMoves).toBeGreaterThan(0);
    const res12 = solveLightsOutGF2(state12.board, state12.config);
    expect(res12.solvable).toBe(true);
    expect(res12.optimalSolution).not.toBeNull();
    expect(
      isBoardSolved(applySolution(state12.board, res12.optimalSolution!, state12.config)),
    ).toBe(true);

    const state16 = createRandomGame({
      preset: "custom",
      customRows: 16,
      customCols: 16,
      seed: 77,
    });
    expect(state16.parMoves).toBeGreaterThan(0);
    const res16 = solveLightsOutGF2(state16.board, state16.config);
    expect(res16.solvable).toBe(true);
    expect(
      isBoardSolved(applySolution(state16.board, res16.optimalSolution!, state16.config)),
    ).toBe(true);
  });
});
