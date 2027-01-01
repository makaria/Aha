# Game Module Layout Details

Organize `src/games/<slug>/` cleanly; colocate exported component props in each component file and keep shared engine/domain types in `types.ts` / `*.types.ts`.

## `engine/`

- Pure TypeScript game state, AI/algorithm logic, `daily.ts` (owning salt, date-to-seed, `isDaily`, streak, injectable clock), `controller.ts` / `inputIntent.ts` (shared across SVG/Canvas renderers), `a11y.ts` (`build*Announcement` helpers), serialization, storage, sound, and unit tests in `engine/tests/*.test.ts`.
- Split big engines into subfolders with their own README: `engine/state/` (bit-packed snapshot codec shared by URL + history), `engine/board/` (board generator + Worker bridge, e.g. Chat Noir), `engine/cat/` (tiered AI, Apex under `cat/apex/`), `engine/solver/` (GF(2) / CSP solvers).
- Avoid circular imports between evaluator and trace helpers.

## `hooks/`

Session hook (`use<Game>Session.ts`) built on `useGameSession` (pure URL codec, lenient `parse*SearchParams` + strict `parse*Search`, `UrlSyncAdapter`, `PersistenceAdapter`). Keep side effects (sound/haptics/persistence) outside `setState` updaters and skip heavy analysis when Inspector overlays are off.

## `components/`

Group into `board/`, `controls/`, `panels/`, and `dialogs/` (Chat Noir adds `cat/` for sprites/animations and `board/boardGeometry.ts` for the shared SVG/Canvas cell-center context). Colocate exported component props in each component file.

## `assets/`, styles

- Game-specific art/SFX in `assets/`; token overrides in `<slug>.css` + `styles/` scoped to `[data-game="<slug>"]`.
- Global semantic tokens live in `src/styles/theme.css` (imported by `src/index.css`).
- Override both `--aha-brand*` and `--color-brand*` (`--color-brand: var(--aha-brand)`, etc.) so Tailwind v4 `@theme` utilities and shared `ReplayBar` (`accent-brand`) pick up the per-game palette.
- Keep custom board themes bright/readable in Light Mode as well as Dark Mode via `light-dark()`.

## `search.ts`

TanStack Router `validateSearch` schema for the route's search parameters, exporting a lenient `parse<Game>SearchParams` (live URLs) and a strict `parse<Game>Search` (restored snapshots, throws `ParseError` via `src/lib/parse.ts`).

## `README.md`

Game-level architecture: gameplay modes, module map, URL/history snapshot params, fragile invariants, verification entry points, and links to `engine/*/README.md` deep dives (mirror `src/games/chat-noir/README.md`).

## `game.config.ts`

Exports `gameConfig: GameMeta` imported from `../../config/games.types` (no `@/` alias so Node scripts can import it directly). Align `themeColor` with the game's light-mode icon palette (used in light `<meta name="theme-color">`, per-game manifest, and offline HTML).

## i18n

Put all user-facing copy in `src/i18n/catalogs/en.ts` (mirror keys/placeholders in `zh-CN`/`zh-TW`), render via `useT()` / `useMessage()`, and return `Message` / `Translate` from pure engine code; `getGameCopy` (`src/i18n/gameCopy.ts`) derives `game.<camelSlug>.meta.*` dynamically from `game.slug`.

## `<Game>View.tsx`

Router-free UI root rendering `<GamePageFrame>` (`topBar`, `guide`, `board`, `gameOverBanner`, `actionBar`, `replay`, optional `inspector`, `renderSettings`, `renderHistory`, `liveAnnouncement`, `uiPrefs`; pass `desktopSidebar={false}` for wide centered-cabinet games). Keep SVG board card widths hugging their viewport-capped SVG rather than stretching with empty side padding.

## `<Game>.tsx`

Thin TanStack Router wrapper passing `UrlSyncAdapter` (`{ search, pushSearch }`) via `useRouteUrlAdapter`.

## `offline-main.tsx`

Standalone entry pinning the build locale via `pinLocale(OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG)` (from `virtual:offline-locale`) and wrapping `<Game>View urlAdapter={NOOP_URL_ADAPTER} standalone />` inside `<OfflineGameShell title={copy.title}>`, with copy read through `useGameCopy(gameConfig)` / `useT()`.
