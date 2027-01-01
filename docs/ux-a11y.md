# App UX, Replay, Audio & A11y Conventions

Shared shell pieces keep layout, accessibility, replay, history, settings, and i18n consistent across games so fixes land once.

## Unified Game Skeleton

- Every game mounts through `GamePageFrame` (`GameTopBar` with `Daily` + `New Game` + `?`; `GameActionBar` with `left`/`center`/`right`/`footer` slots + `rightClassName`; uniform `max-w-3xl` play-column bars with the board stage `w-full`; `GameOverBanner` anchored non-centered at `top-3`/`bottom-3` with optional `extraActions` for game-specific post-game CTAs; `ReplayBar`; optional `Inspector`; closed-by-default `DesktopSidebar` with `History` before `Settings`; `MobileBottomBar`; Settings/History/Guide `SheetDialog`s, supporting `fixedHeight` + `flushTop` for multi-tab dialogs with a sticky tab switcher) instead of per-game headers, docks, or banners.
- Build Settings from `GameSettingSwitch` / `GameUiSettingsSection` (accepts optional `gameOverChildren` gated on `showGameOverBanner` and `children` for game-specific Interface toggles; `Hint Button` is shown only when `showActionBar` is on). By default only `Action Bar`, `Game Over Banner`, and desktop `Keyboard Shortcuts` start enabled (`Daily`, `Hint Button`, `Replay Bar`, and mobile `Keyboard Shortcuts` start off via `getDefaultGameUiPrefs()`). Bind active states to live `state` (not stale persisted `prefs`) and use local draft state + explicit Apply for custom numeric dimensions.
- App-wide controls (sound toggle, `LanguageSwitcher`, Offline/PWA menu, `DataRestoreNotice`) live in the shared shell (`Navbar` / `Layout` / `offline-main.tsx`), never in a game's `SettingsPanel`.
- Shared components live under `src/components/{primitives,shell,game,panels}/` (plus top-level `LanguageSwitcher.tsx`), with exported props/interfaces colocated in each component file; import through `@/components` (offline/canvas entries may deep-import one component like `@/components/shell/OfflineGameShell` to keep bundles lean).

## Interaction & Layout

- **Calm defaults & quiet taps**: keep algorithm inspectors, hover previews, and sound off by default; make advanced overlays opt-in. Gate mobile touch placement/preview tooltips behind a long-press (~250 ms) or drag-aim so quick taps stay flicker-free.
- **Clear labels & stable layout**: spelled-out labels (`New Game`, `No-Guess`, `Retry` only when appropriate); one button ↔ one dialog; stats derived from actual generated state; human-playable quick-select presets; no board hover/click states on game over; no first-move vertical jumps (replay bars render disabled at `0/0` from turn 0, dialogs stay jump-free); avoid nested scrollbars inside `SheetDialog` bodies (let `[data-sheet-scroll]` scroll directly); SVG board cards hug their viewport-capped SVG.
- **Pure updaters & render-time resets**: never trigger side effects (sound, haptics, persistence) inside React `setState` updaters (StrictMode runs them twice). Prefer render-time key comparisons (`if (key !== prevKey)`) over `useEffect` for transient UI state (hover, animations, focus, drafts) to avoid 1-frame stale flashes.

## Replay Timeline

Model undo/redo/replay with a single `moves + cursor` timeline (no separate `redoStack`), read `state.cursor` (not `moves.length`) for displayed move counts/announcements, preserve `elapsedMs` across scrubbing (clearing only on branch), render shared `ReplayBar` with a game-scoped `replayKey` directly under `ActionBar`, and highlight the active replay step/action across renderers (auto-scroll horizontally inside scrollable board wells on mobile).

## Instant Web Audio SFX

Use `src/lib/audio.ts` (`playAudioClip`, `preloadAudioClip`, `unlockAudioContext`, handling `"suspended"` and WebKit `"interrupted"` states) with Web Audio `AudioBufferSourceNode` — never `HTMLAudioElement` (triggers OS media controls). Preload bytes on mount, unlock `AudioContext` on user gestures (`pointerdown`/sound toggle), and fire SFX synchronously inside move handlers rather than post-render `useEffect`.

## Scalable Rendering

Switch large/dense grids from SVG to Canvas with `useDevicePixelRatio` for backing-store sizing inside the `requestAnimationFrame` draw loop (never a separate `useEffect` that clears before paint). Gate initial camera framing on `viewport.measured` + `boardKey`, pan by half-delta on viewport resize instead of refitting, and keep DOM/Canvas step transitions in sync via pure step-diff helpers honoring `prefers-reduced-motion`. Track `activeTouchPointerId` on SVG touch boards (guarding `onLostPointerCapture`), cancel long-press on drag (`> 6–8px`), and omit hover handlers when hover preview is off.

## Blind-Playable Boards & A11y

- Canvas boards are out of a11y scope; DOM/SVG boards stay blind-playable: `role="grid"` with `aria-rowcount`/`aria-colcount`, row/column indices, a labelled `aria-describedby` instruction paragraph, one roving tab stop synced to focus, arrows + Home/End/PageUp/PageDown via `src/lib/rovingGrid.ts` (`getGridNavTarget`, wrap-aware), plus `D` describe-board / `J` jump-to-hint shortcuts.
- **Observation parity**: default cell labels, summaries, and announcements report only visible board state (never solver deductions/probabilities/hints); overlay text appears only when that overlay is enabled.
- Game announcements go through the `GamePageFrame` live region (`session.announcement`, built by pure `build*Announcement` helpers in each game's `engine/` with tests); shell feedback (copy/save/offline/replay/route) uses `announce()` from `src/lib/announcer.ts` via `A11yAnnouncer` — never fire both for one event.
- Every game page keeps an accessible `<h1>` via `.game-h1` (sr-only on mobile/standalone), skip links + `<main id="main-content" tabIndex={-1}>`, and route-change focus. `SheetDialog` lets native `showModal()` focus the first control (Close); inline confirmations move/restore focus and cancel on Escape.
- Single-letter shortcuts honor `config.keyboardShortcuts` (Settings opt-out), ignore Shift/repeat/editable targets, and expose `aria-keyshortcuts` on actions.
