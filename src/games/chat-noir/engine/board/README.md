# Chat Noir Board Generator

Deterministic starting-wall generator for Chat Noir hex boards (`7×7`–`100×100`). Given `(rows, cols, difficulty, seed)` it returns a balanced, sparse wall layout around the centered cat, verified for constructive player solvability where the search budget allows.

## Public API (`index.ts`)

- `generateVerifiedBoard(options)` → `GeneratedBoardResult` (`blocked: Uint8Array`, `cat` index, `verified`, metrics, reference solution, attempt stats).
- `getTargetWallCount(rows, cols, difficulty)` → base wall count curve for the 3-tier ladder:
  - `easy`: `8/11/14/17` on `7/9/11/13`, then capped (`min(22, 1.4n)` up to 17, `min(28, 1.4n)` for 18+).
  - `normal`: `6` on 7×7, `9` on 9×9, capped at `10` for 11×11+.
  - `hard`: minimal elastic cap — `5/7/6/5` on `7/9/11/13`, `5` for 15–17, `4` for 18×18–100×100.
- `evaluateBoardMetrics(topo, blocked, cat, balls)` → wall count, radius-2 local dispersion (`maxLocalBall`), walls near the cat, 6-sector coverage, and adjacent-empty-sector flag.
- `GenerationProgress` callbacks report `phase`, `extraWall`, `attempt`, `totalBudgetAttempts`, and `percent` during searching.

## Generation Pipeline

1. **Anchored sparse placement** (`placeAnchoredWalls`): walls are sampled from tier density/offset targets with radius-2 dispersion caps (`maxLocalBall`, `nearCatWalls`), sector coverage requirements (`minSectors`, `maxConsecutiveEmptySectors <= 2` so walls wrap around the cat), and a protected buffer around the cat. Determinism comes from per-attempt seed hashing + `mulberry32`.
2. **Effective Hard specs by size** (`getEffectiveTierSpec`): 9×9 `local<=4 / nearCat<=2 / minSectors=5`; 11×11 `minSectors=4 / 55% mid`; 13×13 `local<=3 / nearCat<=1 / minSectors=3 / maxConsecutiveEmptySectors=2 / 45% mid`; 15–17×17 same dispersion with `+0` extra walls; 18×18+ fast geometry channel (`+0` extra, `minSectors=0`).
3. **Geometry gates** (`passesGeometryGate`): rejects layouts where the cat has no valid escape field, is immediately adjacent to the border path, violates dispersion/coverage caps, or (for non-small boards) has a min vertex cut smaller than the tier minimum.
4. **Solvability verification**:
   - `easy` — simulate a casual blocker game (`simulateTrapGame`) and require a win of at least 4 turns.
   - `normal` — `verifyStrongBlockerWin` vs the upgraded Normal (0-ply 2-Cut) cat, requiring `>= 6` turns.
   - `hard` — Stage-2 2-ply pre-screen (`catDifficulty: "minimax"`, Top-2 openings), then `verifyStrongBlockerWin` vs the minimax cat with Top-3 openings (`>= 8` turns, `>= 3` on 7×7) and `CasualBlocker` must lose. Keeps Hard generation at worker speeds (`~0.3–1.2 s` typical).
   - Small budgets allow up to `+2` extra walls on boards `<= 225` cells (Tier `maxExtraWalls` caps this per difficulty); if the full attempt budget fails, the best verified candidate or a geometry-gated fallback is returned with `verified: false`.
5. **Large-board fast path**: boards larger than `225` cells skip the expensive simulation loop and return the anchored sparse layout directly (`attempts: 1`, `verified: true`).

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

## Verification & Scale

- `../tests/board.test.ts` — layout guarantees up to `100×100`, bit-identical determinism for identical seeds, dispersion invariants (`maxLocalBall <= 4` on Hard ≥ `9×9`), 3-tier wall-count curves, and constructive solvability checks.
- `../tests/cat.test.ts` — cat solver/2-cut/deep-search checks that the generator relies on for verification.
- Benchmarks live in `scripts/chat-noir-bench/` (`cli.ts --exp determinism --sizes 16,25,100`), with temporary JSON output ignored under `bench-reports/`.
