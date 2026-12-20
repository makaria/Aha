# Chat Noir Board Generator

Deterministic starting-wall generator for Chat Noir hex boards (`7×7`–`100×100`). Given `(rows, cols, difficulty, seed)` it returns a balanced, sparse wall layout around the centered cat, verified for constructive player solvability where the search budget allows.

## Public API (`index.ts`)

- `generateVerifiedBoard(options)` → `GeneratedBoardResult` (`blocked: Uint8Array`, `cat` index, `verified`, metrics, reference solution, attempt stats).
- `getTargetWallCount(rows, cols, difficulty)` → base wall count curve for the 3-tier ladder:
  - `easy`: `9/12/15/19` on `7/9/11/13`, then `max(19, round(1.45n))`.
  - `normal`: `7/9/10/11` on `7/9/11/13`, then `max(11, round(0.9n))`.
  - `hard` (merged Hard + Expert, tuned against Apex Cat): `6/8/9/10` on `7/9/11/13`, then `max(10, round(0.78n))`.
- `injectOuterWitnessWall(topo, blocked, cat, witnessCells, balls, maxLocalBall, minWallSpacing)` → places one anchor wall inside the Apex Cat's proven escape witness, restricted to `hexDist >= 3`, `minWallSpacing >= 2` (no adjacent walls), interior/mid-outer preference, and `maxLocalBall`.
- `evaluateBoardMetrics(topo, blocked, cat, balls)` → wall count, radius-2 local dispersion (`maxLocalBall`), walls near the cat, 6-sector coverage, and adjacent-empty-sector flag.
- `GenerationProgress` callbacks report `phase`, `extraWall`, `attempt`, `totalBudgetAttempts`, and `percent` during searching.

## Generation Pipeline

1. **Anchored placement** (`placeAnchoredWalls`): walls are sampled from tier density/offset targets with radius-2 dispersion caps (`maxLocalBall`, `nearCatWalls`), sector coverage requirements (`minSectors`, `maxConsecutiveEmptySectors <= 2` so walls wrap around the cat), and a protected buffer around the cat. Hard placement enforces `minWallSpacing = 2` (rejects any wall directly adjacent to an existing wall) and prefers radius-2 wall-synergy anchors so walls distribute as net anchors instead of clumping into 3 blobs. Determinism comes from per-attempt seed hashing + `mulberry32`.
2. **Effective Hard specs by size** (`getEffectiveTierSpec`): for `minDim >= 11` — `maxLocalBall=4`, `maxNearCat=2`, `minSectors=5`, `maxConsecutiveEmptySectors=2`, `minWinTurns = minDim >= 13 ? 10 : 8`, `maxExtraWalls=3`, `midRatio = minDim >= 13 ? 0.5 : 0.58`; 9×9 uses `minSectors=5`, `midRatio=0.65`, `maxExtraWalls=2`; 7×7–8×8 keeps a relaxed fast tactical puzzle spec. Easy/Normal use `midRatio=0.65`.
3. **Geometry gates** (`passesGeometryGate`): rejects layouts where the cat has no valid escape field, is immediately adjacent to the border path, violates dispersion/coverage caps, or (for non-small boards) has a min vertex cut smaller than the tier minimum.
4. **Witness-guided anchor injection (Hard)**: every geometry-passing Hard candidate runs the Apex prover (`proveForcedEscape`, 3000-node budget) and, while the cat has a proven forced escape, injects an outer witness wall via `injectOuterWitnessWall` (up to the remaining extra-wall budget), re-checking geometry. Layouts whose escape proof still holds are rejected.
5. **Solvability verification**:
   - `easy` — simulate a casual blocker game (`simulateTrapGame`) and require a win of at least 4 turns (3 on 7×7).
   - `normal` — `verifyStrongBlockerWin` vs the upgraded Normal (0-ply 2-Cut) cat, requiring `>= 6` turns.
   - `hard` — `verifyStrongBlockerWin` against the real Hard cat (Apex Cat) with Top-1 opening (`>= 10` turns on 13×13+, `>= 8` on 8×8–12×12, `>= 3` on 7×7) and `CasualBlocker` must lose. Extra-wall tiers are interleaved with a delayed escalation cap so stubborn seeds add `+1/+2` anchor walls quickly instead of burning the whole base-wall attempt budget.
   - Small budgets allow up to `+2` extra walls on 9×9 (`maxExtraWalls` caps these per size); if the full attempt budget fails, the best verified candidate or a geometry-gated fallback is returned with `verified: false`.
