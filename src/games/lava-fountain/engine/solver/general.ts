import { forEachAffectedIndex } from "../topology";
import type { SolverResult, TotemBoardConfig } from "../types";
import {
  configKey,
  dotParity,
  lruGet,
  lruSet,
  swapRowSlice,
  unpackBasis,
  unsolvableResult,
} from "./bitvec";
import { MAX_EXACT_NULLITY, optimizePackedSolution, reduceBasisHamming } from "./optimize";
import type { GeneralFactorization } from "./types";

const generalCache = new Map<string, GeneralFactorization>();

export function buildGeneralFactorizationFromAdjacency(
  n: number,
  fillColumns: (A: Uint32Array, words: number) => void,
): GeneralFactorization {
  const words = (n + 31) >>> 5;
  const A = new Uint32Array(n * words);
  const U = new Uint32Array(n * words);

  for (let i = 0; i < n; i++) {
    U[i * words + (i >>> 5)] = 1 << (i & 31);
  }
  fillColumns(A, words);

  const pivotCols = new Uint16Array(n);
  const isPivotCol = new Uint8Array(n);
  let rank = 0;

  for (let col = 0; col < n && rank < n; col++) {
    const w = col >>> 5;
    const m = 1 << (col & 31);
    let found = -1;
    for (let r = rank; r < n; r++) {
      if ((A[r * words + w] & m) !== 0) {
        found = r;
        break;
      }
    }
    if (found === -1) continue;

    if (found !== rank) {
      swapRowSlice(A, rank, found, w, words);
      swapRowSlice(U, rank, found, 0, words);
    }

    const pOff = rank * words;
    for (let r = 0; r < n; r++) {
      if (r === rank) continue;
      const rOff = r * words;
      if ((A[rOff + w] & m) !== 0) {
        // Row `rank` is zero in all columns < col, so A eliminates from word w.
        for (let k = w; k < words; k++) A[rOff + k] ^= A[pOff + k];
        for (let k = 0; k < words; k++) U[rOff + k] ^= U[pOff + k];
      }
    }

    pivotCols[rank] = col;
    isPivotCol[col] = 1;
    rank++;
  }

  const nullity = n - rank;
  const invPivotRows = U.subarray(0, rank * words);
  const parityChecks = U.subarray(rank * words, n * words);

  const nullBasisPacked = new Uint32Array(nullity * words);
  let bi = 0;
  for (let col = 0; col < n; col++) {
    if (isPivotCol[col]) continue;
    const bOff = bi * words;
    const w = col >>> 5;
    const m = 1 << (col & 31);
    nullBasisPacked[bOff + w] |= m;
    for (let r = 0; r < rank; r++) {
      if ((A[r * words + w] & m) !== 0) {
        const pCol = pivotCols[r];
        nullBasisPacked[bOff + (pCol >>> 5)] |= 1 << (pCol & 31);
      }
    }
    bi++;
  }

  const reducedBasisPacked =
    nullity > MAX_EXACT_NULLITY
      ? reduceBasisHamming(nullBasisPacked, nullity, words)
      : nullBasisPacked;

  return {
    n,
    words,
    rank,
    nullity,
    pivotCols: pivotCols.subarray(0, rank),
    invPivotRows,
    parityChecks,
    nullBasisPacked,
    reducedBasisPacked,
    unpackedBasis: null,
  };
}

export function getGeneralFactorization(config: TotemBoardConfig): GeneralFactorization {
  const key = configKey(config);
  const cached = lruGet(generalCache, key);
  if (cached) return cached;

  const n = config.rows * config.cols;
  const fact = buildGeneralFactorizationFromAdjacency(n, (A, words) => {
    for (let c = 0; c < n; c++) {
      const w = c >>> 5;
      const m = 1 << (c & 31);
      forEachAffectedIndex(c, config, (r) => {
        A[r * words + w] |= m;
      });
    }
  });
  lruSet(generalCache, key, fact);
  return fact;
}

export function solveWithGeneralFactorization(
  bPacked: Uint32Array,
  fact: GeneralFactorization,
  includeNullspaceBasis: boolean,
): SolverResult {
  const {
    n,
    words,
    rank,
    nullity,
    pivotCols,
    invPivotRows,
    parityChecks,
    nullBasisPacked,
    reducedBasisPacked,
  } = fact;

  for (let k = 0; k < nullity; k++) {
    if (dotParity(parityChecks, k * words, bPacked, 0, words) !== 0) {
      return unsolvableResult(rank, nullity);
    }
  }

  const x0 = new Uint32Array(words);
  for (let r = 0; r < rank; r++) {
    if (dotParity(invPivotRows, r * words, bPacked, 0, words) !== 0) {
      const pc = pivotCols[r];
      x0[pc >>> 5] |= 1 << (pc & 31);
    }
  }

  const { optimalMoves, optimalSolutions } = optimizePackedSolution(
    x0,
    n,
    words,
    nullity,
    nullBasisPacked,
    reducedBasisPacked,
  );

  let nullspaceBasis: number[][] = [];
  if (includeNullspaceBasis) {
    if (!fact.unpackedBasis) {
      fact.unpackedBasis = unpackBasis(nullBasisPacked, nullity, words, n);
    }
    nullspaceBasis = fact.unpackedBasis;
  }

  return {
    solvable: true,
    rank,
    nullity,
    optimalMoves,
    optimalSolution: optimalSolutions[0] ?? null,
    optimalSolutions,
    nullspaceBasis,
  };
}

export function clearGeneralCache(): void {
  generalCache.clear();
}
