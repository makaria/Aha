# Router-Free Game Seam, Snapshots & Storage

`<Game>View.tsx` accepts `UrlSyncAdapter` + `PersistenceAdapter` so the web app, installed PWA, and single-file offline HTML run 100% of the same gameplay code — the adapters differ, gameplay does not:

```
Web / PWA (<Game>.tsx + useRouteUrlAdapter) ─┐
Offline HTML (offline-main.tsx +             ├─→ <Game>View.tsx → use<Game>Session → useGameSession → gamePersistence
  OfflineGameShell + NOOP_URL_ADAPTER) ──────┘
```

## Session Controller (`src/lib/gameSessionController.ts` & `src/hooks/useGameSession.ts`)

- `useRouteUrlAdapter` passes `resetScroll: false` on search-param updates so moves never reset scroll when zoomed/scrolled.
- `createGameSessionController` (bound to React by `useGameSession`) handles: synchronous `persistence.getConfig()`/`saveConfig()` initialization so bare-route loads build the right board on render 1 even when IndexedDB is unavailable; `commitMove` live-vs-review URL-sync policy (`isReviewing`); queued URL-sync echo suppression (bounded URL push queue); browser Back/Forward sync; async IndexedDB history/active-session hydration; local active-session persistence across reloads (live play URLs stay move-free while Share lazily encodes full replay URLs via `buildSearchUrl`, not raw `window.location.href`); strict `parseRestoredSearch` validation; history capping (`DEFAULT_HISTORY_LIMIT = 100`).

## Snapshot Codecs

URL/share links and persisted history/sessions encode the bit-packed board + move timeline instead of just a seed — otherwise generator/AI improvements would silently rewrite an old link or history row. Each game shares one codec between URL and history adapters:

- Chat Noir / Lava Fountain: `engine/state/codec.ts` (uses `src/lib/bitPack.ts`).
- Mine Sweeper: `engine/replayCodec.ts`.
- `search.ts` exposes `parse*SearchParams` (router URL boundary: validates known params strictly via `parse*Search`, ignoring unknown params like `?launch=suite` and throwing `ParseError` on invalid values) and `parse*Search` (strict snapshot parser for restored sessions, backed by `src/lib/parse.ts`).
- When URL parsing or snapshot decoding throws into `RouteErrorFallback` (`src/router.tsx`), the fallback renders a "Start fresh" button alongside "Retry" whenever `window.location.search` is non-empty so users (including in single-game installed PWAs) can redirect (`window.location.replace`) to the bare game route instead of getting stuck. Decoders themselves remain strict and reject malformed, truncated, out-of-range, or non-zero-padding data instead of guessing; per-game snapshot formats are in `src/games/<slug>/README.md`.

## Storage Split & Strict Restore

- `localStorage` for small, synchronously readable settings/flags: `createLocalStore` / `useLocalStore` (`src/lib/localStore.ts`) and `createLocalStorageKeyValueStore` (`src/lib/kvStore.ts`). Falls back to in-memory when storage is blocked.
- `IndexedDB` (`src/lib/idb.ts`) only for complex/large data: game `history`, `<game>:active-session` snapshots, `chat-noir:custom-boards`, and `lava-fountain:forged-boards` (`idbKeyValueStore`).
- `sessionStorage` for per-tab PWA launch/install flags.
- Service workers cannot read `localStorage` — anything a SW must read belongs in IndexedDB or comes through messaging.
- Persisted config/history/session payloads are parsed strictly (`parseConfig` / `parseHistoryPayload` in `gamePersistence.ts`, `src/lib/parse.ts`). Unreadable data is excluded from app state while raw storage is left untouched; the user is alerted via `reportRestoreIssue` + `DataRestoreNotice`.
