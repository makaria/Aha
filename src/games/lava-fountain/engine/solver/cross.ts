import type { SolverResult } from "../types";
import {
  copyBitSlice,
  extractBitSlice,
  lastWordMask,
  lruGet,
  lruSet,
  packBoardRows,
  rrefBitMatrix,
  solveBitMatrix,
  unpackBasis,
  unsolvableResult,
  writeRowWords,
} from "./bitvec";
import { MAX_EXACT_NULLITY, optimizePackedSolution, reduceBasisHamming } from "./optimize";
import type { CrossFlatFactorization, CrossWrapFactorization } from "./types";

const crossFlatCache = new Map<string, CrossFlatFactorization>();
const crossWrapCache = new Map<string, CrossWrapFactorization>();

function apply1DFlatWords(
  src: Uint32Array,
  srcOff: number,
  dst: Uint32Array,
  dstOff: number,
  rowWords: number,
  lastRowMask: number,
): void {
  for (let w = 0; w < rowWords; w++) {
    const cur = src[srcOff + w];
    const left = (cur << 1) | (w > 0 ? src[srcOff + w - 1] >>> 31 : 0);
    const right = (cur >>> 1) | (w + 1 < rowWords ? src[srcOff + w + 1] << 31 : 0);
    dst[dstOff + w] = cur ^ left ^ right;
  }
  dst[dstOff + rowWords - 1] &= lastRowMask;
}

function apply1DWrapWords(
  src: Uint32Array,
  srcOff: number,
  dst: Uint32Array,
  dstOff: number,
  cols: number,
  rowWords: number,
  lastRowMask: number,
): void {
  if (cols === 2) {
    dst[dstOff] = src[srcOff] ^ ((src[srcOff] << 1) & 3) ^ (src[srcOff] >>> 1);
    return;
  }
  const highBit = (src[srcOff + ((cols - 1) >>> 5)] >>> ((cols - 1) & 31)) & 1;
  const lowBit = src[srcOff] & 1;
  for (let w = 0; w < rowWords; w++) {
    const cur = src[srcOff + w];
    const left = (cur << 1) | (w > 0 ? src[srcOff + w - 1] >>> 31 : highBit);
    const right = (cur >>> 1) | (w + 1 < rowWords ? src[srcOff + w + 1] << 31 : 0);
    dst[dstOff + w] = cur ^ left ^ right;
  }
  dst[dstOff + rowWords - 1] &= lastRowMask;
  if (lowBit) {
    dst[dstOff + ((cols - 1) >>> 5)] ^= 1 << ((cols - 1) & 31);
  }
}

// ============================================================================
// Classic Cross Flat — C x C Boundary Reduction
// ============================================================================

function getCrossFlatFactorization(rows: number, cols: number): CrossFlatFactorization {
  const key = `${rows}x${cols}`;
  const cached = lruGet(crossFlatCache, key);
  if (cached) return cached;

  const n = rows * cols;
  const words = (n + 31) >>> 5;
  const rowWords = (cols + 31) >>> 5;
  const lastRowMask = lastWordMask(cols);

  const M = new Uint32Array(cols * rowWords);
  const prev = new Uint32Array(rowWords);
  const cur = new Uint32Array(rowWords);
  const next = new Uint32Array(rowWords);

  for (let j = 0; j < cols; j++) {
    prev.fill(0);
    cur.fill(0);
    cur[j >>> 5] = 1 << (j & 31);
    for (let r = 0; r < rows - 1; r++) {
      apply1DFlatWords(cur, 0, next, 0, rowWords, lastRowMask);
      for (let w = 0; w < rowWords; w++) next[w] ^= prev[w];
      prev.set(cur);
      cur.set(next);
    }
    apply1DFlatWords(cur, 0, next, 0, rowWords, lastRowMask);
    for (let w = 0; w < rowWords; w++) next[w] ^= prev[w];

    const jw = j >>> 5;
    const jm = 1 << (j & 31);
    for (let bit = 0; bit < cols; bit++) {
      if ((next[bit >>> 5] & (1 << (bit & 31))) !== 0) {
        M[bit * rowWords + jw] |= jm;
      }
    }
  }

  const rref = rrefBitMatrix(M, cols);
  const nullity = rref.nullity;
  const rank = n - nullity;

  const nullBasisPacked = new Uint32Array(nullity * words);
  for (let bi = 0; bi < nullity; bi++) {
    const bOff = bi * words;
    prev.fill(0);
    cur.set(rref.nullBasis.subarray(bi * rowWords, (bi + 1) * rowWords));
    for (let r = 0; r < rows; r++) {
      writeRowWords(nullBasisPacked, bOff, cur, 0, r, cols, rowWords);
      if (r + 1 < rows) {
        apply1DFlatWords(cur, 0, next, 0, rowWords, lastRowMask);
        for (let w = 0; w < rowWords; w++) next[w] ^= prev[w];
        prev.set(cur);
        cur.set(next);
      }
    }
  }

  const reducedBasisPacked =
    nullity > MAX_EXACT_NULLITY
      ? reduceBasisHamming(nullBasisPacked, nullity, words)
      : nullBasisPacked;

  const fact: CrossFlatFactorization = {
    rows,
    cols,
    rowWords,
    lastRowMask,
    n,
    words,
    rank,
    nullity,
    rref,
    nullBasisPacked,
    reducedBasisPacked,
    unpackedBasis: null,
  };
  lruSet(crossFlatCache, key, fact);
  return fact;
}

