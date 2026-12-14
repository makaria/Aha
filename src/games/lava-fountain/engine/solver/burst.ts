import type { SolverResult } from "../types";
import {
  buildCosetMasks,
  dotParity,
  lruGet,
  lruSet,
  packBoardRows,
  popcount32,
  rrefBitMatrix,
  transposeBitMatrix,
  unpackRowMatrix,
  unsolvableResult,
  vectorWeight,
} from "./bitvec";
import { MAX_RETURNED_OPTIMAL_SOLUTIONS } from "./optimize";
import type { BitMatrixRref, BurstFactorization } from "./types";

const burstCache = new Map<string, BurstFactorization>();

function factor1DTridiag(k: number, wrap: boolean): BitMatrixRref {
  const words = (k + 31) >>> 5;
  const A = new Uint32Array(k * words);
  const effectiveWrap = wrap && k > 2;

  const setBit = (row: number, col: number) => {
    A[row * words + (col >>> 5)] |= 1 << (col & 31);
  };

  for (let i = 0; i < k; i++) {
    setBit(i, i);
    if (effectiveWrap) {
      setBit(i, (i - 1 + k) % k);
      setBit(i, (i + 1) % k);
    } else {
      if (i > 0) setBit(i, i - 1);
      if (i + 1 < k) setBit(i, i + 1);
    }
  }

  return rrefBitMatrix(A, k);
}

function getBurstFactorization(rows: number, cols: number, wrap: boolean): BurstFactorization {
  const key = `${rows}x${cols}:${wrap ? 1 : 0}`;
  const cached = lruGet(burstCache, key);
  if (cached) return cached;

  const fR = factor1DTridiag(rows, wrap);
  const fC = factor1DTridiag(cols, wrap);
  const n = rows * cols;
  const rank = fR.rank * fC.rank;
  const nullity = n - rank;

  const fact: BurstFactorization = {
    rows,
    cols,
    rowWords: fR.words,
    colWords: fC.words,
    n,
    fR,
    fC,
    rank,
    nullity,
    unpackedBasis: null,
  };
  lruSet(burstCache, key, fact);
  return fact;
}

function buildBurstNullspaceBasis(fact: BurstFactorization): number[][] {
  if (fact.unpackedBasis) return fact.unpackedBasis;
  const { rows, cols, rowWords, colWords, n, fR, fC } = fact;
  const basis: number[][] = [];

  // Type 1: e_r ⊗ uC (rows * fC.nullity vectors)
  for (let r = 0; r < rows; r++) {
    const base = r * cols;
    for (let bc = 0; bc < fC.nullity; bc++) {
      const cOff = bc * colWords;
      const vec = Array.from<number>({ length: n }).fill(0);
      for (let c = 0; c < cols; c++) {
        if ((fC.nullBasis[cOff + (c >>> 5)] & (1 << (c & 31))) !== 0) vec[base + c] = 1;
      }
      basis.push(vec);
    }
  }

  // Type 2: uR ⊗ e_c for pivot columns c of T_C (fR.nullity * fC.rank vectors)
  for (let i = 0; i < fC.rank; i++) {
    const c = fC.pivotCols[i];
    for (let br = 0; br < fR.nullity; br++) {
      const rOff = br * rowWords;
      const vec = Array.from<number>({ length: n }).fill(0);
      for (let r = 0; r < rows; r++) {
        if ((fR.nullBasis[rOff + (r >>> 5)] & (1 << (r & 31))) !== 0) vec[r * cols + c] = 1;
      }
      basis.push(vec);
    }
  }

  fact.unpackedBasis = basis;
  return basis;
}

