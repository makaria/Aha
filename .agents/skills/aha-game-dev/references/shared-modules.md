# Shared Modules — Reuse Before Writing Game-Local Code

## `src/lib/`

- `prng.ts` — `createRng`, `randomSeed`, `getDailyDateString`, `getDailySeed(dateStr, salt)`, `computeDailyStreakFromHistory`.
- `searchParams.ts` — `parseOptionalNonNegInt`, `buildSearchUrl` (lazy share URLs preserving unrelated query keys).
- `parse.ts` — parse-don't-validate primitives: `ParseError`, `parseRecord`, `parseBoolean`, `parseEnum`, `parseIntegerInRange`, `parseOptional`, `parseWithDefault`, `parseUiPrefs`, `tryParse` / `toParseError` — use in `search.ts` + `storage.ts` instead of ad-hoc casts.
- `bitPack.ts` — `BitWriter` / `BitReader` 6-bit Base64url packing for snapshot state codecs.
- `cn.ts` — class joiner; non-merging (see `docs/styling.md`).
- `announcer.ts` — `announce()` for shell/UI feedback via `A11yAnnouncer`.
- `restoreNotice.ts` — `reportRestoreIssue()` for invalid persisted data (`DataRestoreNotice`).
- `rovingGrid.ts` — `getGridNavTarget`, `GRID_NAV_KEYS` for blind-playable arrow/Home/End/PageUp/PageDown cell navigation.
- `gameUiPrefs.ts` — `DEFAULT_GAME_UI_PREFS`, `getDefaultGameUiPrefs`, `isMobileViewport`, `GameUiPreferences` per-game Interface toggles (only `showActionBar`, `showGameOverBanner`, and desktop `keyboardShortcuts` start on).
- `audio.ts` — `getAudioContext`, `playTone`, `playAudioClip`, `preloadAudioClip`, `unlockAudioContext`; handles WebKit `"interrupted"` state and decodes fetched URLs and inlined `data:` URIs for offline HTML. Prefer compact mono `22.05 kHz` MP3 SFX assets over `HTMLAudioElement` or fragile noise synthesis.
- `haptics.ts` — `vibrate`.
- `idb.ts` — self-healing `runTx` retry on closed/evicted iOS Safari connections.
- `localStore.ts` — `createLocalStore` (typed localStorage settings, in-memory fallback when storage is blocked).
- `kvStore.ts` — `KeyValueStore`, `idbKeyValueStore` (complex data), `createLocalStorageKeyValueStore` (small flags), `createInMemoryKeyValueStore`.
- `gamePersistence.ts` — `createGamePersistence`, `createInMemoryPersistence`, `bestWinValue`, `DEFAULT_HISTORY_LIMIT = 100`; configs are localStorage-backed, active sessions/history stay in IndexedDB; strict `parseConfig` / `parseHistoryPayload` exclude corrupt rows without touching storage.
- `publicAssets.ts` — `versionedPublicAsset` for any runtime `public/` asset URLs.

## `src/hooks/`

- `useGameSession.ts` — queued URL-sync echo suppression, Back/Forward sync, hydration-safe serialized config writes, `parseRestoredSearch` validation, history capping.
- `useGameTimer.ts` — `running`-driven stopwatch with `visibilitychange` auto-pause and flush-on-cleanup.
- `useRouteUrlAdapter.ts` — `{ search, pushSearch }` with `resetScroll: false`.
- `useGamePageLayout.ts` — closed-by-default desktop sidebar/sheet state + `lg` hand-off, guarded by `desktopSidebar`.
- `useDevicePixelRatio.ts` — reactive DPR tracking for Canvas boards under browser zoom.
- `useSoundPreference.ts`, `useLocalStore.ts`, `useMediaQuery.ts`, `useDocumentTitle.ts`.
- `useGameShortcuts.ts` — ignores `dialog:modal` and light-dismiss popovers only; `{ enabled }` opt-out wired to `keyboardShortcuts`.
- `useShare.ts` — `{ preferNativeShare: true }` on every `"Share"` button (reserve clipboard-only for explicit `"Copy ..."` items); uses `navigator.share` / `canShare`, treats user `AbortError` as a no-op instead of clipboard fallback, omits non-HTTP `file://` URLs from `shareData.url`.
- `useShareMeta.ts` — document/share metadata sync.
- `useNativeDialog.ts`, `usePopoverState.ts`, `useInlineDeleteConfirm.ts`, `useBoardFocusRequest.ts` — dialog/popover lifecycle, inline delete confirmation, and board focus handoff helpers.
- `usePWA.ts`, `usePWAInstall.ts`, `useRouteManifest.ts` — SW update state, single-game install lock, and per-route manifest/head sync.

## `@/components`

- `GamePageFrame` — unified page skeleton owning `GameTopBar`, uniform `max-w-3xl` play-column bars, `GameOverBanner` at `top-3`/`bottom-3`, `ReplayBar`, optional `Inspector`, closed-by-default `DesktopSidebar`, `DesktopSidebarToggles` (`History` before `Settings`), `MobileBottomBar`, and Settings/History/Guide `SheetDialog`s; accepts `uiPrefs` to hide `Daily`/ActionBar/Hint/ReplayBar/GameOverBanner.
- `GameActionBar` — shared full-width action strip with `left`/`center`/`right`/`footer` slots and `rightClassName`.
- `GameOverBanner` — floating win/lose banner with optional `extraActions` for game-specific post-game CTAs.
- `GameSettingSwitch` (labeled `role="switch"` row) + `GameUiSettingsSection` (shared Interface toggle group with `Hint Button` gated on `showActionBar`, optional `gameOverChildren` gated on `showGameOverBanner`, and optional `children` for game-specific Interface toggles — add it to every game's `SettingsPanel`).
- `GameHistoryPanel`, `ReplayBar`, `SheetDialog` (supports `fixedHeight` + `flushTop` to avoid height jumps, sticky overlap, and nested scrollbars), `OfflineGameShell`.
- `Button` — use the `active` prop instead of overriding `bg-`/`border-`/`text-` in `className`.
- `SoundToggleButton`.
- Keep `OfflineMenu` (mounted once), `LanguageSwitcher`, `PWAUpdatePrompt`, and `DataRestoreNotice` in the shared shell (`Layout` / `Navbar`), never duplicated in game views.
