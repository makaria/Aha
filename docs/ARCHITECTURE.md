# Aha! Architecture

A concise map of module boundaries, the 5-stage build/PWA pipeline, and game-specific invariants. For step-by-step instructions on adding or upgrading a game, see [aha-game-dev/SKILL.md](../.agents/skills/aha-game-dev/SKILL.md).

## Repository Layout

| Path                | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/config/`       | Auto-discovered game registry (`games.ts`, `games.node.ts`), manifest builders (`manifest.ts`), and `public/` asset hashing (`assetVersion.ts`, `publicAssets.ts`, `publicAssets.node.ts`).                                                                                                                                                                                                                                                                                                                              |
| `src/lib/`          | Pure shared utilities: seeded PRNG & daily helpers (`prng.ts`), URL search-param helpers (`searchParams.ts`: `parseOptionalNonNegInt`, `buildSearchUrl`), WebAudio tones & clip playback (`audio.ts`: `playTone`, `playAudioClip`, `preloadAudioClip`, `unlockAudioContext`), haptics (`haptics.ts`), self-healing IndexedDB (`idb.ts`: `runTx`) + `KeyValueStore` (`kvStore.ts`), persistence (`gamePersistence.ts`), PWA lifecycle manager (`pwaManager.ts`), and geometry/combinatorics (`geometry.ts`, `random.ts`). |
| `src/hooks/`        | Shared React hooks: session/URL/history lifecycle (`useGameSession.ts`), pause-safe stopwatch (`useGameTimer.ts`), TanStack search adapter (`useRouteUrlAdapter.ts`), responsive sidebar/sheet hand-off (`useGamePageLayout.ts`), zoom-aware Canvas DPR (`useDevicePixelRatio.ts`), sound (`useSoundPreference.ts`), shortcuts (`useGameShortcuts.ts`), sharing/meta (`useShare.ts`, `useShareMeta.ts`), and PWA hooks (`usePWA.ts`, `usePWAInstall.ts`).                                                                |
| `src/components/`   | Shared shell & UI primitives (`Layout`, `Navbar`, `Footer`, `OfflineMenu`, `PWAUpdatePrompt`, `GamePageFrame`, `GameTopBar`, `GameActionBar`, `GameOverBanner`, `DesktopSidebar`, `DesktopSidebarToggles`, `MobileBottomBar`, `ReplayBar`, `SheetDialog`, `OfflineGameShell`, `GameHistoryPanel`, `SoundToggleButton`, `Button`).                                                                                                                                                                                        |
| `src/styles/`       | 2-tier semantic theme tokens (`theme.css`, imported by `src/index.css`) and native `<dialog>` / `[popover]` overlay styles (`overlays.css`).                                                                                                                                                                                                                                                                                                                                                                             |
| `src/pages/`        | Top-level route pages (`Home.tsx`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/games/<slug>/` | Self-contained game module: `game.config.ts`, `search.ts`, `<Game>View.tsx`, `<Game>.tsx`, `offline-main.tsx`, `engine/`, `hooks/`, `components/`, and `<slug>.css`.                                                                                                                                                                                                                                                                                                                                                     |
| `public/`           | Static icons and images; all URLs are content-hashed (`?v=<hash>`) at build time.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `scripts/`          | Node build scripts: `prerender.mjs`, `build-offline.mjs`, `build-sw.mjs` + `sw.template.js`, and asset extraction (`extract-chat-noir-cat.py`).                                                                                                                                                                                                                                                                                                                                                                          |
| `e2e/`              | Playwright end-to-end specs per game plus `pwa.spec.ts` (offline precaching, manifests, head sync, standalone lock).                                                                                                                                                                                                                                                                                                                                                                                                     |

## 5-Stage Build & Auto-Discovery Pipeline

Each game exposes `src/games/<slug>/game.config.ts` (`export const gameConfig: GameMeta`, importing types from `../../config/games.types` without `@/` aliases). `src/config/games.ts` (`import.meta.glob`) and `src/config/games.node.ts` auto-discover all games so `pnpm build` fans out without hardcoded game lists:

