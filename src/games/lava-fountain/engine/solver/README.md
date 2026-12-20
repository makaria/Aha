# Lava Fountain GF(2) Solver

Synchronous exact/near-exact solver for Lights Out (`A · x = b` over $\mathbb{F}_2$) across all board dimensions, topologies (`cross`, `diagonal`, `burst`), and boundary modes (`flat`, `wrap`).

## Why Synchronous (No Web Worker)?

- **In-app grid cap & headroom**: The UI caps board dimensions at `16×16` (`256` cells), while the multi-word structural reductions (Cross & Burst) scale cleanly up to `100×100` (`10,000` cells) in milliseconds.
- **No re-factoring on clicks**: Only the first solve for a given `(rows, cols, topology, wrap)` factors the system (cached in a 16-entry LRU). Every subsequent click or Forge edit only propagates the board vector `b` through the cached factorization and minimizes Hamming weight over the nullspace.
- **Zero worker overhead**: Because every in-app `16×16` cold and warm solve finishes well under a 16 ms frame synchronously inside `useMemo`, running on the main thread avoids Web Worker startup/serialization latency, async UI flicker, and offline single-file HTML worker bundling complexity.

## Why Structural Reductions Over Plain Gauss-Jordan?

On an $R \times C$ board ($N = R \cdot C$ cells), plain Gauss-Jordan elimination factors an $N \times N$ matrix in $O(N^3) = O(R^3 C^3)$ time. Exploiting the grid's algebraic structure improves both speed and solution quality:

1. **Orders-of-magnitude faster cold factorization** (representative Node.js measurements comparing 32-bit word-packed full-board Gauss-Jordan vs. specialized reductions):

   | Board Size       | Topology (`flat`) | General Gauss-Jordan | Specialized Reduction                   | Speedup |
   | ---------------- | ----------------- | -------------------- | --------------------------------------- | ------- |
   | `16×16` (max UI) | `cross` (`+`)     | ~1.09 ms             | ~0.024 ms ($16 \times 16$ boundary)     | ~46×    |
   | `16×16` (max UI) | `burst` (`3×3`)   | ~0.69 ms             | ~0.052 ms (two $16 \times 16$ 1D RREFs) | ~13×    |
   | `24×24`          | `cross` (`+`)     | ~3.60 ms             | ~0.078 ms ($24 \times 24$ boundary)     | ~46×    |
   | `24×24`          | `burst` (`3×3`)   | ~2.87 ms             | ~0.019 ms (two $24 \times 24$ 1D RREFs) | ~152×   |
   | `30×30` (stress) | `cross` (`+`)     | ~13.59 ms            | ~0.014 ms ($30 \times 30$ boundary)     | ~992×   |
   | `30×30` (stress) | `burst` (`3×3`)   | ~5.67 ms             | ~0.022 ms (two $30 \times 30$ 1D RREFs) | ~258×   |

2. **Exact optimality on high-nullity Burst boards**: For example, `14×14` flat `burst` has `nullity = 27`, where general RREF must fall back to heuristic 1-opt/2-opt descent ($2^{27}$ is too large to enumerate). Kronecker Gale-Berlekamp decoupling solves it **provably optimally** in $2^4 = 16$ checks.
3. **Diagonal nullspace decoupling**: Splitting `diagonal` (`×`) into two independent $(N/2)$-cell systems cuts RREF cost by $8\times$ and optimizes each component's nullspace separately ($2^{k_1} + 2^{k_2}$ instead of $2^{k_1 + k_2}$).

## Solver Dispatch Table

| Topology         | Boundary             | Condition           | Method                                    | Reduced Matrix Size                      | Nullspace Optimization                            |
| ---------------- | -------------------- | ------------------- | ----------------------------------------- | ---------------------------------------- | ------------------------------------------------- |
| `cross` (`+`)    | `flat`               | $R, C \ge 1$        | Light-chasing boundary reduction          | $C \times C$                             | Exact Gray-code ($\le 16$) / 1-opt+2-opt ($> 16$) |
| `cross` (`+`)    | `wrap`               | $R, C \ge 2$        | 2-row toroidal boundary reduction         | $2C \times 2C$ ($C \times C$ if $R = 2$) | Exact Gray-code ($\le 16$) / 1-opt+2-opt ($> 16$) |
| `burst` (`3×3`)  | `flat` / `wrap`      | $R, C \ge 2$        | Kronecker decomposition $T_R \otimes T_C$ | $R \times R$ and $C \times C$            | Exact row/col or Gale-Berlekamp / coset descent   |
| `diagonal` (`×`) | `flat` / even `wrap` | $R, C \ge 2$        | Checkerboard 2-component split            | Two $(N/2) \times (N/2)$ systems         | Independent exact Gray-code / 1-opt+2-opt         |
| Fallback         | Any                  | Odd `wrap` diagonal | Bit-packed Gauss-Jordan RREF              | $N \times N$                             | Exact Gray-code ($\le 16$) / 1-opt+2-opt ($> 16$) |

