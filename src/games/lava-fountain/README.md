# Lava Fountain

Quell the Shaman's burning totems by flipping a totem and its neighbours (Lights Out over GF(2)). Route: `/Lava-Fountain`.

## Gameplay & Modes

- Modes: `random`, `daily`, `campaign` (`CAMPAIGN_LEVELS`; bare `/Lava-Fountain` and standalone offline HTML default to `I. Ember Spark` / `spark-3x3`), and `forge` (custom board editor with saved boards).
- Presets `3×3`–`7×7` plus custom `2..16` per side (`16×16` UI cap); topologies `cross` (`+`), `diagonal` (`×`), `burst` (`3×3`), flat or toroidal wrap.
- Replay timeline (`moves + cursor`, no Undo/Redo buttons), Totem Mind panel (hints/parity), and campaign/forge dialogs.
- Solver is synchronous (`useMemo`, no Web Worker): structural GF(2) reductions with a 16-entry LRU factorization cache.

## Module Map

- `LavaFountain.tsx` / `LavaFountainView.tsx` / `offline-main.tsx` — router wrapper, router-free UI root (`GamePageFrame`), offline entry.
- `hooks/useLavaFountainSession.ts` — `useGameSession` wiring, sound/haptics, forged boards sync, daily streak.
- `components/board/TotemBoard.tsx`, `components/controls/ActionBar.tsx`, `components/dialogs/{BoardsDialog,GuideDialog}.tsx`, `components/panels/{HistoryPanel,SettingsPanel,TotemMindPanel}.tsx`.
- `engine/` — `board.ts` (presets, `detectGridPreset`, `rehydrateLavaFountainBoard`, generators, toggle/solve helpers), `campaign.ts`, `controller.ts` (`replayFromHistory`, `buildSavedForgedBoardList`, `prepareEditInForge`), `daily.ts`, `game.ts`, `serialization.ts`, `topology.ts`, `storage.ts`, `a11y.ts`, `sound.ts`, `types.ts`, plus `solver/`, `state/`, `tests/`.
- `styles/` (cell, theme CSS), `lava-fountain.css`, `assets/` (SFX + totem SVGs).

Engine deep dives:

- [engine/solver/README.md](engine/solver/README.md) — structural GF(2) dispatch table, reductions, nullspace optimization, perf budgets.
- [engine/state/README.md](engine/state/README.md) — bit-packed board/move snapshot codec.

## State, URL & Share

- `search.ts` params: `m` (mode), `p` (preset), `r`/`c` (custom size), `t` (topology), `w` (`0`/`1` wrap), `s` (seed), `d` (daily date), `lvl` (campaign id), `b` (bit-packed board, 1 bit/cell), `mv` (bit-packed move indices), `step` (replay cursor).
- `stateToSearch` always emits the board snapshot `b` (plus optional `mv`/`step`) so restoring never re-runs `generateSolvableBoard` or campaign data; an all-zero `b` is treated as absent (seed/mode fallback, except Forge).
- Persistence: `gameId: "lava-fountain"`, `configKey: "lava-fountain:config"` (localStorage via `createLocalStore`), active session `lava-fountain:active-session` + history in IndexedDB; forged boards live under `lava-fountain:forged-boards` (`idbKeyValueStore`, max 50).

## Fragile Invariants

- Keep GF(2) solving synchronous (`useMemo`, no Web Worker) up to `16×16` (structural reductions `engine/solver/{cross,burst,diagonal}.ts`, cached general fallback `general.ts`, nullspace optimizers `optimize.ts`).
- Use a `moves + cursor` timeline for replay scrubbing (no Undo/Redo buttons).
- Avoid 32-bit cell bitmasks in wrap topology dedup (fails above 32 cells).
- Treat an all-zero `?b=` snapshot as absent (fall back to seed/mode generation; Forge is the exception).
- URL/share/history always emit the bit-packed board snapshot `b` plus optional `mv`/`step` (`engine/state/codec.ts`).
- Size portrait grids with `width: min(100%, calc(maxH * cols / rows))` alongside `aspectRatio`.
- Preserve `Forge` mode state across topology and grid-size changes.
- Verify any solver change against the independent naive GF(2) reference test in `engine/tests/solver.correctness.test.ts`.

## Verification

- Unit tests: `engine/tests/{a11y,board,controller,game,serialization,sound,topology}.test.ts`, `engine/tests/solver.{correctness,perf}.test.ts`.
- E2E: `e2e/lava-fountain.spec.ts` (plus shared `e2e/a11y.spec.ts`, `e2e/shell-consistency.spec.ts`).
