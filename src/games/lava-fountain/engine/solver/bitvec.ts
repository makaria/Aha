import type { SolverResult, TotemBoardConfig } from "../types";
import type { BitMatrixRref } from "./types";

export const MAX_CACHE_ENTRIES = 16;

export function popcount32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function parity32(x: number): number {
  x ^= x >>> 16;
  x ^= x >>> 8;
  x ^= x >>> 4;
  x ^= x >>> 2;
  x ^= x >>> 1;
  return x & 1;
}

export function ctz32(x: number): number {
  return 31 - Math.clz32(x & -x);
}

export function lastWordMask(bits: number): number {
  return (bits & 31) === 0 ? 0xffffffff : (1 << (bits & 31)) - 1;
}

export function swapRowSlice(
  mat: Uint32Array,
  rowA: number,
  rowB: number,
  startWord: number,
  words: number,
): void {
  const offA = rowA * words;
  const offB = rowB * words;
  for (let k = startWord; k < words; k++) {
    const tmp = mat[offA + k];
    mat[offA + k] = mat[offB + k];
    mat[offB + k] = tmp;
  }
}

export function packBits(bits: readonly number[], words: number): Uint32Array {
  const packed = new Uint32Array(words);
  for (let i = 0; i < bits.length; i++) {
    if (bits[i]) packed[i >>> 5] |= 1 << (i & 31);
  }
  return packed;
}

export function unpackBits(packed: Uint32Array, offset: number, n: number): number[] {
  const out = Array.from<number>({ length: n }).fill(0);
  for (let i = 0; i < n; i++) {
    if ((packed[offset + (i >>> 5)] & (1 << (i & 31))) !== 0) {
      out[i] = 1;
    }
  }
  return out;
}

export function unpackBasis(
  nullBasisPacked: Uint32Array,
  nullity: number,
  words: number,
  n: number,
): number[][] {
  const basis: number[][] = Array.from({ length: nullity });
  for (let b = 0; b < nullity; b++) {
    basis[b] = unpackBits(nullBasisPacked, b * words, n);
  }
  return basis;
}

export function vectorWeight(vec: Uint32Array, offset: number, words: number): number {
  let wt = 0;
  for (let w = 0; w < words; w++) {
    wt += popcount32(vec[offset + w]);
  }
  return wt;
}

export function dotParity(
  a: Uint32Array,
  aOffset: number,
  b: Uint32Array,
  bOffset: number,
  words: number,
): number {
  let acc = 0;
  for (let w = 0; w < words; w++) {
    acc ^= a[aOffset + w] & b[bOffset + w];
  }
  return parity32(acc);
}

export function packBoardRows(board: readonly number[], rows: number, cols: number): Uint32Array {
  const rowWords = (cols + 31) >>> 5;
  const bRows = new Uint32Array(rows * rowWords);
  for (let r = 0; r < rows; r++) {
    const rOff = r * rowWords;
    const base = r * cols;
    for (let c = 0; c < cols; c++) {
      if (board[base + c]) {
        bRows[rOff + (c >>> 5)] |= 1 << (c & 31);
      }
    }
  }
  return bRows;
}

export function unpackRowMatrix(X: Uint32Array, rows: number, cols: number): number[] {
  const rowWords = (cols + 31) >>> 5;
  const out = Array.from<number>({ length: rows * cols }).fill(0);
  for (let r = 0; r < rows; r++) {
    const rOff = r * rowWords;
    const base = r * cols;
    for (let w = 0; w < rowWords; w++) {
      let rem = X[rOff + w];
      const cBase = w * 32;
      while (rem !== 0) {
        const b = ctz32(rem);
        rem &= rem - 1;
        out[base + cBase + b] = 1;
      }
    }
  }
  return out;
}

export function writeRowWords(
  target: Uint32Array,
  targetOffset: number,
  row: Uint32Array,
  rowOffset: number,
  rowIndex: number,
  cols: number,
  rowWords: number,
): void {
  const rowBase = rowIndex * cols;
  for (let w = 0; w < rowWords; w++) {
    let rem = row[rowOffset + w];
    if (rem === 0) continue;
    const baseIdx = rowBase + w * 32;
    while (rem !== 0) {
      const b = ctz32(rem);
      rem &= rem - 1;
      const idx = baseIdx + b;
      target[targetOffset + (idx >>> 5)] |= 1 << (idx & 31);
    }
  }
}

export function transposeBitMatrix(mat: Uint32Array, rows: number, cols: number): Uint32Array {
  const rowWords = (cols + 31) >>> 5;
  const colWords = (rows + 31) >>> 5;
  const out = new Uint32Array(cols * colWords);
  for (let r = 0; r < rows; r++) {
    const rOff = r * rowWords;
    const rw = r >>> 5;
    const rm = 1 << (r & 31);
    for (let w = 0; w < rowWords; w++) {
      let rem = mat[rOff + w];
      const cBase = w * 32;
      while (rem !== 0) {
        const b = ctz32(rem);
        rem &= rem - 1;
        out[(cBase + b) * colWords + rw] |= rm;
      }
    }
  }
  return out;
}

