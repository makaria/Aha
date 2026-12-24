# Mine Sweeper

Classic Minesweeper with a guaranteed safe 3×3 first-click opening, logical chording, No-Guess generation, replay, and a CSP Tank Solver powering hints and Solver Mind. Route: `/Mine-Sweeper`.

## Gameplay & Modes

- Presets: Beginner `9×9` / 10 mines, Intermediate `16×16` / 40, Expert `16×30` / 99, plus custom boards (`5..50` per side).
- No-Guess mode (default on) generates 100% logically solvable boards from the first-click cell; Classic mode uses uniform random mines.
- Daily Challenge, replay timeline (`moves + cursor`), Solver Mind / Hint panel, classic cabinet header, and `moves + cursor` replay step highlighting.
- Large/dense boards switch SVG grid ↔ Canvas via board renderers; both routes share interaction rules through `engine/inputIntent.ts`.

## Module Map

- `MineSweeper.tsx` / `MineSweeperView.tsx` / `offline-main.tsx` — router wrapper, router-free UI root (`GamePageFrame`), offline entry.
- `hooks/useMineSweeperSession.ts` — `useGameSession` wiring, timer, sound/haptics, daily streak.
- `components/board/` — `MineBoard`, `MineBoardGrid`, `MineBoardCanvas`, `boardAnimation` (`.types`).
- `components/{controls,dialogs,panels}/` — `ActionBar`, `ClassicCabinetHeader`, `CabinetPressingScope`, `GuideDialog`, `HistoryPanel`, `SettingsPanel`, `SolverMindPanel`.
- `engine/` — `board.ts`, `constants.ts`, `daily.ts`, `game.ts`, `inputIntent.ts`, `replayCodec.ts`, `serialization.ts`, `storage.ts` (`restoreMineSweeperHistoryEntry`), `a11y.ts` (`formatActionLabel`), `sound.ts`, `types.ts`, plus `solver/` (`computeMineSweeperHint`) and `tests/`.
- `styles/` (cabinet, cell, theme CSS) and `mine-sweeper.css`.

Engine deep dive: [engine/solver/README.md](engine/solver/README.md) — 3-stage CSP pipeline, Tank Solver, No-Guess generator.

## State, URL & Share

- `search.ts` params: `p` (preset), `r`/`c`/`m` (custom dims/mines), `s` (seed), `ng` (`0` Classic / `1` No-Guess), `f` (first-click cell), `g` (compact Base64URL replay code), `t` (replay cursor).
- `g` (`engine/replayCodec.ts`, `MAX_REPLAY_URL_CHARS = 1200`) supersedes `p`/`r`/`c`/`m`/`s`/`ng`/`f`; it packs board config + seed + ranked-candidate move sequence using permanent Minesweeper rules only, so future solver improvements never break old URLs.
- Persistence: `gameId: "mine-sweeper"`, `configKey: "mine-sweeper:config"` (localStorage via `createLocalStore`), active session `mine-sweeper:active-session` + history in IndexedDB.

## Fragile Invariants

- Route both DOM grid and Canvas interactions through `engine/inputIntent.ts` so game-over, flag, and chord guards stay identical.
- Never promote fallback `interiorProbability` to guaranteed safe/mine unless `TankResult.interiorExact` is true (CSP pipeline `engine/solver/`: `constraints.ts` → `pipeline.ts` → `tank.ts`, `noGuess.ts`).
- Preserve `elapsedMs` across `seekStep` scrubbing (clearing only on branch).
- Exclude `firstClickIdx` from `boardAnimation` `boardKey` so the `0→1` opening move animates.
- Compact replay codec (`?g=` + `?t=`) stays strictly validated and length-capped (`MAX_REPLAY_URL_CHARS`).
- Keep `24px` Expert tiles fitting `768px` iPad with zero horizontal overflow.
- Reset board scroll/focus on preset or seed changes.

## Verification

- Unit tests: `engine/tests/{a11y,board,game,inputIntent,replayCodec,solver}.test.ts`, `components/board/boardAnimation.test.ts`.
- E2E: `e2e/mine-sweeper.spec.ts` (plus shared `e2e/a11y.spec.ts`, `e2e/shell-consistency.spec.ts`).
