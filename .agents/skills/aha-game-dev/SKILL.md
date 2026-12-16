---
name: aha-game-dev
description: >-
  Step-by-step runbook for building, refactoring, or shipping an Aha! algorithm
  mini-game with shared theming, offline single-file HTML, per-game PWA, and
  Playwright E2E tests. Use when creating or upgrading a game in src/games/.
---

# Aha! Game Development Runbook

## 1. Structure the Game Module & Reuse Shared Primitives

Reuse shared modules before creating game-local code:

- **Shared utilities & config (`src/lib/`, `src/config/`)**: `prng.ts` (`createRng`, `randomSeed`, `getDailyDateString`, `getDailySeed(dateStr, salt)`, `computeDailyStreakFromHistory`), `searchParams.ts` (`parseOptionalNonNegInt`, `buildSearchUrl` for lazy share URLs preserving unrelated query keys), `audio.ts` (`getAudioContext`, `playTone`, `playAudioClip`, `preloadAudioClip`, `unlockAudioContext` — handles WebKit `"interrupted"` state and decodes both fetched URLs and inlined `data:` URIs for offline HTML; prefer compact mono `22.05 kHz` MP3 SFX assets over `HTMLAudioElement` or fragile noise synthesis), `haptics.ts` (`vibrate`), `idb.ts` (self-healing `runTx` retry on closed/evicted iOS Safari connections), `kvStore.ts` (`KeyValueStore`, `idbKeyValueStore`, `createInMemoryKeyValueStore`), `gamePersistence.ts` (`createGamePersistence`, `createInMemoryPersistence`, `bestWinValue`, `DEFAULT_HISTORY_LIMIT = 100`), and `publicAssets.ts` (`versionedPublicAsset` for any runtime `public/` asset URLs).
- **Shared hooks (`src/hooks/`)**: `useGameSession.ts` (queued URL-sync echo suppression, Back/Forward sync, hydration-safe serialized config writes, history capping), `useGameTimer.ts` (`running`-driven stopwatch with `visibilitychange` auto-pause and flush-on-cleanup), `useRouteUrlAdapter.ts` (`{ search, pushSearch }` with `resetScroll: false`), `useGamePageLayout.ts` (closed-by-default desktop sidebar/sheet state + `lg` hand-off, guarded by `desktopSidebar`), `useDevicePixelRatio.ts` (reactive DPR tracking for Canvas boards under browser zoom), `useSoundPreference.ts`, `useGameShortcuts.ts` (ignores `dialog:modal` and light-dismiss popovers only), `useShare.ts` (`{ preferNativeShare: true }` on every `"Share"` button — reserve clipboard-only for explicit `"Copy ..."` items; uses `navigator.share` / `canShare`, treats user `AbortError` as a no-op instead of clipboard fallback, and omits non-HTTP `file://` URLs from `shareData.url`), and `useShareMeta.ts`.
- **Shared shell UI (`@/components`)**: `GamePageFrame` (unified page skeleton owning `GameTopBar`, uniform `max-w-3xl` play-column bars, `GameOverBanner` at `top-3`/`bottom-3`, `ReplayBar`, optional `Inspector`, closed-by-default `DesktopSidebar`, `DesktopSidebarToggles` with `History` before `Settings`, `MobileBottomBar`, and Settings/History/Guide `SheetDialog`s), `GameActionBar` (shared full-width action strip), `GameOverBanner`, `ReplayBar`, `SheetDialog`, `OfflineGameShell`, `GameHistoryPanel`, `Button` (use `active` prop instead of overriding `bg-`/`border-`/`text-` in `className`), `SoundToggleButton`. Keep `OfflineMenu` (mounted once) and `PWAUpdatePrompt` in the shared shell (`Layout` / `Navbar`), never duplicated in game views.
- **Pre-code UX contract**: Before writing JSX, verify every button has a spelled-out label (no cryptic acronyms), maps 1-to-1 to a unique action/dialog, explains non-obvious modes via tooltips/hints, derives displayed board stats and `SettingsPanel` active states from live `state` (with draft+Apply for custom numeric inputs), builds share URLs lazily via `buildSearchUrl`, keeps quick-select presets human-playable, disables dead board hover/click states on game over, uses a `moves + cursor` timeline (reading `state.cursor` for displayed move counts) with shared `ReplayBar` disabled at `0/0` from turn 0 (zero first-move vertical jump) plus replay-step tile highlighting, gates mobile touch placement tips behind long-press (~250 ms) or drag-aim, and preloads SFX / unlocks `AudioContext` on `pointerdown` / fires win SFX synchronously inside move handlers.