export function solveCrossFlat(
  board: readonly number[],
  rows: number,
  cols: number,
  includeNullspaceBasis: boolean,
): SolverResult {
  const fact = getCrossFlatFactorization(rows, cols);
  const {
    n,
    words,
    rowWords,
    lastRowMask,
    rank,
    nullity,
    rref,
    nullBasisPacked,
    reducedBasisPacked,
  } = fact;

  const bRows = packBoardRows(board, rows, cols);
  const prev = new Uint32Array(rowWords);
  const cur = new Uint32Array(rowWords);
  const lit = new Uint32Array(rowWords);

  for (let r = 0; r < rows; r++) {
    const bOff = r * rowWords;
    apply1DFlatWords(cur, 0, lit, 0, rowWords, lastRowMask);
    for (let w = 0; w < rowWords; w++) lit[w] ^= bRows[bOff + w] ^ prev[w];
    if (r + 1 < rows) {
      prev.set(cur);
      cur.set(lit);
    }
  }

  const x0Top = solveBitMatrix(rref, lit);
  if (x0Top === null) return unsolvableResult(rank, nullity);

  const x0 = new Uint32Array(words);
  prev.fill(0);
  cur.set(x0Top);
  for (let r = 0; r < rows; r++) {
    writeRowWords(x0, 0, cur, 0, r, cols, rowWords);
    if (r + 1 < rows) {
      const bOff = r * rowWords;
      apply1DFlatWords(cur, 0, lit, 0, rowWords, lastRowMask);
      for (let w = 0; w < rowWords; w++) lit[w] ^= bRows[bOff + w] ^ prev[w];
      prev.set(cur);
      cur.set(lit);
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

// ============================================================================
// Toroidal Cross — 2-Row Boundary Reduction (2C x 2C)
// ============================================================================

function getCrossWrapFactorization(rows: number, cols: number): CrossWrapFactorization {
  const key = `${rows}x${cols}`;
  const cached = lruGet(crossWrapCache, key);
  if (cached) return cached;

  const n = rows * cols;
  const words = (n + 31) >>> 5;
  const rowWords = (cols + 31) >>> 5;
  const lastRowMask = lastWordMask(cols);
  const isTwoRows = rows === 2;
  const m = isTwoRows ? cols : 2 * cols;
  const mWords = (m + 31) >>> 5;

  const M = new Uint32Array(m * mWords);
  const x0 = new Uint32Array(rowWords);
  const xLast = new Uint32Array(rowWords);
  const prev = new Uint32Array(rowWords);
  const cur = new Uint32Array(rowWords);
  const next = new Uint32Array(rowWords);
  const tmp = new Uint32Array(rowWords);

  if (isTwoRows) {
    for (let j = 0; j < cols; j++) {
      x0.fill(0);
      x0[j >>> 5] = 1 << (j & 31);
      apply1DWrapWords(x0, 0, tmp, 0, cols, rowWords, lastRowMask);
      apply1DWrapWords(tmp, 0, next, 0, cols, rowWords, lastRowMask);
      for (let w = 0; w < rowWords; w++) next[w] ^= x0[w];
      const jw = j >>> 5;
      const jm = 1 << (j & 31);
      for (let bit = 0; bit < cols; bit++) {
        if ((next[bit >>> 5] & (1 << (bit & 31))) !== 0) {
          M[bit * mWords + jw] |= jm;
        }
      }
    }
  } else {
    for (let j = 0; j < m; j++) {
      x0.fill(0);
      xLast.fill(0);
      if (j < cols) x0[j >>> 5] = 1 << (j & 31);
      else xLast[(j - cols) >>> 5] = 1 << ((j - cols) & 31);

      prev.set(xLast);
      cur.set(x0);
      for (let r = 0; r < rows - 1; r++) {
        apply1DWrapWords(cur, 0, next, 0, cols, rowWords, lastRowMask);
        for (let w = 0; w < rowWords; w++) next[w] ^= prev[w];
        prev.set(cur);
        cur.set(next);
      }
      apply1DWrapWords(xLast, 0, tmp, 0, cols, rowWords, lastRowMask);
      const jw = j >>> 5;
      const jm = 1 << (j & 31);
      for (let bit = 0; bit < cols; bit++) {
        const bw = bit >>> 5;
        const bm = 1 << (bit & 31);
        if (((cur[bw] ^ xLast[bw]) & bm) !== 0) {
          M[bit * mWords + jw] |= jm;
        }
        if (((tmp[bw] ^ prev[bw] ^ x0[bw]) & bm) !== 0) {
          M[(cols + bit) * mWords + jw] |= jm;
        }
      }
    }
  }

  const rref = rrefBitMatrix(M, m);
  const nullity = rref.nullity;
  const rank = n - nullity;

  const nullBasisPacked = new Uint32Array(nullity * words);
  for (let bi = 0; bi < nullity; bi++) {
    const boundaryVec = rref.nullBasis.subarray(bi * mWords, (bi + 1) * mWords);
    extractBitSlice(boundaryVec, 0, cols, x0);
    if (isTwoRows) {
      apply1DWrapWords(x0, 0, xLast, 0, cols, rowWords, lastRowMask);
    } else {
      extractBitSlice(boundaryVec, cols, cols, xLast);
    }

    const bOff = bi * words;
    prev.set(xLast);
    cur.set(x0);
    for (let r = 0; r < rows; r++) {
      writeRowWords(nullBasisPacked, bOff, cur, 0, r, cols, rowWords);
      if (r + 1 < rows) {
        if (isTwoRows) {
          next.set(xLast);
        } else {
          apply1DWrapWords(cur, 0, next, 0, cols, rowWords, lastRowMask);
          for (let w = 0; w < rowWords; w++) next[w] ^= prev[w];
        }
        prev.set(cur);
        cur.set(next);
      }
    }
  }

  const reducedBasisPacked =
    nullity > MAX_EXACT_NULLITY
      ? reduceBasisHamming(nullBasisPacked, nullity, words)
      : nullBasisPacked;

  const fact: CrossWrapFactorization = {
    rows,
    cols,
    rowWords,
    lastRowMask,
    mWords,
    n,
    words,
    isTwoRows,
    rank,
    nullity,
    rref,
    nullBasisPacked,
    reducedBasisPacked,
    unpackedBasis: null,
  };
  lruSet(crossWrapCache, key, fact);
  return fact;
}

export function solveCrossWrap(
  board: readonly number[],
  rows: number,
  cols: number,
  includeNullspaceBasis: boolean,
): SolverResult {
  const fact = getCrossWrapFactorization(rows, cols);
  const {
    n,
    words,
    rowWords,
    lastRowMask,
    mWords,
    isTwoRows,
    rank,
    nullity,
    rref,
    nullBasisPacked,
    reducedBasisPacked,
  } = fact;

  const bRows = packBoardRows(board, rows, cols);
  const rhs = new Uint32Array(mWords);
  const prev = new Uint32Array(rowWords);
  const cur = new Uint32Array(rowWords);
  const next = new Uint32Array(rowWords);

  if (isTwoRows) {
    apply1DWrapWords(bRows, 0, rhs, 0, cols, rowWords, lastRowMask);
    for (let w = 0; w < rowWords; w++) rhs[w] ^= bRows[rowWords + w];
  } else {
    for (let r = 0; r < rows - 1; r++) {
      const bOff = r * rowWords;
      apply1DWrapWords(cur, 0, next, 0, cols, rowWords, lastRowMask);
      for (let w = 0; w < rowWords; w++) next[w] ^= bRows[bOff + w] ^ prev[w];
      prev.set(cur);
      cur.set(next);
    }
    copyBitSlice(cur, cols, rhs, 0);
    const lastOff = (rows - 1) * rowWords;
    for (let w = 0; w < rowWords; w++) next[w] = bRows[lastOff + w] ^ prev[w];
    copyBitSlice(next, cols, rhs, cols);
  }

  const boundary0 = solveBitMatrix(rref, rhs);
  if (boundary0 === null) return unsolvableResult(rank, nullity);

  const x0Top = new Uint32Array(rowWords);
  const x0Last = new Uint32Array(rowWords);
  extractBitSlice(boundary0, 0, cols, x0Top);
  if (isTwoRows) {
    apply1DWrapWords(x0Top, 0, x0Last, 0, cols, rowWords, lastRowMask);
    for (let w = 0; w < rowWords; w++) x0Last[w] ^= bRows[w];
  } else {
    extractBitSlice(boundary0, cols, cols, x0Last);
  }

  const x0 = new Uint32Array(words);
  prev.set(x0Last);
  cur.set(x0Top);
  for (let r = 0; r < rows; r++) {
    writeRowWords(x0, 0, cur, 0, r, cols, rowWords);
    if (r + 1 < rows) {
      if (isTwoRows) {
        next.set(x0Last);
      } else {
        const bOff = r * rowWords;
        apply1DWrapWords(cur, 0, next, 0, cols, rowWords, lastRowMask);
        for (let w = 0; w < rowWords; w++) next[w] ^= bRows[bOff + w] ^ prev[w];
      }
      prev.set(cur);
      cur.set(next);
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

export function clearCrossCaches(): void {
  crossFlatCache.clear();
  crossWrapCache.clear();
}