6. **Large-board fast path**: boards larger than `225` cells skip the expensive simulation loop and return the anchored sparse layout directly (`attempts: 1`, `verified: true`).

## Web Worker Bridge (`worker.ts`)

Hard generation runs off the main thread via `new Worker(new URL("../engine/board/worker.ts", import.meta.url), { type: "module" })`:

- Request: `{ type: "GENERATE", requestId, rows, cols, difficulty, seed }`.
- Responses: `PROGRESS` (`GenerationProgress`), `RESULT` (`GeneratedBoardResult` with the `blocked` `ArrayBuffer` transferred), or `ERROR`.
- `shouldAbort` checks `requestId` so stale requests stop early; the UI hook additionally terminates any in-flight worker on New Game / size / difficulty changes, guaranteeing only one generation runs at a time.
- The UI only plays the wall-rain animation when generation takes longer than a short delay (~100 ms); fast generations commit instantly.

## Module Map

- `index.ts` — `generateVerifiedBoard`, `getTargetWallCount`, `evaluateBoardMetrics` and tier specs.
- `worker.ts` — Worker message protocol, progress forwarding, transferable result, and abort handling.
- `README.md` — this document.

## Solvability Guarantee & Limitations

`verified` is a **constructive, policy-relative guarantee**, not a game-theoretic proof:

- **What is guaranteed:** every `verified` Hard board was beaten by `StrongBlocker`
  (`Top-1` opening, same seed) against the **exact Hard cat policy shipped in the game**
  (`HARD_APEX_OPTIONS`: 1k proof nodes / 2k PVS nodes / depth 5), and `CasualBlocker`
  must lose. Gameplay uses the same deterministic cat, so the verified winning line is
  replayable in-game. Hard `minWallSpacing = 2` additionally removes the clumped-wall
  layouts (e.g. earlier 9-wall 11×11 boards) that left wide open hemispheres.
- **What is _not_ guaranteed:** the generator does **not** prove "the player has a forced
  win against a perfect cat". Solving that game-theoretically on 11×11+ is infeasible in
  realtime. The Apex prover (`proveForcedEscape`, 3000-node budget) is **sound but
  incomplete**: `proven: true` means escape is mathematically guaranteed, while
  `proven: false` can mean "unknown / budget or depth exhausted". `canOptimalPlayerCatchCat`
  is likewise depth/pruned limited, not a complete solver.
- **Residual gap:** a board can be _rejected_ even though a perfect player would win
  (harmless — costs one generation attempt), or _accepted_ even though a stronger/perfect
  cat could escape and only the shipped, budget-limited Hard cat loses. If a user assumes
  Hard is game-theoretically optimal, such a board can look inconsistent; in-game it is
  still solvable against the actual Hard policy.
- **Closing the gap:** verify against a higher cat budget and multiple openings (costs
  generation time; run it in the Worker), raise `HARD_APEX_OPTIONS` toward the full Apex
  defaults (40k proof / 150k PVS / depth 11 — measured ~2.4–3.9 s per move, which requires
  an async cat Worker plus a thinking animation), or keep the guarantee explicitly
  policy-relative as documented here.

## Verification & Scale

- `../tests/board.test.ts` — layout guarantees up to `100×100`, bit-identical determinism for identical seeds, dispersion invariants (`maxLocalBall <= 4`, `nearCat <= 2` on Hard ≥ `9×9`), `minWallSpacing >= 2` on Hard, 3-tier wall-count curves, witness-guided injection, 13×13 Apex escape regression (including seed `933589`), and constructive solvability checks.
- `../tests/cat.test.ts` — Apex witness/proof/harmonic checks, cat solver/2-cut/deep-search checks that the generator relies on for verification.
- Benchmarks live in `scripts/chat-noir-bench/` (run `node scripts/chat-noir-bench/cli.ts --exp matrix --sizes 9,11,13 --diffs hard --seeds 50`), with temporary JSON output ignored under `bench-reports/`.
