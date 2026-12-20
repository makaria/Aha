# Aha! Project Guidelines

Aha! is a React 19 + TypeScript + TanStack Router + Tailwind v4 + Vite+ suite of algorithm puzzle games (Chat Noir, Mine Sweeper, Lava Fountain) that ships as a web app, installable PWAs, and single-file offline HTML.

## Commands

- `pnpm check:fix` — format, lint, typecheck
- `pnpm test` — unit tests
- `pnpm build` — client build, SSR prerender, offline HTMLs, service worker
- `pnpm test:e2e` — Playwright E2E (per-game flows, a11y, shell consistency, PWA/offline)

## Working Agreement

- **Read the relevant doc before changing its area** (see Doc Map). The docs capture the _why_ behind current boundaries; violating them unknowingly usually breaks a seam (web/PWA/offline parity, locale switching, old URLs/history, SW caching).
- **The docs describe current design, not immutable law.** If a better structure exists, change it deliberately: update the corresponding docs and tests together, and migrate all affected consumers (web, `offline-main.tsx`, build/SW scripts, E2E) instead of adding a parallel pattern or per-game exception.
- **Keep docs in sync with code**: `docs/*.md` (app map + per-topic conventions), `src/games/<slug>/README.md` + `engine/*/README.md` (game invariants), and the game-building runbook.
- **Verify before finishing**: code changes must pass `pnpm test`; UI, routing, PWA, or offline changes must also pass `pnpm build` and `pnpm test:e2e` (zero-overflow at `375×812` Mobile and `768×1024` iPad).

## Doc Map

| Read when…                                                         | Document                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| You need the repo map or game index                                | [docs/README.md](docs/README.md)                                                  |
| You touch the build, offline HTML, SW, PWA, or manifests           | [docs/build-and-pwa.md](docs/build-and-pwa.md)                                    |
| You touch views/session, URL/history snapshots, or storage         | [docs/game-seam.md](docs/game-seam.md)                                            |
| You touch strings, locales, or localized artifacts                 | [docs/i18n.md](docs/i18n.md)                                                      |
| You touch colors/tokens, `cn()`, dialogs/popovers, or CSS quirks   | [docs/styling.md](docs/styling.md)                                                |
| You touch the shared shell, replay, SFX, canvas rendering, or a11y | [docs/ux-a11y.md](docs/ux-a11y.md)                                                |
| You work on a game (modes, modules, snapshots, invariants)         | [`src/games/<slug>/README.md`](src/games/<slug>/README.md)                        |
| You touch board generation, cat AI, solvers, or state codecs       | `src/games/<slug>/engine/*/README.md` (board, cat, solver, state)                 |
| You add or upgrade a game                                          | [.agents/skills/aha-game-dev/SKILL.md](.agents/skills/aha-game-dev/SKILL.md)      |
| You reverse-engineer a Flash `.swf`                                | [.agents/skills/parse-flash/SKILL.md](.agents/skills/parse-flash/SKILL.md)        |
| You benchmark the Chat Noir cat                                    | `scripts/chat-noir-bench/` (`node scripts/chat-noir-bench/cli.ts --exp matrix …`) |
