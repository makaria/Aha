# Styling, Theming & Native Primitives

## 2-Tier Semantic Color System

- Semantic tokens live in `src/styles/theme.css` (`:root` `--aha-*` using `light-dark()`, mapped to Tailwind v4 `@theme` `--color-*` tokens like `bg-canvas`, `bg-surface`, `text-ink`, `border-line`, `bg-brand`; imported by `src/index.css`).
- Per-game palettes are scoped under `[data-game="<slug>"]` in `src/games/<slug>/<slug>.css` / `styles/theme.css`, overriding both `--aha-brand*` and `--color-brand*` (`--color-brand: var(--aha-brand)`, etc.) so Tailwind utilities and shared components (`ReplayBar` `accent-brand`) inherit the palette. Each game also gives `body:has([data-game="<slug>"])` a distinct background.
- Follow system dark mode only via `color-scheme: light dark` — never add a manual theme toggle; keep boards bright/readable in Light Mode as well as Dark Mode. Do not scatter inline `dark:` color utilities.

## `cn()` & Tailwind v4 Specificity

`src/lib/cn.ts` joins class names without `tailwind-merge`. Utilities appearing later alphabetically in the compiled stylesheet (`.bg-surface`, `.border-line-strong`, `.text-ink`, `.hover:bg-subtle`) override earlier ones (`brand-*`) regardless of JSX order. Use mutually exclusive variant/active branches (e.g. `Button`'s `active` prop) instead of layering conflicting color/border/bg classes, and verify pressed states with `not.toHaveCSS(...)` in E2E.

## TanStack Router Traps

On `<Link>`, split idle/active styles via `inactiveProps` / `activeProps` (no idle color classes in `className`). Pass `resetScroll: false` on in-game search-param updates (`useRouteUrlAdapter`).

## Browser Quirks

- Pair CSS `transform` animations on SVG `<g>` elements with `transform-box: fill-box; transform-origin: center;`.
- Never set `scrollbar-color` on `:root` (breaks WebKit `<dialog>` flex lists); use `scrollbar-gutter: stable` + right padding.

## Native Primitives & Overlays

- Prefer `<dialog closedby="any">` (with Safari backdrop-click fallback, `overscroll-behavior: contain`, focusable labelled scroll body), `popover="auto"` / `popover="manual"`, and `useSyncExternalStore` for `matchMedia` / shared stores. `SheetDialog` supports `fixedHeight` (locks height across tab switches) and `flushTop` (omits top padding on `[data-sheet-scroll]` so `sticky top-0` headers sit flush with zero overlap); avoid nested scroll containers inside `SheetDialog` bodies.
- Mount `[popover]` controls (e.g. `OfflineMenu`) once — never duplicate desktop/mobile instances — and guard `showPopover()` with `el.isConnected`.
- Gate global shortcuts (`useGameShortcuts`) only on `dialog:modal` and light-dismiss popovers (`[popover="auto"]`, `[popover=""]`), never `popover="manual"` toasts.
- `src/styles/overlays.css` styles `<dialog closedby="any">`, `.aha-popover` (CSS Anchor Positioning), `.aha-update-toast` (`popover="manual"`). `src/styles/a11y.css` holds skip links, sr-only helpers, reduced-motion, and focus-visible defaults.
