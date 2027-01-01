# Chat Noir

Trap the black cat on a pointy-top odd-r hex board (`7×7`–`100×100`, default `11×11`) before it reaches the border. Route: `/Chat-Noir`.

## Gameplay & Modes

- Three difficulty tiers: `easy` (Greedy 1-Cut), `normal` (0-ply 2-Cut), `hard` (Apex Cat with deterministic synchronous node budgets `HARD_APEX_OPTIONS`).
- Random board, Daily Challenge, Custom Board editor (`mode: "forge"`, opt-in via `showEditMode` setting — off by default; wall toggling, cat placement, IndexedDB saved boards library, and shareable links), animated Auto-Trap playback (Lose banner only when `showAutoTrap` is enabled — off by default and shown in Settings only when `showGameOverBanner` is on; a `Stop` button appears in the ActionBar while animating), replay timeline (`moves + cursor`), and opt-in overlays (What-If preview, Cat's Mind trace, heatmap, escape paths, coordinates, generation animation) — all off by default.
- `hard` boards generate in a module Web Worker (`engine/board/worker.ts`) with a wall-rain reveal animation; Retry / same-seed New Game reuse `state.initialBlocked` via `createChatNoirGameFromBlocked` (no Worker, no animation).
- Board switches SVG ↔ Canvas via `shouldUseCanvas` (`>400` cells desktop, `>13` per side mobile).

## Module Map

- `ChatNoir.tsx` / `ChatNoirView.tsx` / `offline-main.tsx` — router wrapper, router-free UI root (`GamePageFrame`), offline entry.
- `hooks/useChatNoirSession.ts` — `useGameSession` wiring, Worker generation lifecycle, sound/haptics, daily streak.
- `components/board/` — `HexBoard`, `HexBoardSvg`, `HexBoardCanvas`, `RainingWallsOverlay`, `ChatNoirPlayColumn`, `boardModel` (shared cell styles, `shouldUseCanvas`), `boardGeometry` (`BoardGeometry` context).
- `components/cat/` — `CatSprite`, `CatMindOverlay`, `catAnimation`, `catDraw`, `catFrames`, `catColors`, `canvasCat`, `useCatMotion`, `useCatReveal`.
- `components/{controls,dialogs,panels}/` — `ActionBar`, `ShareMenu`, `BoardsDialog`, `GuideDialog`, `CatMindPanel`, `HistoryPanel`, `SettingsPanel`.
- `engine/` — `game.ts` (state, `createChatNoirGameFromBlocked`, `createChatNoirGameFromSnapshot`, Forge helpers `createForgeGame`, `isPlayableCustomBoard`, `playFromForge`), `analysis.ts` (`computeWhatIfPreview`, `computeBoardHint`, `stepAutoTrap`), `customBoards.ts` (`buildSavedCustomBoardList`, `prepareEditInForge`, `stateFromSavedCustomBoard`), `constants.ts`, `daily.ts`, `hex.ts`, `serialization.ts`, `storage.ts`, `a11y.ts` (`buildMoveAnnouncement`), `sound.ts`, `types.ts`, plus `board/` (`generatorRunner.ts`), `cat/`, `state/`, `tests/`.
- `assets/` (cat paw SVG, meow SFX) and `styles/` (theme, cell, animation CSS).

Engine deep dives:

- [engine/board/README.md](engine/board/README.md) — generator, tier specs, Worker protocol, solvability guarantee.
- [engine/cat/README.md](engine/cat/README.md) — escape fields, strategies, Apex Cat, blockers, hints, traces.
- [engine/state/README.md](engine/state/README.md) — snapshot codec.

## State, URL & Share

- `search.ts` params: `r`, `c?`, `d=e|n|h`, `w?` (initial walls; `"A"` encodes an empty custom wall set), `m?` (user moves), `k?` (cat path, 3 bits/step, `7` = trapped), `s?` (seed metadata / generator fallback; omitted for custom boards with `seed === 0`), `cat?` (non-centered start), `t?` (replay cursor), `f?` (`1` when editing in Forge mode).
- URL/share (`buildChatNoirShareUrl`, `stateToSearch`) and history (`storage.ts`) both encode through `engine/state/codec.ts` snapshots. Playable custom boards omit `f=1` when sharing so recipients open straight into Play mode.
- Persistence: `gameId: "chat-noir"`, `configKey: "chat-noir:config"` (localStorage via `createLocalStore`), active session `chat-noir:active-session` + history + saved custom boards `chat-noir:custom-boards` (`idbKeyValueStore`, max 50) in IndexedDB. Auto-Trap games are excluded from history/stats/streak.

## Fragile Invariants

- 3-tier cat ladder (`easy` Greedy 1-Cut, `normal` 0-ply 2-Cut, `hard` Apex Cat in `engine/cat/apex/`: disjoint escape witnesses, sound-but-incomplete `proveForcedEscape` PNS, harmonic-potential PVS with `HARD_APEX_OPTIONS` node budgets). `proven: false` means "unknown", never "escapable" — Hard boards are verified constructively against the shipped Hard policy (see `engine/board/README.md`).
- Hard generation runs in a module Web Worker (`engine/board/worker.ts`; stale requests aborted via `requestId`); Retry / same-seed New Game reuse `state.initialBlocked` (no Worker, no wall-rain animation; the animation plays only after `GENERATION_ANIMATION_DELAY_MS = 100` ms).
- URL/share and history both go through `engine/state/codec.ts` snapshots (walls, user moves, 3-bit cat dirs with `7` = trapped sentinel) — never regenerate on restore.
- Custom Board / Forge & Auto-Trap invariants: `showEditMode` defaults to `false` (hiding Play/Edit, Save, and TopBar Boards controls unless enabled in Settings → Interface or opened via `?f=1`; toggling it off exits Forge). `showAutoTrap` defaults to `false` and is only shown in Settings → Interface when `showGameOverBanner` is on; toggling either off stops any active Auto-Trap playback. Retry, same-seed New Game, and Play-mode difficulty switches on custom boards (`seed === 0`) preserve `state.initialBlocked` and custom starting `cat` (`startCatOverride`) without triggering Worker generation; 0-wall custom boards serialize as `w="A"` (`EMPTY_WALLS_TOKEN`) so restore never falls back to `generateStartBlocked`. Animated Auto-Trap (`stepAutoTrap`) sets `usedAutoTrap` and never records the game to history, stats, or daily streak.
- Keep `catFrames.ts` pure SVG path strings (`components/cat/`) and instantiate/cache `Path2D` lazily in browser-only code (SSR safety).
- Gate step animations on derived `(boardKey, cursor)` state for zero 1-frame flash.
- Resolve shared SVG/Canvas cell centers through the `BoardGeometry` context (`components/board/boardGeometry.ts`), not prop-drilled refs.
- Keep `INF` (not `1`) capacities on inter-vertex and border→sink edges in `computeMinVertexCut`.
- Pass `prevCatIdx` to `computeWhatIfPreview` and `traceCatThought` so Hard-mode backtrack penalty matches `playTurn`.
- Regenerate Flash vector frames via `scripts/extract-chat-noir-cat.py`; switch renderers only through `shouldUseCanvas` with `useDevicePixelRatio`.

## Verification

- Unit tests: `engine/tests/*.test.ts`, `components/board/boardGeometry.test.ts`, `components/board/boardModel.test.ts`, `components/cat/catAnimation.test.ts`.
- E2E: `e2e/chat-noir.spec.ts` (plus shared `e2e/a11y.spec.ts`, `e2e/shell-consistency.spec.ts`).
- Benchmarks: `node scripts/chat-noir-bench/cli.ts --exp matrix --sizes 9,11,13 --diffs hard --seeds 50` (`bench-reports/` is gitignored).
