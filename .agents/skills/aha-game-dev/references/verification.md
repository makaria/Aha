# Verification & Visual Audit

## Commands

1. Format, lint, typecheck, unit tests:
   `pnpm check:fix && pnpm test`
   (fallback: `./node_modules/.bin/vp check --fix && ./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/vp test run`)
2. Full build (client + SSR prerender + offline HTMLs + SW):
   `pnpm build`
   (fallback: `./node_modules/.bin/vp build && ./node_modules/.bin/vp build --ssr src/entry-server.tsx --outDir dist-ssr && node scripts/prerender.mjs && node scripts/build-offline.mjs && node scripts/build-sw.mjs`)
3. Playwright E2E: `pnpm test:e2e`

## Playwright Specs

- `e2e/pwa.spec.ts` — offline precaching, localized manifests with trailing-slash `start_url`/`shortcuts`, per-game boot shells and chunk/CSS preloads, `dist/.vite` absence, head metadata sync, single-game standalone lock across all registered games.
- `e2e/a11y.spec.ts` — keyboard-only play, skip link/route focus, announcements, observation parity, shortcut opt-out.
- `e2e/shell-consistency.spec.ts` — cross-game skeleton consistency.
- `e2e/<slug>.spec.ts` — your game's smoke tests, covering:
  - Core play loop, Undo/Reset, URL sync (including snapshot codec restore of an older link), zero console/page errors.
  - Settings/difficulty/grid-size switching (including SVG ↔ Canvas if applicable) and per-game Interface toggles (`GameUiSettingsSection`).
  - Native `<dialog>` and `popover` interactions.
  - URL-sync, scroll, history, and browser-zoom bugs verified against the served web app (`vp preview`), not only `dist/offline/*.html` — offline HTML uses `NOOP_URL_ADAPTER` and bypasses TanStack Router.
  - Per-game PWA manifest and `file://` standalone offline HTML.
  - Automatic system dark mode (`emulateMedia({ colorScheme: "dark" })`).
  - Responsive zero-overflow checks at **Mobile (`375×812`)** and **iPad (`768×1024`)** while active play/timeline controls are visible.
  - Cross-game checks (`e2e/shell-consistency.spec.ts`): `[data-game-slot="top-bar"]`, `action-bar`, `replay-bar`, and `bottom-bar` share identical widths at `375×812`/`768×1024`; bars cap at `max-w-3xl` (`<= 768px`) on desktop (`1280×720`); `DesktopSidebar` starts closed; pressed toggle buttons change computed CSS (`not.toHaveCSS`).

## Visual & Heuristic UX Audit

Across **Desktop (`1280×800`)**, **iPad (`768×1024`)**, and **Mobile (`375×812`)** in Light & Dark modes (initial, mid-game, game-over banner, Settings, and 20+ History items):

- Visually inspect screenshots for clipping, above-the-fold fit, Light-mode board brightness and Dark-mode contrast, duplicate controls, emoji inconsistency, and touch targets (`≥ 36px` on touch viewports).
- Verify interactive states across `ready`, `playing`, `win`, and `lose`: no dead hover/pointer states after game over, zero first-move vertical layout shift, clean quick-tap touch interactions without stray tooltips, immediate visible feedback on every Settings toggle.
- Tip: for fast layout/visual audits without binding a preview server, point headless Playwright at `file://<repo>/dist/offline/<slug>.html` (validates layout and the single-file bundle); still use `vp preview` for router/URL/scroll/zoom behavior.
