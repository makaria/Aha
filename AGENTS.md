# Aha! Project Guidelines

See `docs/ARCHITECTURE.md` for the module map, 5-stage build/PWA pipeline, and game-specific invariants.

## Architecture & Boundaries

- **Router-free game views**: Keep each game's UI in `<Game>View.tsx` accepting `UrlSyncAdapter` and `PersistenceAdapter` so the web app, PWA, and standalone single-file offline HTML (`offline-main.tsx`) share 100% of gameplay code.
- **Auto-discovered game registry**: Export `gameConfig: GameMeta` from `src/games/<slug>/game.config.ts` (import types from `../../config/games.types` without `@/` aliases so Node build scripts can load it). Never hardcode `GAMES` or add unmigrated placeholder games.
- **PWA & versioned public assets**: Never commit hand-maintained `public/manifest.webmanifest` or `public/sw.js` (both are build-generated). Reference runtime `public/` assets through `versionedPublicAsset` (`src/config/publicAssets.ts`), keep `themeColor` aligned with the light-mode icon palette, and keep PWA lifecycle UI (`OfflineMenu`, `PWAUpdatePrompt`) in the shared shell.
- **Dedicated type files**: Define exported TypeScript types and interfaces in dedicated `*.types.ts` (or `types.ts`) files rather than mixing them into runtime modules.
- **Shared primitives & shell UI**: Reuse utilities in `src/lib/`, hooks in `src/hooks/` (including `useSoundPreference` — default muted), and shell primitives in `@/components` instead of duplicating them per game. Keep app-wide controls (sound toggle, Offline/PWA menu) in the shared shell (`Navbar` / `offline-main.tsx`), never inside a game's `SettingsPanel`.
- **Pure state updaters**: Never trigger side effects (sound, haptics, persistence) inside React `setState` updaters (StrictMode runs them twice).

## Styling, Dark Mode & Browser Quirks

- **2-tier semantic color system**: Use semantic tokens from `src/styles/theme.css` (`light-dark()` + Tailwind v4 `@theme`) and scope per-game palettes under `[data-game="<slug>"]` in `src/games/<slug>/<slug>.css` (overriding both `--aha-brand*` and `--color-brand*`). Do not scatter inline `dark:` color utilities.
- **Follow-system dark mode & Light/Dark parity**: Rely on `color-scheme: light dark` (never add a manual theme toggle). Give each game a distinct `body:has([data-game="<slug>"])` background, ensure tactile boards stay bright and readable in Light Mode as well as Dark Mode, and keep `TopBar`, `DesktopSidebar`, and `MobileBottomBar` consistent across puzzle games.
- **TanStack Router traps**: On `<Link>`, split idle and active styles via `inactiveProps` and `activeProps` (no idle color classes in `className`). Pass `resetScroll: false` on in-game search-param updates (`useRouteUrlAdapter`).
- **Browser quirks**: Pair CSS `transform` animations on SVG `<g>` elements with `transform-box: fill-box; transform-origin: center;`. Never set `scrollbar-color` on `:root` (breaks WebKit `<dialog>` flex lists; use `scrollbar-gutter: stable` + right padding instead).
- **Modern native primitives**: Prefer `<dialog closedby="any">` (with Safari backdrop-click fallback and `overscroll-behavior: contain`), `popover="auto"` / `popover="manual"`, and `useSyncExternalStore` for `matchMedia` / shared stores.

## Gameplay UX & Performance

- **Calm defaults**: Keep algorithm inspectors, hover previews, and sound off by default; make advanced overlays opt-in.
- **Clear action labels & states**: Use unambiguous, spelled-out labels (`New Game`, `No-Guess`, `Retry` only when appropriate); map each button 1-to-1 to its dialog; derive displayed stats from actual generated state; keep quick-select presets human-playable; disable board hover/click states on game over; avoid layout jumps in dialogs.
- **Scalable rendering & a11y**: Switch large/dense grids from SVG to Canvas using `useDevicePixelRatio` for backing-store sizing and zoom-safe pointer hit-testing, omit hover handlers when hover preview is off, and respect `prefers-reduced-motion`. Provide ARIA grid roles (`role="grid"`, `<g role="row">`, `role="gridcell"`), keyboard navigation, and `aria-live="polite"` announcements.

## Tooling & Supply Chain

- **Verification**: Any UI, routing, PWA, or offline change must pass `pnpm check:fix`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` (including zero-overflow checks at `375×812` Mobile and `768×1024` iPad).
- **Supply-chain policy**: Preserve `minimumReleaseAge: 4320` and `trustPolicy: no-downgrade` in `pnpm-workspace.yaml`.