## How Each Reduction Works

### 1. Cross (`+`) Flat — Light-Chasing Boundary Reduction (`cross.ts`)

Clicking row $r+1$ is the only way to clear a lit cell in row $r$ once row $r$ is settled. Therefore, choosing the top row $x_0 \in \mathbb{F}_2^C$ uniquely determines every subsequent row $x_1, \dots, x_{R-1}$ down to the bottom residual $M x_0 = \text{residual}$. Instead of factoring an $(RC) \times (RC)$ matrix, we only factor the $C \times C$ boundary matrix $M$.

### 2. Cross (`+`) Wrap — 2-Row Toroidal Boundary Reduction (`cross.ts`)

With toroidal wrap, row $0$ also depends on row $R-1$. Parameterizing both boundary rows $(x_0, x_{R-1}) \in \mathbb{F}_2^{2C}$ uniquely determines all interior rows and yields two $C$-bit wrap-around consistency equations, reducing the system to $2C \times 2C$ (or $C \times C$ when $R = 2$).

### 3. Burst (`3×3`) — Kronecker Product $T_R \otimes T_C$ & Gale-Berlekamp (`burst.ts`)

A $3 \times 3$ Burst toggle matrix is the Kronecker product of two 1D tridiagonal matrices: $A = T_R \otimes T_C$. Equivalently, pressing matrix $X$ produces board $B = T_R X T_C^T$ over $\mathbb{F}_2$.

- **Solvability** is checked in $O(R + C)$ via $v_R^T B = 0$ and $B v_C = 0$ for 1D nullspace vectors.
- **Particular solution** is $X = T_R^+ B (T_C^+)^T$.
- **Nullspace optimization** splits by 1D nullity:
  - $(0, 0)$: unique solution.
  - $(0, k)$ or $(k, 0)$: rows (or columns) decouple completely and are minimized independently.
  - $(1, 1)$: exact **Gale-Berlekamp** decoupling over the coupled active submatrix ($2^{\min(k_R, k_C) - 1}$ combinations).
  - Higher $(k_R, k_C)$: alternating row/column coset sweeps.

### 4. Diagonal (`×`) — Checkerboard Split (`diagonal.ts`)

On flat boards and even-dimensioned toroidal boards, cells with even $(r + c)$ never interact with cells with odd $(r + c)$. Splitting the board into two independent $(N/2)$-cell systems cuts RREF cost by $8\times$ and halves the nullspace dimension of each solve.

### 5. Nullspace Weight Minimization (`optimize.ts`)

Given a particular solution $x_0$ and nullspace basis ("quiet patterns" that toggle nothing):

- **$\text{nullity} \le 16$**: Exact Gray-code sweep flips one basis vector per step via `ctz32(step)` and collects up to 16 tied minimum-move solutions for `Hint 1/N` cycling.
- **$\text{nullity} > 16$**: Shortens the basis via pairwise XOR (`reduceBasisHamming`) and runs greedy 1-opt + 2-opt descent.

## Module Map

- `index.ts` — `solveLightsOutGF2`, `clearSolverCache`, and topology dispatch.
- `types.ts` — Internal factorization and optimization interfaces.
- `bitvec.ts` — 32-bit word-packed GF(2) primitives, row-bitmask helpers, `rrefBitMatrix`, `solveBitMatrix`, and LRU helpers.
- `optimize.ts` — Gray-code exact search and reduced-basis 1-opt/2-opt descent.
- `general.ts` — Universal cached bit-packed Gauss-Jordan RREF solver.
- `cross.ts` — Classic Cross flat ($C \times C$) and toroidal ($2C \times 2C$) boundary reductions.
- `burst.ts` — Burst Kronecker ($T_R \otimes T_C$) factorization and Gale-Berlekamp optimizer.
- `diagonal.ts` — Diagonal checkerboard 2-component split.

## Verification & Performance Guards

- **Differential correctness**: `../tests/solver.correctness.test.ts` compares `solveLightsOutGF2` against an independent naive GF(2) reference solver across all topologies, boundary modes, and dimensions (`2×2`–`6×6` plus rectangular transposed Burst paths).
- **Synchronous latency budgets**: `../tests/solver.perf.test.ts` enforces cold-factorization and warm per-move latency budgets across all `16×16` UI configurations, programmatic `30×30` stress boards, and `100×100` (`10,000`-cell) Cross/Burst structural reductions (intentionally excluding full-board Gauss-Jordan on `100×100`).
