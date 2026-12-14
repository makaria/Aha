export interface BitMatrixRref {
  m: number;
  words: number;
  rank: number;
  nullity: number;
  pivotCols: Uint16Array;
  invRows: Uint32Array;
  parityChecks: Uint32Array;
  nullBasis: Uint32Array;
}

export interface OptimizationResult {
  optimalMoves: number;
  optimalSolutions: number[][];
}

export interface GeneralFactorization {
  n: number;
  words: number;
  rank: number;
  nullity: number;
  pivotCols: Uint16Array;
  invPivotRows: Uint32Array;
  parityChecks: Uint32Array;
  nullBasisPacked: Uint32Array;
  reducedBasisPacked: Uint32Array;
  unpackedBasis: number[][] | null;
}

export interface CrossFlatFactorization {
  rows: number;
  cols: number;
  rowWords: number;
  lastRowMask: number;
  n: number;
  words: number;
  rank: number;
  nullity: number;
  rref: BitMatrixRref;
  nullBasisPacked: Uint32Array;
  reducedBasisPacked: Uint32Array;
  unpackedBasis: number[][] | null;
}

export interface CrossWrapFactorization {
  rows: number;
  cols: number;
  rowWords: number;
  lastRowMask: number;
  mWords: number;
  n: number;
  words: number;
  isTwoRows: boolean;
  rank: number;
  nullity: number;
  rref: BitMatrixRref;
  nullBasisPacked: Uint32Array;
  reducedBasisPacked: Uint32Array;
  unpackedBasis: number[][] | null;
}

export interface BurstFactorization {
  rows: number;
  cols: number;
  rowWords: number;
  colWords: number;
  n: number;
  fR: BitMatrixRref;
  fC: BitMatrixRref;
  rank: number;
  nullity: number;
  unpackedBasis: number[][] | null;
}

export interface DiagonalComponent {
  cells: Uint16Array;
  fact: GeneralFactorization;
}

export interface DiagonalFactorization {
  n: number;
  even: DiagonalComponent;
  odd: DiagonalComponent;
  rank: number;
  nullity: number;
  unpackedBasis: number[][] | null;
}
