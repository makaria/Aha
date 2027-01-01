---
name: aha-game-dev
description: >-
  Step-by-step runbook for building, refactoring, or shipping an Aha! algorithm
  mini-game with shared theming, offline single-file HTML, per-game PWA, and
  Playwright E2E tests. Use when creating or upgrading a game in src/games/.
---

# Aha! Game Development Runbook

Order of operations for adding or upgrading a game in `src/games/<slug>/`. Full conventions and rationale live in the repo docs — load only the topic needed:

- [docs/README.md](../../../docs/README.md) — repo map
- [docs/game-seam.md](../../../docs/game-seam.md) — views/session/snapshots/storage
- [docs/i18n.md](../../../docs/i18n.md) — catalogs, locales, per-language artifacts
- [docs/styling.md](../../../docs/styling.md) — tokens, `cn()`, native primitives
- [docs/ux-a11y.md](../../../docs/ux-a11y.md) — shell, replay, SFX, a11y conventions
- [docs/build-and-pwa.md](../../../docs/build-and-pwa.md) — build/PWA/offline pipeline

## 1. Scaffold the Game Module

Reuse shared modules before writing game-local code: [references/shared-modules.md](references/shared-modules.md).
Pre-code UX/a11y checklist: [references/ux-checklist.md](references/ux-checklist.md).

Create `src/games/<slug>/` (colocate exported component props in each component file; keep shared engine/domain types in `types.ts` / `*.types.ts`; details in [references/module-layout.md](references/module-layout.md)):

- `engine/` — pure TS state/AI, `daily.ts`, `controller.ts` / `inputIntent.ts`, `a11y.ts`, serialization, storage, sound, tests in `engine/tests/`. Split big engines into `engine/{state,board,cat,solver}/` with their own README.
- `hooks/use<Game>Session.ts` — wraps `useGameSession` (lenient + strict search parsers, `UrlSyncAdapter`, `PersistenceAdapter`); side effects stay outside `setState` updaters.
- `components/{board,controls,dialogs,panels}/` — board/renderers, action bar, guide/history/settings panels; `GamePageFrame` owns the shell.
- `search.ts` — lenient `parse<Game>SearchParams` (live URLs) + strict `parse<Game>Search` (restored snapshots).
- `game.config.ts` — `gameConfig: GameMeta` (imports `../../config/games.types` without `@/`).
- `README.md` — modes, module map, snapshot params, fragile invariants, verification entry points.
- i18n — add `game.<camelSlug>.*` keys to every catalog (`en` values equal `game.config.ts` metadata); `getGameCopy` (`src/i18n/gameCopy.ts`) derives `game.<camelSlug>.meta.*` dynamically from `game.slug`.
- `<Game>View.tsx` (router-free, renders `GamePageFrame`), `<Game>.tsx` (router wrapper via `useRouteUrlAdapter`), `offline-main.tsx` (pins build locale, wraps `View` in `OfflineGameShell`).
- `assets/`, `<slug>.css` + `styles/` (theme tokens scoped to `[data-game="<slug>"]`).

## 2. Wire Registry, PWA & Offline Build

1. Register the route literal in `GameRoutePath` (`src/config/games.types.ts`) and `src/router.tsx`; add the row to the Games index in `docs/README.md`; update `src/config/games.test.ts` (route lookup + `themeColor`; icon paths must be in `PUBLIC_ASSET_VERSIONS`). `src/i18n/catalog.test.ts` enforces metadata equality, completeness, and placeholder parity across locales.
2. Add `public/icons/<slug>.svg`, `<slug>-192.png`, `<slug>-512.png`; URLs are auto-versioned (`?v=<hash>`).
3. Everything else is auto-discovered from `game.config.ts` + locale metadata: manifest emission (per locale), prerender `dist/<Route>/index.html`, offline `dist/offline/<slug>[.<locale>].html`, and `dist/sw.js`. No manual `offline/<slug>.html` or `package.json` edits; never commit generated `public/manifest.webmanifest` or `public/sw.js`. Details: [docs/build-and-pwa.md](../../../docs/build-and-pwa.md), [docs/i18n.md](../../../docs/i18n.md).

## 3. Verify Before Finishing

1. Format/lint/typecheck/unit tests: `pnpm check:fix && pnpm test`
2. Full build (client + SSR prerender + offline HTMLs + SW): `pnpm build`
3. Add `e2e/<slug>.spec.ts` and run `pnpm test:e2e`; follow the E2E and visual-audit checklist in [references/verification.md](references/verification.md).
