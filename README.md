# Aha!

[![CI](https://github.com/makaria/Aha/actions/workflows/ci.yml/badge.svg)](https://github.com/makaria/Aha/actions/workflows/ci.yml)

> Small games for fun.

- [Chat Noir](https://makaria.github.io/Aha/Chat-Noir) — Trap the black cat on a hexagonal board before it reaches the edge.
- [Mine Sweeper](https://makaria.github.io/Aha/Mine-Sweeper) — Classic minesweeper with safe first-click opening, logical chording, and a CSP Tank Solver.
- [Lava Fountain](https://makaria.github.io/Aha/Lava-Fountain) — Quell the Shaman's fiery totems with Water magic in this GF(2) Lights Out trial.

## Tech Stack

- **React 19** + **TypeScript 7** + **TanStack Router** (`@tanstack/react-router`)
- **Tailwind CSS v4** (automatic system light/dark theme via `light-dark()`)
- **Vite+** (`vite-plus`) for dev, build, lint, format, typecheck, and unit testing
- **Playwright** for end-to-end testing across desktop, iPad, mobile, and PWA/offline flows
- **PWA + Standalone Offline HTML** — installable full suite and per-game PWAs with revisioned offline precaching, plus single-file `dist/offline/*.html` downloads

See [docs/README.md](docs/README.md) for the repo map and links to topic docs (build/PWA pipeline, game seam, i18n, styling, UX/a11y) and per-game invariants.

## Development

```bash
# install dependencies
pnpm install

# start dev server
pnpm dev

# format, lint, and typecheck (or `pnpm check:fix` to auto-fix)
pnpm check

# run unit tests
pnpm test

# build for production (client + SSR prerender + offline HTMLs + service worker)
pnpm build

# preview production build
pnpm preview

# run Playwright E2E tests
pnpm test:e2e
```
