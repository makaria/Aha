import type { SolveOptions, SolverResult, TotemBoardConfig } from "../types";
import { packBits } from "./bitvec";
import { clearBurstCache, solveBurstKronecker } from "./burst";
import { clearCrossCaches, solveCrossFlat, solveCrossWrap } from "./cross";
import { clearDiagonalCache, solveDiagonalCheckerboard } from "./diagonal";
import {
  clearGeneralCache,
  getGeneralFactorization,
  solveWithGeneralFactorization,
} from "./general";

export function clearSolverCache(): void {
  clearGeneralCache();
  clearCrossCaches();
  clearBurstCache();
  clearDiagonalCache();
}

/**
 * Solves the Lights Out linear system `A * x = b` over GF(2) using
 * topology-specialized exact reductions (Boundary Reduction for Cross,
 * Kronecker Decomposition + Gale-Berlekamp for Burst, Checkerboard Split for
 * Diagonal, and cached bit-packed RREF + Gray-code fallback).
 */
export function solveLightsOutGF2(
  board: readonly number[],
  config: TotemBoardConfig,
  options?: SolveOptions,
): SolverResult {
  const { rows, cols, topology, wrap } = config;
  const n = rows * cols;
  if (n === 0 || board.length !== n) {
    return {
      solvable: false,
      rank: 0,
      nullity: 0,
      optimalMoves: 0,
      optimalSolution: null,
      optimalSolutions: [],
      nullspaceBasis: [],
    };
  }

  const includeNullspaceBasis = options?.includeNullspaceBasis ?? true;

  if (topology === "cross" && !wrap && rows >= 1 && cols >= 1) {
    return solveCrossFlat(board, rows, cols, includeNullspaceBasis);
  }

  if (topology === "cross" && wrap && rows >= 2 && cols >= 2) {
    return solveCrossWrap(board, rows, cols, includeNullspaceBasis);
  }

  if (topology === "burst" && rows >= 2 && cols >= 2) {
    return solveBurstKronecker(board, rows, cols, wrap, includeNullspaceBasis);
  }

  if (
    topology === "diagonal" &&
    rows >= 2 &&
    cols >= 2 &&
    (!wrap || ((rows & 1) === 0 && (cols & 1) === 0))
  ) {
    return solveDiagonalCheckerboard(board, config, includeNullspaceBasis);
  }

  const fact = getGeneralFactorization(config);
  const bPacked = packBits(board, fact.words);
  return solveWithGeneralFactorization(bPacked, fact, includeNullspaceBasis);
}