function optimizeIndependentRows(
  X: Uint32Array,
  rows: number,
  colWords: number,
  colNullBasis: Uint32Array,
  colNullity: number,
): { optimalMoves: number; matrices: Uint32Array[] } {
  const colChoices = buildCosetMasks(colNullBasis, colNullity, colWords);
  const numChoices = 1 << colNullity;
  let totalWt = 0;
  const tiedChoiceIndices: number[][] = [];

  for (let r = 0; r < rows; r++) {
    const rOff = r * colWords;
    let bestW = Infinity;
    const opts: number[] = [];
    for (let m = 0; m < numChoices; m++) {
      const cOff = m * colWords;
      let w = 0;
      for (let word = 0; word < colWords; word++) {
        w += popcount32(X[rOff + word] ^ colChoices[cOff + word]);
      }
      if (w < bestW) {
        bestW = w;
        opts.length = 0;
        opts.push(m);
      } else if (w === bestW) {
        opts.push(m);
      }
    }
    totalWt += bestW;
    tiedChoiceIndices.push(opts);
  }

  const matrices: Uint32Array[] = [];
  const curMat = new Uint32Array(rows * colWords);
  function collectCombos(r: number) {
    if (matrices.length >= MAX_RETURNED_OPTIMAL_SOLUTIONS) return;
    if (r === rows) {
      matrices.push(new Uint32Array(curMat));
      return;
    }
    const rOff = r * colWords;
    for (const m of tiedChoiceIndices[r]) {
      const cOff = m * colWords;
      for (let word = 0; word < colWords; word++) {
        curMat[rOff + word] = X[rOff + word] ^ colChoices[cOff + word];
      }
      collectCombos(r + 1);
      if (matrices.length >= MAX_RETURNED_OPTIMAL_SOLUTIONS) return;
    }
  }
  collectCombos(0);

  return { optimalMoves: totalWt, matrices };
}

/**
 * Exact Gale-Berlekamp decoupling for `fR.nullity === 1 && fC.nullity === 1`
 * when `min(kR, kC) <= 17`. Always enumerates along the smaller active
 * dimension (`kC <= kR`), transposing first when `kR < kC`.
 */
function solveGaleBerlekampCoupled(
  X: Uint32Array,
  rows: number,
  cols: number,
  vR: Uint32Array,
  vC: Uint32Array,
): { optimalMoves: number; optimalSolutions: number[][] } {
  const rowWords0 = (rows + 31) >>> 5;
  const colWords0 = (cols + 31) >>> 5;
  const kR0 = vectorWeight(vR, 0, rowWords0);
  const kC0 = vectorWeight(vC, 0, colWords0);
  const transposed = kR0 < kC0;

  const rCount = transposed ? cols : rows;
  const cCount = transposed ? rows : cols;
  const cWords = transposed ? rowWords0 : colWords0;
  const rowNull = transposed ? vC : vR;
  const colNull = transposed ? vR : vC;
  const work = transposed ? transposeBitMatrix(X, rows, cols) : new Uint32Array(X);

  const isActiveRow = (r: number) => (rowNull[r >>> 5] & (1 << (r & 31))) !== 0;
  const isActiveCol = (c: number) => (colNull[c >>> 5] & (1 << (c & 31))) !== 0;

  let indepWeight = 0;

  // 1. Optimize rows where rowNull[r] === 0
  for (let r = 0; r < rCount; r++) {
    if (!isActiveRow(r)) {
      const rOff = r * cWords;
      let w0 = 0;
      let w1 = 0;
      for (let word = 0; word < cWords; word++) {
        w0 += popcount32(work[rOff + word]);
        w1 += popcount32(work[rOff + word] ^ colNull[word]);
      }
      if (w1 < w0) {
        for (let word = 0; word < cWords; word++) work[rOff + word] ^= colNull[word];
        indepWeight += w1;
      } else {
        indepWeight += w0;
      }
    }
  }

  // 2. Optimize cols where colNull[c] === 0 over active (rowNull[r] !== 0) rows
  for (let c = 0; c < cCount; c++) {
    if (!isActiveCol(c)) {
      const cw = c >>> 5;
      const cm = 1 << (c & 31);
      let w0 = 0;
      let w1 = 0;
      for (let r = 0; r < rCount; r++) {
        if (isActiveRow(r)) {
          if ((work[r * cWords + cw] & cm) !== 0) w0++;
          else w1++;
        }
      }
      if (w1 < w0) {
        for (let r = 0; r < rCount; r++) {
          if (isActiveRow(r)) work[r * cWords + cw] ^= cm;
        }
        indepWeight += w1;
      } else {
        indepWeight += w0;
      }
    }
  }

  // 3. Coupled activeRows x activeCols submatrix (with kC <= kR <= 17 guaranteed)
  const activeRows: number[] = [];
  const activeCols: number[] = [];
  for (let r = 0; r < rCount; r++) if (isActiveRow(r)) activeRows.push(r);
  for (let c = 0; c < cCount; c++) if (isActiveCol(c)) activeCols.push(c);

  const kR = activeRows.length;
  const kC = activeCols.length;
  const sub = new Uint32Array(kR);
  for (let i = 0; i < kR; i++) {
    let bits = 0;
    const rOff = activeRows[i] * cWords;
    for (let j = 0; j < kC; j++) {
      const c = activeCols[j];
      if ((work[rOff + (c >>> 5)] & (1 << (c & 31))) !== 0) bits |= 1 << j;
    }
    sub[i] = bits;
  }

  let bestSubWeight = Infinity;
  const bestFlips: number[] = [];
  const combos = kC > 1 ? 1 << (kC - 1) : 1; // Fix bit 0 = 0 by global complement symmetry
  for (let cm = 0; cm < combos; cm++) {
    let wt = 0;
    for (let i = 0; i < kR; i++) {
      const w = popcount32(sub[i] ^ cm);
      wt += w < kC - w ? w : kC - w;
    }
    if (wt < bestSubWeight) {
      bestSubWeight = wt;
      bestFlips.length = 0;
      bestFlips.push(cm);
    } else if (wt === bestSubWeight && bestFlips.length < MAX_RETURNED_OPTIMAL_SOLUTIONS) {
      bestFlips.push(cm);
    }
  }

  const optimalSolutions: number[][] = [];
  for (const cm of bestFlips) {
    const cand = new Uint32Array(work);
    for (let j = 0; j < kC; j++) {
      if ((cm & (1 << j)) !== 0) {
        const c = activeCols[j];
        const cw = c >>> 5;
        const cbit = 1 << (c & 31);
        for (const r of activeRows) cand[r * cWords + cw] ^= cbit;
      }
    }
    for (const r of activeRows) {
      const rOff = r * cWords;
      let w0 = 0;
      let w1 = 0;
      for (let word = 0; word < cWords; word++) {
        w0 += popcount32(cand[rOff + word]);
        w1 += popcount32(cand[rOff + word] ^ colNull[word]);
      }
      if (w1 < w0) {
        for (let word = 0; word < cWords; word++) cand[rOff + word] ^= colNull[word];
      }
    }
    const oriented = transposed ? transposeBitMatrix(cand, rCount, cCount) : cand;
    optimalSolutions.push(unpackRowMatrix(oriented, rows, cols));
  }

  return { optimalMoves: indepWeight + bestSubWeight, optimalSolutions };
}

