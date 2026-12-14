import { forEachAffectedIndex } from "../topology";
import type { SolverResult, TotemBoardConfig } from "../types";
import { configKey, lruGet, lruSet, unsolvableResult } from "./bitvec";
import { buildGeneralFactorizationFromAdjacency, solveWithGeneralFactorization } from "./general";
import { MAX_RETURNED_OPTIMAL_SOLUTIONS } from "./optimize";
import type { DiagonalComponent, DiagonalFactorization } from "./types";

const diagonalCache = new Map<string, DiagonalFactorization>();

function buildDiagonalComponent(cells: number[], config: TotemBoardConfig): DiagonalComponent {
  const nTotal = config.rows * config.cols;
  const localIdx = new Int16Array(nTotal).fill(-1);
  for (let i = 0; i < cells.length; i++) localIdx[cells[i]] = i;

  const fact = buildGeneralFactorizationFromAdjacency(cells.length, (A, words) => {
    for (let c = 0; c < cells.length; c++) {
      const globalC = cells[c];
      const w = c >>> 5;
      const m = 1 << (c & 31);
      forEachAffectedIndex(globalC, config, (globalR) => {
        const lr = localIdx[globalR];
        if (lr !== -1) A[lr * words + w] |= m;
      });
    }
  });

  return {
    cells: Uint16Array.from(cells),
    fact,
  };
}

function getDiagonalFactorization(config: TotemBoardConfig): DiagonalFactorization {
  const key = configKey(config);
  const cached = lruGet(diagonalCache, key);
  if (cached) return cached;

  const { rows, cols } = config;
  const evenCells: number[] = [];
  const oddCells: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (((r + c) & 1) === 0) evenCells.push(idx);
      else oddCells.push(idx);
    }
  }

  const even = buildDiagonalComponent(evenCells, config);
  const odd = buildDiagonalComponent(oddCells, config);
  const fact: DiagonalFactorization = {
    n: rows * cols,
    even,
    odd,
    rank: even.fact.rank + odd.fact.rank,
    nullity: even.fact.nullity + odd.fact.nullity,
    unpackedBasis: null,
  };
  lruSet(diagonalCache, key, fact);
  return fact;
}

function liftComponentVector(vec: readonly number[], cells: Uint16Array, nTotal: number): number[] {
  const out = Array.from<number>({ length: nTotal }).fill(0);
  for (let i = 0; i < cells.length; i++) {
    if (vec[i]) out[cells[i]] = 1;
  }
  return out;
}

function solveComponent(
  board: readonly number[],
  component: DiagonalComponent,
  includeNullspaceBasis: boolean,
): SolverResult {
  const bPacked = new Uint32Array(component.fact.words);
  for (let i = 0; i < component.cells.length; i++) {
    if (board[component.cells[i]]) bPacked[i >>> 5] |= 1 << (i & 31);
  }
  return solveWithGeneralFactorization(bPacked, component.fact, includeNullspaceBasis);
}

export function solveDiagonalCheckerboard(
  board: readonly number[],
  config: TotemBoardConfig,
  includeNullspaceBasis: boolean,
): SolverResult {
  const fact = getDiagonalFactorization(config);
  const { n, even, odd, rank, nullity } = fact;

  const resEven = solveComponent(board, even, includeNullspaceBasis);
  if (!resEven.solvable) return unsolvableResult(rank, nullity);

  const resOdd = solveComponent(board, odd, includeNullspaceBasis);
  if (!resOdd.solvable) return unsolvableResult(rank, nullity);

  const optimalSolutions: number[][] = [];
  for (const sE of resEven.optimalSolutions) {
    for (const sO of resOdd.optimalSolutions) {
      const merged = Array.from<number>({ length: n }).fill(0);
      for (let i = 0; i < even.cells.length; i++) {
        if (sE[i]) merged[even.cells[i]] = 1;
      }
      for (let i = 0; i < odd.cells.length; i++) {
        if (sO[i]) merged[odd.cells[i]] = 1;
      }
      optimalSolutions.push(merged);
      if (optimalSolutions.length >= MAX_RETURNED_OPTIMAL_SOLUTIONS) break;
    }
    if (optimalSolutions.length >= MAX_RETURNED_OPTIMAL_SOLUTIONS) break;
  }

  let nullspaceBasis: number[][] = [];
  if (includeNullspaceBasis) {
    if (!fact.unpackedBasis) {
      const lifted: number[][] = [];
      for (const v of resEven.nullspaceBasis) lifted.push(liftComponentVector(v, even.cells, n));
      for (const v of resOdd.nullspaceBasis) lifted.push(liftComponentVector(v, odd.cells, n));
      fact.unpackedBasis = lifted;
    }
    nullspaceBasis = fact.unpackedBasis;
  }

  return {
    solvable: true,
    rank,
    nullity,
    optimalMoves: resEven.optimalMoves + resOdd.optimalMoves,
    optimalSolution: optimalSolutions[0] ?? null,
    optimalSolutions,
    nullspaceBasis,
  };
}

export function clearDiagonalCache(): void {
  diagonalCache.clear();
}