export function extractBitSlice(
  src: Uint32Array,
  bitOffset: number,
  bitLen: number,
  dst: Uint32Array,
): void {
  dst.fill(0);
  for (let i = 0; i < bitLen; i++) {
    const s = bitOffset + i;
    if ((src[s >>> 5] & (1 << (s & 31))) !== 0) {
      dst[i >>> 5] |= 1 << (i & 31);
    }
  }
}

export function copyBitSlice(
  src: Uint32Array,
  bitLen: number,
  dst: Uint32Array,
  dstBitOffset: number,
): void {
  for (let i = 0; i < bitLen; i++) {
    if ((src[i >>> 5] & (1 << (i & 31))) !== 0) {
      const d = dstBitOffset + i;
      dst[d >>> 5] |= 1 << (d & 31);
    }
  }
}

export function buildCosetMasks(basis: Uint32Array, nullity: number, words: number): Uint32Array {
  const count = 1 << nullity;
  const masks = new Uint32Array(count * words);
  for (let m = 1; m < count; m++) {
    const lsb = ctz32(m);
    const prevOff = (m ^ (1 << lsb)) * words;
    const bOff = lsb * words;
    const mOff = m * words;
    for (let w = 0; w < words; w++) {
      masks[mOff + w] = masks[prevOff + w] ^ basis[bOff + w];
    }
  }
  return masks;
}

/**
 * Computes Gauss-Jordan RREF of an `m x m` multi-word GF(2) matrix in place,
 * returning inverse rows, parity checks, and packed nullspace basis vectors.
 */
export function rrefBitMatrix(matrix: Uint32Array, m: number): BitMatrixRref {
  const words = (m + 31) >>> 5;
  const U = new Uint32Array(m * words);
  for (let i = 0; i < m; i++) {
    U[i * words + (i >>> 5)] = 1 << (i & 31);
  }

  const pivotCols = new Uint16Array(m);
  const isPivot = new Uint8Array(m);
  let rank = 0;

  for (let col = 0; col < m && rank < m; col++) {
    const w = col >>> 5;
    const bit = 1 << (col & 31);
    let found = -1;
    for (let r = rank; r < m; r++) {
      if ((matrix[r * words + w] & bit) !== 0) {
        found = r;
        break;
      }
    }
    if (found === -1) continue;

    if (found !== rank) {
      swapRowSlice(matrix, rank, found, w, words);
      swapRowSlice(U, rank, found, 0, words);
    }

    const pOff = rank * words;
    for (let r = 0; r < m; r++) {
      if (r === rank) continue;
      const rOff = r * words;
      if ((matrix[rOff + w] & bit) !== 0) {
        for (let k = w; k < words; k++) matrix[rOff + k] ^= matrix[pOff + k];
        for (let k = 0; k < words; k++) U[rOff + k] ^= U[pOff + k];
      }
    }

    pivotCols[rank] = col;
    isPivot[col] = 1;
    rank++;
  }

  const nullity = m - rank;
  const nullBasis = new Uint32Array(nullity * words);
  let bi = 0;
  for (let col = 0; col < m; col++) {
    if (isPivot[col]) continue;
    const bOff = bi * words;
    const w = col >>> 5;
    const bit = 1 << (col & 31);
    nullBasis[bOff + w] |= bit;
    for (let r = 0; r < rank; r++) {
      if ((matrix[r * words + w] & bit) !== 0) {
        const pc = pivotCols[r];
        nullBasis[bOff + (pc >>> 5)] |= 1 << (pc & 31);
      }
    }
    bi++;
  }

  return {
    m,
    words,
    rank,
    nullity,
    pivotCols: pivotCols.subarray(0, rank),
    invRows: U.subarray(0, rank * words),
    parityChecks: U.subarray(rank * words, m * words),
    nullBasis,
  };
}

/**
 * Solves `M * x = rhs` over GF(2) using a precomputed `BitMatrixRref`.
 * Returns `null` if `rhs` violates any parity check.
 */
export function solveBitMatrix(rref: BitMatrixRref, rhs: Uint32Array): Uint32Array | null {
  const { words, rank, nullity, pivotCols, invRows, parityChecks } = rref;
  for (let k = 0; k < nullity; k++) {
    if (dotParity(parityChecks, k * words, rhs, 0, words) !== 0) return null;
  }

  const x = new Uint32Array(words);
  for (let r = 0; r < rank; r++) {
    if (dotParity(invRows, r * words, rhs, 0, words) !== 0) {
      const pc = pivotCols[r];
      x[pc >>> 5] |= 1 << (pc & 31);
    }
  }
  return x;
}

export function lruGet<T>(cache: Map<string, T>, key: string): T | undefined {
  const val = cache.get(key);
  if (val !== undefined) {
    cache.delete(key);
    cache.set(key, val);
  }
  return val;
}

export function lruSet<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

export function configKey(config: TotemBoardConfig): string {
  return `${config.rows}x${config.cols}:${config.topology}:${config.wrap ? 1 : 0}`;
}

export function unsolvableResult(rank: number, nullity: number): SolverResult {
  return {
    solvable: false,
    rank,
    nullity,
    optimalMoves: -1,
    optimalSolution: null,
    optimalSolutions: [],
    nullspaceBasis: [],
  };
}