function sweepRows(
  mat: Uint32Array,
  rowCount: number,
  wordCount: number,
  choices: Uint32Array,
  numChoices: number,
): boolean {
  let changed = false;
  for (let r = 0; r < rowCount; r++) {
    const rOff = r * wordCount;
    let bestChoice = -1;
    let bestW = vectorWeight(mat, rOff, wordCount);
    for (let m = 1; m < numChoices; m++) {
      const cOff = m * wordCount;
      let w = 0;
      for (let word = 0; word < wordCount; word++) {
        w += popcount32(mat[rOff + word] ^ choices[cOff + word]);
      }
      if (w < bestW) {
        bestW = w;
        bestChoice = m;
      }
    }
    if (bestChoice !== -1) {
      const cOff = bestChoice * wordCount;
      for (let word = 0; word < wordCount; word++) mat[rOff + word] ^= choices[cOff + word];
      changed = true;
    }
  }
  return changed;
}

function descendBurstCosets(
  X: Uint32Array,
  rows: number,
  cols: number,
  fR: BitMatrixRref,
  fC: BitMatrixRref,
): { optimalMoves: number; optimalSolutions: number[][] } {
  const rowWords = fR.words;
  const colWords = fC.words;
  const rChoices = buildCosetMasks(fR.nullBasis, fR.nullity, rowWords);
  const cChoices = buildCosetMasks(fC.nullBasis, fC.nullity, colWords);
  const numR = 1 << fR.nullity;
  const numC = 1 << fC.nullity;

  let cur: Uint32Array = new Uint32Array(X);
  let passes = 0;
  let changed = true;

  while (changed && passes < 16) {
    changed = sweepRows(cur, rows, colWords, cChoices, numC);
    const curT = transposeBitMatrix(cur, rows, cols);
    if (sweepRows(curT, cols, rowWords, rChoices, numR)) {
      cur = transposeBitMatrix(curT, cols, rows);
      changed = true;
    }
    passes++;
  }

  let bestWeight = 0;
  for (let r = 0; r < rows; r++) bestWeight += vectorWeight(cur, r * colWords, colWords);
  return { optimalMoves: bestWeight, optimalSolutions: [unpackRowMatrix(cur, rows, cols)] };
}

