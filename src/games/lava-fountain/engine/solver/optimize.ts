import { ctz32, popcount32, unpackBits, vectorWeight } from "./bitvec";
import type { OptimizationResult } from "./types";

export const MAX_EXACT_NULLITY = 16;
export const MAX_RETURNED_OPTIMAL_SOLUTIONS = 16;
const BASIS_REDUCTION_PASSES = 8;

/**
 * Shortens nullspace basis vectors via pairwise XOR so greedy descent on
 * large-nullity boards (`nullity > 16`) escapes high-weight basis artifacts.
 */
export function reduceBasisHamming(
  nullBasisPacked: Uint32Array,
  nullity: number,
  words: number,
): Uint32Array {
  const reduced = new Uint32Array(nullBasisPacked);
  const weights = new Int32Array(nullity);
  for (let i = 0; i < nullity; i++) {
    weights[i] = vectorWeight(reduced, i * words, words);
  }

  for (let pass = 0; pass < BASIS_REDUCTION_PASSES; pass++) {
    let changed = false;
    for (let i = 0; i < nullity; i++) {
      const iOff = i * words;
      for (let j = 0; j < nullity; j++) {
        if (i === j) continue;
        const jOff = j * words;
        let xorWt = 0;
        for (let w = 0; w < words; w++) {
          xorWt += popcount32(reduced[iOff + w] ^ reduced[jOff + w]);
        }
        if (xorWt < weights[i]) {
          for (let w = 0; w < words; w++) reduced[iOff + w] ^= reduced[jOff + w];
          weights[i] = xorWt;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  return reduced;
}

function searchExactOptimal(
  x0: Uint32Array,
  n: number,
  words: number,
  nullity: number,
  nullBasisPacked: Uint32Array,
): OptimizationResult {
  const bestMasks = new Int32Array(MAX_RETURNED_OPTIMAL_SOLUTIONS);
  bestMasks[0] = 0;
  let bestCount = 1;
  let bestWeight = vectorWeight(x0, 0, words);

  const cur = new Uint32Array(x0);
  const totalCombos = 1 << nullity;
  let gray = 0;

  for (let step = 1; step < totalCombos; step++) {
    const bit = ctz32(step);
    gray ^= 1 << bit;
    const bOff = bit * words;
    let wt = 0;
    for (let w = 0; w < words; w++) {
      const v = cur[w] ^ nullBasisPacked[bOff + w];
      cur[w] = v;
      wt += popcount32(v);
    }
    if (wt < bestWeight) {
      bestWeight = wt;
      bestMasks[0] = gray;
      bestCount = 1;
    } else if (wt === bestWeight && bestCount < MAX_RETURNED_OPTIMAL_SOLUTIONS) {
      bestMasks[bestCount++] = gray;
    }
  }

  const optimalSolutions: number[][] = Array.from({ length: bestCount });
  const tmp = new Uint32Array(words);
  for (let s = 0; s < bestCount; s++) {
    tmp.set(x0);
    const mask = bestMasks[s];
    for (let b = 0; b < nullity; b++) {
      if ((mask & (1 << b)) !== 0) {
        const bOff = b * words;
        for (let w = 0; w < words; w++) tmp[w] ^= nullBasisPacked[bOff + w];
      }
    }
    optimalSolutions[s] = unpackBits(tmp, 0, n);
  }

  return { optimalMoves: bestWeight, optimalSolutions };
}

function descendGreedyOptimal(
  x0: Uint32Array,
  n: number,
  words: number,
  nullity: number,
  reducedBasisPacked: Uint32Array,
): OptimizationResult {
  const cur = new Uint32Array(x0);
  let bestWeight = vectorWeight(cur, 0, words);

  let improved = true;
  while (improved) {
    improved = false;
    for (let b = 0; b < nullity; b++) {
      const bOff = b * words;
      let wt = 0;
      for (let w = 0; w < words; w++) wt += popcount32(cur[w] ^ reducedBasisPacked[bOff + w]);
      if (wt < bestWeight) {
        for (let w = 0; w < words; w++) cur[w] ^= reducedBasisPacked[bOff + w];
        bestWeight = wt;
        improved = true;
      }
    }
    if (improved) continue;

    outer: for (let b1 = 0; b1 < nullity; b1++) {
      const o1 = b1 * words;
      for (let b2 = b1 + 1; b2 < nullity; b2++) {
        const o2 = b2 * words;
        let wt = 0;
        for (let w = 0; w < words; w++) {
          wt += popcount32(cur[w] ^ reducedBasisPacked[o1 + w] ^ reducedBasisPacked[o2 + w]);
        }
        if (wt < bestWeight) {
          for (let w = 0; w < words; w++) {
            cur[w] ^= reducedBasisPacked[o1 + w] ^ reducedBasisPacked[o2 + w];
          }
          bestWeight = wt;
          improved = true;
          break outer;
        }
      }
    }
  }

  return { optimalMoves: bestWeight, optimalSolutions: [unpackBits(cur, 0, n)] };
}

/**
 * Shared bit-packed optimizer for any particular solution `x0` + `nullBasisPacked`.
 * Uses Gray-code enumeration for `nullity <= 16` and 1-opt + 2-opt descent on
 * `reducedBasisPacked` for `nullity > 16`.
 */
export function optimizePackedSolution(
  x0: Uint32Array,
  n: number,
  words: number,
  nullity: number,
  nullBasisPacked: Uint32Array,
  reducedBasisPacked: Uint32Array,
): OptimizationResult {
  if (nullity === 0) {
    return {
      optimalMoves: vectorWeight(x0, 0, words),
      optimalSolutions: [unpackBits(x0, 0, n)],
    };
  }
  if (nullity <= MAX_EXACT_NULLITY) {
    return searchExactOptimal(x0, n, words, nullity, nullBasisPacked);
  }
  return descendGreedyOptimal(x0, n, words, nullity, reducedBasisPacked);
}