```mermaid
flowchart LR
  Cfg["src/games/<slug>/game.config.ts"] --> NodeDisc["src/config/games.node.ts"]
  Cfg --> ViteDisc["src/config/games.ts"]
  NodeDisc --> Stage1["1. Client Build (vite.config.ts)"]
  ViteDisc --> Stage2["2. SSR Bundle (entry-server.tsx -> dist-ssr)"]
  Stage1 --> Stage3["3. Prerender (scripts/prerender.mjs)"]
  Stage2 --> Stage3
  NodeDisc --> Stage4["4. Offline HTMLs (build-offline.mjs)"]
  NodeDisc --> Stage5["5. Service Worker (build-sw.mjs)"]
  Stage3 --> Stage5
```

1. **Client build (`vite.config.ts`)**: Splits `vendor-react` and `vendor-router` via Rolldown `codeSplitting.groups` and emits `dist/.vite/manifest.json` (`build.manifest: true`) for `scripts/prerender.mjs`; `publicAssetVersioningPlugin` exposes `virtual:public-asset-versions` and rewrites `public/` URLs in HTML with `?v=<hash>`; `gameManifestsPlugin` serves/emits `manifest.webmanifest` and `manifests/<slug>.webmanifest` with trailing-slash `start_url`/`shortcuts` and stable `id`/`scope`.
2. **SSR bundle (`vp build --ssr src/entry-server.tsx --outDir dist-ssr`)**: Exports `render()` and `GAMES` for static prerendering.
3. **Prerender & per-game PWA shells (`scripts/prerender.mjs`)**: Renders `/` into `dist/index.html`, writes `dist/404.html` for static-host SPA fallback, and emits `dist/<Route>/index.html` per game with dedicated manifest, versioned icons, light `theme-color`, OG/Twitter metadata, per-game `<link rel="modulepreload">` / stylesheet preloads from `dist/.vite/manifest.json`, and an inline `data-boot-shell="game"` splash (kept visible until `router.load()` resolves in `src/main.tsx`), then deletes `dist/.vite/`.
4. **Standalone offline HTMLs (`scripts/build-offline.mjs` + `vite.offline.config.ts`)**: Generates virtual single-file `dist/offline/<slug>.html` bundles via `vite-plugin-singlefile` (no hand-maintained HTML entries).
5. **Revisioned Service Worker (`scripts/build-sw.mjs` + `scripts/sw.template.js`)**: Hashes `dist/` assets (excluding `offline/`, `.vite/`, `sw.js`, `pwa-version.json`, and `404.html`) into `dist/sw.js` and `dist/pwa-version.json`; `sw.template.js` precaches immutable hashed assets with `cache: "default"` at concurrency 3.

## Router-Free Game Seam

Gameplay UI lives in `<Game>View.tsx` and accepts `UrlSyncAdapter` + `PersistenceAdapter` so the web app, installed PWA, and single-file offline HTML run 100% of the same gameplay code:

```mermaid
flowchart LR
  Web["Web / PWA (<Game>.tsx + useRouteUrlAdapter)"] --> View["<Game>View.tsx"]
  Offline["Offline HTML (offline-main.tsx + OfflineGameShell + NOOP_URL_ADAPTER)"] --> View
  View --> Hook["use<Game>Session -> useGameSession"]
  Hook --> Store["gamePersistence / kvStore (IndexedDB)"]
```

- `useRouteUrlAdapter` passes `resetScroll: false` on search-param updates so moves never reset scroll when zoomed or scrolled.
- `useGameSession` handles queued URL-sync echo suppression (bounded URL push queue), browser Back/Forward sync, safe async IndexedDB hydration with hydration-gated serialized config writes, local active-session persistence across reloads (keeping live play URLs move-free while Share lazily encodes full replay URLs), and history capping (`DEFAULT_HISTORY_LIMIT`).

## PWA Lifecycle, Single-Game Lock & Public Asset Versioning