export function solveBurstKronecker(
  board: readonly number[],
  rows: number,
  cols: number,
  wrap: boolean,
  includeNullspaceBasis: boolean,
): SolverResult {
  const fact = getBurstFactorization(rows, cols, wrap);
  const { fR, fC, rowWords, colWords, rank, nullity } = fact;
  const B = packBoardRows(board, rows, cols);

  // O(R + C) solvability check: vR^T B = 0 and B vC = 0
  const acc = new Uint32Array(colWords);
  for (let br = 0; br < fR.nullity; br++) {
    acc.fill(0);
    const vROff = br * rowWords;
    for (let r = 0; r < rows; r++) {
      if ((fR.nullBasis[vROff + (r >>> 5)] & (1 << (r & 31))) !== 0) {
        const bOff = r * colWords;
        for (let w = 0; w < colWords; w++) acc[w] ^= B[bOff + w];
      }
    }
    for (let w = 0; w < colWords; w++) {
      if (acc[w] !== 0) return unsolvableResult(rank, nullity);
    }
  }
  for (let bc = 0; bc < fC.nullity; bc++) {
    const vCOff = bc * colWords;
    for (let r = 0; r < rows; r++) {
      if (dotParity(B, r * colWords, fC.nullBasis, vCOff, colWords) !== 0) {
        return unsolvableResult(rank, nullity);
      }
    }
  }

  // Particular solution X = T_R^+ B (T_C^+)^T
  const Y = new Uint32Array(rows * colWords);
  for (let i = 0; i < fR.rank; i++) {
    const uOff = i * rowWords;
    const yOff = fR.pivotCols[i] * colWords;
    for (let r = 0; r < rows; r++) {
      if ((fR.invRows[uOff + (r >>> 5)] & (1 << (r & 31))) !== 0) {
        const bOff = r * colWords;
        for (let w = 0; w < colWords; w++) Y[yOff + w] ^= B[bOff + w];
      }
    }
  }

  const X = new Uint32Array(rows * colWords);
  for (let r = 0; r < rows; r++) {
    const yOff = r * colWords;
    let nonZero = false;
    for (let w = 0; w < colWords; w++) {
      if (Y[yOff + w] !== 0) {
        nonZero = true;
        break;
      }
    }
    if (!nonZero) continue;
    const xOff = r * colWords;
    for (let i = 0; i < fC.rank; i++) {
      if (dotParity(fC.invRows, i * colWords, Y, yOff, colWords) !== 0) {
        const pc = fC.pivotCols[i];
        X[xOff + (pc >>> 5)] |= 1 << (pc & 31);
      }
    }
  }

  const nullspaceBasis = includeNullspaceBasis ? buildBurstNullspaceBasis(fact) : [];

  let optimalMoves: number;
  let optimalSolutions: number[][];

  if (nullity === 0) {
    optimalMoves = 0;
    for (let r = 0; r < rows; r++) optimalMoves += vectorWeight(X, r * colWords, colWords);
    optimalSolutions = [unpackRowMatrix(X, rows, cols)];
  } else if (fR.nullity === 0) {
    const res = optimizeIndependentRows(X, rows, colWords, fC.nullBasis, fC.nullity);
    optimalMoves = res.optimalMoves;
    optimalSolutions = res.matrices.map((mat) => unpackRowMatrix(mat, rows, cols));
  } else if (fC.nullity === 0) {
    const XT = transposeBitMatrix(X, rows, cols);
    const res = optimizeIndependentRows(XT, cols, rowWords, fR.nullBasis, fR.nullity);
    optimalMoves = res.optimalMoves;
    optimalSolutions = res.matrices.map((mat) =>
      unpackRowMatrix(transposeBitMatrix(mat, cols, rows), rows, cols),
    );
  } else if (fR.nullity === 1 && fC.nullity === 1) {
    const kR = vectorWeight(fR.nullBasis, 0, rowWords);
    const kC = vectorWeight(fC.nullBasis, 0, colWords);
    if (Math.min(kR, kC) <= 17) {
      const res = solveGaleBerlekampCoupled(X, rows, cols, fR.nullBasis, fC.nullBasis);
      optimalMoves = res.optimalMoves;
      optimalSolutions = res.optimalSolutions;
    } else {
      const res = descendBurstCosets(X, rows, cols, fR, fC);
      optimalMoves = res.optimalMoves;
      optimalSolutions = res.optimalSolutions;
    }
  } else {
    const res = descendBurstCosets(X, rows, cols, fR, fC);
    optimalMoves = res.optimalMoves;
    optimalSolutions = res.optimalSolutions;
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

export function clearBurstCache(): void {
  burstCache.clear();
}
