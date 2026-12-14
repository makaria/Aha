import { forEachAffectedIndex, getAffectedIndices } from "../index";
import type { TotemBoardConfig } from "../types";

export function applySolution(
  board: readonly number[],
  sol: readonly number[],
  config: TotemBoardConfig,
) {
  const result = board.slice();
  for (let i = 0; i < sol.length; i++) {
    if (sol[i] === 1) {
      forEachAffectedIndex(i, config, (ni) => {
        result[ni] ^= 1;
      });
    }
  }
  return result;
}

/** Independent naive GF(2) reference solver for differential verification on small boards. */
export function referenceSolveGF2(board: readonly number[], config: TotemBoardConfig) {
  const n = config.rows * config.cols;
  const mat = Array.from({ length: n }, () => new Uint8Array(n + 1));
  for (let r = 0; r < n; r++) mat[r][n] = board[r] ? 1 : 0;
  for (let c = 0; c < n; c++) {
    for (const r of getAffectedIndices(c, config)) mat[r][c] = 1;
  }

  const pivots: number[] = [];
  const isPivot = new Uint8Array(n);
  let rank = 0;
  for (let col = 0; col < n && rank < n; col++) {
    let found = -1;
    for (let r = rank; r < n; r++) {
      if (mat[r][col] === 1) {
        found = r;
        break;
      }
    }
    if (found === -1) continue;
    if (found !== rank) {
      const tmp = mat[rank];
      mat[rank] = mat[found];
      mat[found] = tmp;
    }
    for (let r = 0; r < n; r++) {
      if (r !== rank && mat[r][col] === 1) {
        for (let k = col; k <= n; k++) mat[r][k] ^= mat[rank][k];
      }
    }
    pivots.push(col);
    isPivot[col] = 1;
    rank++;
  }

  const nullity = n - rank;
  for (let r = rank; r < n; r++) {
    if (mat[r][n] === 1) return { solvable: false, rank, nullity, optimalMoves: -1 };
  }

  const x0 = new Uint8Array(n);
  for (let r = 0; r < rank; r++) x0[pivots[r]] = mat[r][n];

  const basis: Uint8Array[] = [];
  for (let col = 0; col < n; col++) {
    if (isPivot[col]) continue;
    const vec = new Uint8Array(n);
    vec[col] = 1;
    for (let r = 0; r < rank; r++) if (mat[r][col] === 1) vec[pivots[r]] = 1;
    basis.push(vec);
  }

  let bestWeight = Infinity;
  const total = 1 << nullity;
  for (let mask = 0; mask < total; mask++) {
    let wt = 0;
    for (let i = 0; i < n; i++) {
      let bit = x0[i];
      for (let b = 0; b < nullity; b++) {
        if ((mask & (1 << b)) !== 0) bit ^= basis[b][i];
      }
      wt += bit;
    }
    if (wt < bestWeight) bestWeight = wt;
  }

  return { solvable: true, rank, nullity, optimalMoves: bestWeight };
}