Organize `src/games/<slug>/` cleanly (putting exported types/interfaces in dedicated `*.types.ts` / `types.ts` files):

- `engine/`: pure TypeScript game state, AI/algorithm logic, `daily.ts` (owning salt, date-to-seed, `isDaily`, streak, with an injectable clock), `controller.ts` / `inputIntent.ts` (shared across SVG/Canvas renderers), serialization, storage, sound, and unit tests (`*.test.ts`). Avoid circular imports between evaluator and trace helpers.
- `hooks/`: session hook (`use<Game>Session.ts`) built on `useGameSession` (pure URL codec, `UrlSyncAdapter`, `PersistenceAdapter`), keeping side effects (sound/haptics/persistence) outside `setState` updaters and skipping heavy analysis when Inspector overlays are off.
- `components/`: group into `board/`, `controls/`, `panels/`, and `dialogs/`.
- `<slug>.css` (and `styles/`): game-specific token overrides scoped to `[data-game="<slug>"]`. Global semantic tokens live in `src/styles/theme.css` (imported by `src/index.css`). Override both `--aha-brand*` and `--color-brand*` (`--color-brand: var(--aha-brand)`, etc.) so Tailwind v4 `@theme` utilities and shared `ReplayBar` (`accent-brand`) pick up the per-game palette, and ensure custom board themes are bright/readable in Light Mode as well as Dark Mode via `light-dark()`.
- `search.ts`: TanStack Router `validateSearch` schema for the game route's search parameters.
- `game.config.ts`: exports `gameConfig: GameMeta` (imported from `../../config/games.types`, no `@/` alias so Node scripts can import it directly). Align `themeColor` with the game's light-mode icon palette (used in light `<meta name="theme-color">`, per-game manifest, and offline HTML).
- `<Game>View.tsx`: router-free game UI root rendering `<GamePageFrame>` (`topBar`, `guide`, `board`, `gameOverBanner`, `actionBar`, `replay`, optional `inspector`, `renderSettings`, `renderHistory`; pass `desktopSidebar={false}` for wide centered-cabinet games). Keep SVG board card widths hugging their viewport-capped SVG rather than stretching with empty side padding.
- `<Game>.tsx`: thin TanStack Router wrapper passing `UrlSyncAdapter` (`{ search, pushSearch }`) via `useRouteUrlAdapter`.
- `offline-main.tsx`: standalone entry wrapping `<Game>View urlAdapter={NOOP_URL_ADAPTER}` inside `OfflineGameShell`.

## 2. Wire Registry, PWA & Offline Build

1. Add `src/games/<slug>/game.config.ts`, register the route literal in `GameRoutePath` (`src/config/games.types.ts`) and `src/router.tsx`, and update `src/config/games.test.ts` (route lookup and `themeColor` assertions; the test suite also verifies all icon paths exist in `PUBLIC_ASSET_VERSIONS`). (`src/config/games.ts`, `src/config/games.node.ts`, `vite.config.ts`, `scripts/prerender.mjs`, `scripts/build-offline.mjs`, and `scripts/build-sw.mjs` auto-discover it — no manual `offline/<slug>.html` or `package.json` edits needed.)
2. Add `192×192`, `512×512`, and `.svg` icons under `public/icons/` (`<slug>.svg`, `<slug>-192.png`, `<slug>-512.png`). `publicAssetVersioningPlugin` (`vite.config.ts`), `scripts/prerender.mjs`, and `src/config/manifest.ts` automatically append `?v=<hash>` to these URLs.
3. Verify `vite.config.ts` (`build.manifest: true`, `gameManifestsPlugin`, and Rolldown `vendor-react` / `vendor-router` `codeSplitting.groups` on client builds), `scripts/prerender.mjs` (reads `dist/.vite/manifest.json` keyed by dynamic entry `src/games/<slug>/` to inject `<link rel="modulepreload">`, stylesheet preloads, and `data-boot-shell="game"` into `dist/<Route>/index.html`, then deletes `dist/.vite/`), `node scripts/build-offline.mjs`, and `node scripts/build-sw.mjs` (`sw.template.js` uses `PRECACHE_CONCURRENCY = 3` and `cache: "default"` for immutable hashed entries) emit the per-game manifest (with trailing-slash `start_url`/`shortcuts` and stable `id`/`scope`), static PWA shell (`src/main.tsx` awaits `router.load()` before replacing the boot shell), virtual single-file `dist/offline/<slug>.html`, and revisioned `dist/sw.js` + `dist/pwa-version.json` (never commit manual `public/manifest.webmanifest` or `public/sw.js`; single-game standalone PWA lock is handled automatically by `Layout` / `Navbar` / `usePWAInstall`).

