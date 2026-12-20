# Chat Noir Cat Solver

Deterministic Black Cat opponent, hint generator, and board-analysis helpers for Chat Noir's pointy-top odd-r hex grid. All hot loops operate on flat typed arrays (`BoardTopology`, `FieldWorkspace`) so the solver scales from `7×7` up to `100×100` without per-move allocations or GC spikes.

## Difficulty Tiers (3-Tier Ladder)

| Tier     | Strategy                    | Algorithm highlights                                                                                                                                                        |
| -------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `easy`   | Greedy 1-Cut shortest path  | Multi-source reverse BFS distance with deterministic hash tie-breaking.                                                                                                     |
| `normal` | 0-ply 2-Cut positional play | Scores every neighbour with `evaluateCatState`: 2-Cut `v2`/`firstMin`/`support`, open-wedge reachability, routes, and conditional `prevCat` penalty.                        |
| `hard`   | Apex Cat                    | Tier-1/2/3 disjoint escape witnesses, sound Must-Play proof search, harmonic-potential PVS with Zobrist TT + killers + far-field Hex-bridge interceptors, swindle fallback. |

When the cat is provably trapped, `chooseSwindleMove` maximizes delay and human error probability instead of returning an arbitrary move. The legacy 2-ply minimax searcher lives on as `chooseMinimaxMove` (used as the fast `"minimax"` pre-screen cat policy in blocker simulations); the 3 → 5 → 7 Alpha-Beta kernel (`deepSearch.ts`) remains exported as `chooseDeepSearchMove` for tooling/tests, while in-game Hard moves run through `chooseApexCatMove` with deterministic node budgets (`HARD_APEX_OPTIONS`).

**Optimality note:** `proveForcedEscape` (Must-Play proof search) is **sound but incomplete** — `proven: true` guarantees escape, while `proven: false` only means no proof was found within the node/depth budget. In-game Hard uses tuned budgets (1k proof / 2k PVS / depth 5) to keep moves under ~30–50 ms; the full Apex defaults (40k / 150k / depth 11) take ~2.4–3.9 s per move and would need a cat Web Worker plus thinking animation. Board `verified` status is therefore constructive solvability against the shipped Hard policy, not a proof against a game-theoretically perfect cat — see `../board/README.md` ("Solvability Guarantee & Limitations").

## Escape Fields & Topology (`field2cut.ts`, `bfs.ts`)

- `buildBoardTopology(rows, cols)` precomputes flat neighbour tables for the odd-r hex grid and reuses them across generator verification and search.
- `compute1CutField` is a standard multi-source reverse BFS from all open border cells: `dist[cell]` is exact minimum steps to escape, `routes[cell]` counts distinct shortest paths.
- `compute2CutField` is a linear-time O(V) anti-block field tracking first/second arrival minima (`v2`, `firstMin`) so the cat avoids single-wall kill corridors.
- `createFieldWorkspace(size)` pools all scratch buffers (`Float32Array` / `Int32Array`) for allocation-free repeated evaluations.
- **ROI windowing**: boards with more than `DEEP_SEARCH_FULL_MAX_CELLS = 324` cells run the Hard deep search on a sound local window of radius `DEEP_SEARCH_ROI_RADIUS = 8` (`extractRoiWindow`, `computeRoi1CutField`, `computeRoi2CutField`). Exterior arrival events are injected into intrusive Dial buckets at exact distances so the windowed fields match global semantics.
- `findShortestPathChokes` and `computeWedgeReachability` detect mandatory choke cells and the most open escape sector for Normal/Hard evaluation.

## Blocker Simulation & Hints (`blockers.ts`, `mincut.ts`, `hint.ts`)

- `computeMinVertexCut` builds vertex-split unit-capacity max-flow (Edmonds-Karp) to find the minimum wall set that traps the cat.
- `canOptimalPlayerCatchCat` is an exact Maker-Breaker (AND-OR) game-tree verifier over the remaining cut.
- `simulateTrapGame` plays a full Trap-mode game between a blocker policy (`casual` / `strong`) and the Cat solver (`Difficulty` or fast `"minimax"` pre-screen policy); `verifyStrongBlockerWin` adds Top-K opening branch exploration. Both are shared with the board generator's solvability checks.
- `computeBestHintCell` combines immediate border-fork detection, forward escape potential, min-cut pressure, and forced-win verification to recommend a wall cell.
- `traceCatThought` produces the educational 3-step "Cat's Mind" trace (reverse BFS layers → candidate scoring → deep-search summary), using the same evaluator as gameplay.

## Module Map

- `index.ts` — public barrel and `chooseCatMove` compatibility entry point.
- `bfs.ts` — escape distance/routes, shortest-path DAG, primary escape path tracing.
- `field2cut.ts` — flat topology, 1-Cut/2-Cut fields, ROI window extraction and local fields.
- `strategies.ts` — tier strategy table, Normal 2-Cut positional search, `chooseMinimaxMove`, `HARD_APEX_OPTIONS`, state evaluation, swindle mode, unified move evaluator.
- `apex/` — Apex Cat (Hard tier): `apexWitness.ts` (Tier-0..3 disjoint escape witnesses), `apexPns.ts` (`proveForcedEscape` Must-Play proof search), `apexPvs.ts` (`chooseApexCatMove`, harmonic potential, PVS, ROI windowing), `index.ts` barrel.
- `deepSearch.ts` — iterative-deepening Alpha-Beta kernel, Zobrist transposition table, ROI-node budget dispatch (kept for tests/tooling).
- `blockers.ts` — blocker policies, Trap-game simulation, constructive solvability verification.
- `mincut.ts` — vertex-split max-flow min-cut, Maker-Breaker verifier, min-cut hint selector.
- `hint.ts` — forward escape potential and adversarial hint move selection.
- `trace.ts` — Cat's Mind decision trace data for the UI panel.

## Verification

- `../tests/cat.test.ts` — difficulty strategies, Apex witnesses/proof/harmonic potential, Hard 3→5→7 Alpha-Beta kernel, 2-Cut fields, choke/wedge/ROI checks, anti-ping-pong regressions.
- `../tests/board.test.ts` — board determinism, dispersion invariants, layout guarantees, wall-count curves, witness-guided injection, and generator solvability checks.
- `../tests/analysis.test.ts` — What-If previews, hints, and Cat's Mind traces.

Run with `pnpm test`.