- **Offline precaching & opt-in updates** (`src/lib/pwaManager.ts`, `src/hooks/usePWA.ts`, `src/components/PWAUpdatePrompt.tsx`): Registers `sw.js` with `updateViaCache: "none"`. Update checks are manual or opt-in (`autoCheckUpdates`), surfacing a non-intrusive `popover="manual"` toast; secondary tabs clear update banners on `controllerchange`.
- **Suite vs. single-game standalone lock** (`src/hooks/usePWAInstall.ts`, `Layout.tsx`, `Navbar.tsx`, `OfflineMenu.tsx`): Launching an installed per-game PWA locks navigation to that game via `sessionStorage` (`?launch=suite` keeps suite shortcuts unlocked), and `appinstalled` only activates single-game lock when `detectInstalled()` is true (never hijacking a normal browser tab). After SPA navigation, `OfflineMenu` offers a reload-to-install action so Safari reads the active game's manifest and icon from a fresh document load.
- **Public asset versioning** (`src/config/assetVersion.ts`, `src/config/publicAssets.ts`, `src/config/publicAssets.node.ts`): Appends deterministic 8-char SHA-256 `?v=<hash>` query strings to all `public/` files across HTML, manifests, and runtime components (`versionedPublicAsset`).

## 2-Tier Semantic Theming

- **Global tokens (`src/styles/theme.css`)**: Defines `:root` `--aha-*` custom properties using `light-dark()` (with `@media (prefers-color-scheme: dark)` fallback) and maps them to Tailwind v4 `@theme` `--color-*` tokens (`bg-canvas`, `bg-surface`, `bg-subtle`, `text-ink`, `border-line`, `bg-brand`, etc.).
- **Per-game palettes (`src/games/<slug>/<slug>.css`)**: Scoped to `[data-game="<slug>"]` (overriding both `--aha-brand*` and `--color-brand*`) plus `body:has([data-game="<slug>"])` page backgrounds.
- **Native overlays (`src/styles/overlays.css`)**: Styles `<dialog closedby="any">`, `[popover="auto"]` (`.aha-popover` with CSS Anchor Positioning), and `.aha-update-toast` (`popover="manual"`).

## Game-Specific Invariants

| Game              | Fragile Local Invariants                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chat Noir**     | Keep `catFrames.ts` pure SVG path strings and instantiate/cache `Path2D` lazily in browser-only code (SSR safety); gate step animations on derived `(boardKey, cursor)` state for zero 1-frame flash; keep `INF` (not `1`) capacities on inter-vertex and border→sink edges in `computeMinVertexCut`; pass `prevCatIdx` to `computeWhatIfPreview` and `traceCatThought` so Hard-mode backtrack penalty matches `playTurn`; regenerate Flash vector frames via `scripts/extract-chat-noir-cat.py`; switch SVG ↔ Canvas above 300 cells with `useDevicePixelRatio`.    |
| **Mine Sweeper**  | Route both DOM grid and Canvas interactions through `engine/inputIntent.ts` so game-over, flag, and chord guards stay identical; never promote fallback `interiorProbability` to guaranteed safe/mine unless `TankResult.interiorExact` is true; preserve `elapsedMs` across `seekStep` scrubbing (clearing only on branch); exclude `firstClickIdx` from `boardAnimation` `boardKey` so the `0→1` opening move animates; keep `24px` Expert tiles fitting `768px` iPad with zero horizontal overflow; reset board scroll/focus on preset or seed changes.           |     |
| **Lava Fountain** | Keep GF(2) solving synchronous (`useMemo`, no Web Worker) up to `16×16`; use a `moves + cursor` timeline for replay scrubbing (no Undo/Redo buttons); avoid 32-bit cell bitmasks in wrap topology dedup (fails above 32 cells); reject all-zero `?b=` URLs in play mode; size portrait grids with `width: min(100%, calc(maxH * cols / rows))` alongside `aspectRatio`; preserve `Forge` mode state across topology and grid-size changes; verify any solver change against the independent naive GF(2) reference test in `engine/tests/solver.correctness.test.ts`. |     |