## 3. Verify Before Finishing

1. Format, lint, typecheck, and unit-test:
   `pnpm check:fix && pnpm test` (or `./node_modules/.bin/vp check --fix && ./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/vp test run`)
2. Build client, SSR prerender, standalone offline HTMLs, and service worker:
   `pnpm build` (or `./node_modules/.bin/vp build && ./node_modules/.bin/vp build --ssr src/entry-server.tsx --outDir dist-ssr && node scripts/prerender.mjs && node scripts/build-offline.mjs && node scripts/build-sw.mjs`)
3. Add/run Playwright E2E smoke tests in `e2e/<slug>.spec.ts` (note `pnpm test:e2e` also runs `e2e/pwa.spec.ts`, validating offline precaching, manifests with trailing-slash `start_url`/`shortcuts`, per-game boot shells and chunk/CSS preloads, `dist/.vite` absence, head metadata sync, and single-game standalone lock across all registered games), covering:
   - Core play loop, Undo/Reset, URL sync, and zero console/page errors.
   - Settings/difficulty/grid-size switching (including SVG ↔ Canvas if applicable).
   - Native `<dialog>` and `popover` interactions.
   - Reproduce and verify URL-sync, scroll, history, and browser-zoom bugs against the served web app (`vp preview`), not only `dist/offline/*.html`, because offline HTML uses `NOOP_URL_ADAPTER` and bypasses TanStack Router.
   - Per-game PWA manifest and `file://` standalone offline HTML.
   - Automatic system dark mode (`emulateMedia({ colorScheme: "dark" })`).
   - Responsive zero-overflow layout checks at **Mobile (`375×812`)** and **iPad (`768×1024`)** while active play/timeline controls are visible.
   - Cross-game layout & pressed-state checks (`e2e/shell-consistency.spec.ts`): verify `[data-game-slot="top-bar"]`, `action-bar`, `replay-bar`, and `bottom-bar` share identical widths at `375×812` and `768×1024`, bars cap at `max-w-3xl` (`<= 768px`) on desktop (`1280×720`), `DesktopSidebar` starts closed, and pressed toggle buttons actually change computed CSS (`not.toHaveCSS`).
4. Run a **Visual & Heuristic UX Audit** across **Desktop (`1280×800`)**, **iPad (`768×1024`)**, and **Mobile (`375×812`)** in Light & Dark modes (initial, mid-game, game-over banner, Settings, and 20+ History items):
   - Visually inspect screenshots for clipping, above-the-fold fit, Light-mode board brightness and Dark-mode contrast, duplicate controls, emoji inconsistency, and touch targets (`≥ 36px` on touch viewports).
   - Verify interactive states across `ready`, `playing`, `win`, and `lose` (no dead hover/pointer states after game over, zero first-move vertical layout shift, clean quick-tap touch interactions without stray tooltips), and ensure every Settings toggle gives immediate visible feedback.
   - Tip: For fast layout/visual audits without binding a preview server port, point headless Playwright directly at `file://<repo>/dist/offline/<slug>.html` (validates both layout and the single-file offline bundle; still use `vp preview` for router/URL/scroll/zoom behavior).
