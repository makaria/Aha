# Mine Sweeper CSP Solver & No-Guess Generator

Honest, player-visible-only Minesweeper solver powering the Hint / Solver Mind panels, loss diagnosis, and No-Guess board generation. It never peeks at hidden mine positions.

## 3-Stage Deduction Pipeline (`pipeline.ts`)

`runDeductionPass(view, options)` runs shared stages over the current frontier constraints (`extractFrontier` in `constraints.ts` — revealed clue equations over unflagged unknown neighbours):

1. **Stage 1 — Local rules** (`constraints.ts`): direct single-clue deductions (`remaining = clue - flagged`) and simple 1-2-1 style pair overlaps.
2. **Stage 2 — Subset reduction** (`constraints.ts`): constraint subset/superset cancellation to find guaranteed safe cells and guaranteed mines beyond local rules.
3. **Stage 3 — Tank Solver** (`tank.ts`): connected-component backtracking enumerates valid mine assignments (variable ordering by constraint degree, capped at `MAX_COMPONENT_VARS = 24` / 40,000 solutions per component) to compute exact frontier probabilities and couple remaining mines into the non-frontier interior. When a component exceeds budget it records `budgetExceeded` and returns only local estimates — never promoting fallback `interiorProbability` to guaranteed safe/mine.

`analyzeBoard(state)` turns a pass into `SolverAnalysis`: `safeCells`, `mineCells`, per-cell `probabilities`, `interiorProbability`, structured `steps` for the UI, and a recommended `hint` (guaranteed safe > guaranteed mine > lowest-risk guess). `diagnoseLoss(stateBeforeClick)` computes real forced-guess survival odds for the clicked fatal cell.

## No-Guess Board Generation (`noGuess.ts`)

`generateNoGuessMines(rows, cols, minesCount, seed, safeIdx)` produces a deterministic, 100% logically solvable board from the first-click `safeIdx`:

- Starts from `generateRandomMines` (safe 3×3 opening) and iteratively reveals using `runDeductionPass(..., { stopAfterFirstProgress: true })`.
- On a logical stall, performs a guided mine swap from an ambiguous frontier mine to a safe interior cell (outside the opening zone), recomputes neighbour counts, and retries within the attempt/swap budget; returns the furthest-progress board as fallback.
- Works on Expert (`30×16`, 99 mines) in well under 30 ms in practice.

## Module Map

- `index.ts` — `analyzeBoard`, `diagnoseLoss`, re-exports `generateNoGuessMines`.
- `constraints.ts` — frontier extraction, Stage 1 local rules, Stage 2 subset reduction, connected-component splitting.
- `pipeline.ts` — shared `runDeductionPass` orchestrating Stages 1–3.
- `tank.ts` — Stage 3 exact component enumeration and interior mine-probability coupling.
- `noGuess.ts` — deterministic CSP-guided No-Guess mine layout generator.
- `README.md` — this document.

## Verification

- `../tests/solver.test.ts` — Stage 2 subset deduction, Stage 3 exact endgame probabilities, No-Guess determinism/speed across presets, Tank budget fallback honesty, and `diagnoseLoss` odds.
- `../tests/board.test.ts` — first-click 3×3 safety, exact 3BV, chording, and board mechanics.
- `../tests/game.test.ts` — game state, replay, and timer/replay codec behaviour.
