# Build, PWA & Release Pipeline

Each game exposes `src/games/<slug>/game.config.ts` (`export const gameConfig: GameMeta`, importing types from `../../config/games.types` without `@/` aliases so Node scripts can load it). `src/config/games.ts` (`import.meta.glob`) and `src/config/games.node.ts` auto-discover all games, and `src/i18n/catalogRegistry.ts` / `locales.node.ts` auto-discover locales, so `pnpm build` fans out without central lists.

## 5-Stage Build (`pnpm build`)

1. **Client build (`vite.config.ts`)**: Splits `vendor-react` / `vendor-router` via Rolldown `codeSplitting.groups`; emits `dist/.vite/manifest.json` (`build.manifest: true`) for prerender; `publicAssetVersioningPlugin` exposes `virtual:public-asset-versions` and appends `?v=<hash>` to `public/` URLs; `gameManifestsPlugin` rewrites the root `<link rel="manifest">` in `index.html` with `base` and serves/emits root and per-game manifests for every locale with explicit base-prefixed `start_url`/`shortcuts` (`<base>`, `<base><Route>/`, `<base><Route>/?launch=suite`), `id`/`scope` (`<base>`, `<base><Route>`), and light `themeColor`.
2. **SSR bundle (`vp build --ssr src/entry-server.tsx --outDir dist-ssr`)**: Exports `render()` and `GAMES` for static prerendering.
3. **Prerender (`scripts/prerender.mjs`)**: Renders `/` → `dist/index.html`, writes `dist/404.html` for static-host SPA fallback, and emits `dist/<Route>/index.html` per game (dedicated manifest, versioned icons, `theme-color`, OG/Twitter metadata, `modulepreload`/CSS preloads from `dist/.vite/manifest.json`, inline `data-boot-shell="game"` splash kept until `router.load()` resolves in `src/main.tsx`). All template replacements use `assertReplace` and `escapeHtml` from `src/config/buildUtils.node.ts`. Prerendered HTML stays English; runtime head/manifest hooks swap locale after hydration.
4. **Standalone offline HTMLs (`scripts/build-offline.mjs` + `vite.offline.config.ts`)**: Loops `games × locales` into virtual single-file `dist/offline/<slug>.html` (`en`) or `dist/offline/<slug>.<locale>.html` via `vite-plugin-singlefile` — no hand-maintained HTML entries. `OFFLINE_LOCALE` selects the catalog injected through `virtual:offline-locale`; the virtual head uses that locale's `lang`/title/description and the offline entry pins the catalog directly (no lazy loader).
5. **Service Worker (`scripts/build-sw.mjs` + `scripts/sw.template.js`)**: Maps non-default locale catalog sources to emitted chunks (`LOCALE_CHUNKS`), hashes `dist/` assets (excluding `offline/`, `.vite/`, `sw.js`, `pwa-version.json`, `404.html`, locale catalog chunks) into `dist/sw.js` + `dist/pwa-version.json`, then removes `dist/.vite/`. `sw.template.js` precaches immutable hashed assets (`cache: "default"`, concurrency 3) plus only the install-time locale chunk (page-driven `CACHE_LOCALE` updates it), and resolves browser languages with exact-then-unique-base matching kept in sync with `catalogRegistry.ts`.

Never commit hand-maintained `public/manifest.webmanifest` or `public/sw.js` (generated so hashes/manifests/precache lists stay in sync), and never ship `dist/.vite/`.

## PWA Lifecycle & Single-Game Lock

- **Offline precaching & opt-in updates** (`src/lib/pwaManager.ts`, `src/hooks/usePWA.ts`, `src/components/PWAUpdatePrompt.tsx`): Registers `sw.js` with `updateViaCache: "none"`. Update checks are manual or opt-in (`autoCheckUpdates`); a non-intrusive `popover="manual"` toast surfaces updates, and secondary tabs clear banners on `controllerchange`.
- **Suite vs. single-game standalone lock** (`src/lib/pwaInstallManager.ts`, `src/hooks/usePWAInstall.ts`, `src/hooks/useRouteManifest.ts`, `Layout.tsx`, `Navbar.tsx`, `OfflineMenu.tsx`): Launching an installed per-game PWA locks navigation to that game via `sessionStorage` (`?launch=suite` keeps suite shortcuts unlocked); `appinstalled` only locks when `isStandalonePWA()` is true (never hijacking a normal browser tab). In standalone mode, `useRouteManifest` skips swapping `<link rel="manifest">` and Apple install tags so iOS/WebKit never re-evaluates a narrower scope mid-session. After SPA navigation in a browser tab, `OfflineMenu` offers reload-to-install so Safari reads the active game's manifest/icon from a fresh load.
- **Public asset versioning** (`src/config/assetVersion.ts`, `publicAssets.ts`, `publicAssets.node.ts`): Deterministic 8-char SHA-256 `?v=<hash>` appended to all `public/` files across HTML, manifests, and runtime components (`versionedPublicAsset`).

## Supply Chain

Keep `minimumReleaseAge: 4320` and `trustPolicy: no-downgrade` in `pnpm-workspace.yaml`.
