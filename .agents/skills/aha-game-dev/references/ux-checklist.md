# Pre-Code UX & A11y Checklist

Check before writing JSX (full conventions/rationale: [docs/ux-a11y.md](../../../../docs/ux-a11y.md), [docs/styling.md](../../../../docs/styling.md)):

- [ ] Every button has a spelled-out label (no cryptic acronyms) and maps 1-to-1 to a unique action/dialog.
- [ ] Non-obvious modes are explained via tooltips/hints; quick-select presets are human-playable.
- [ ] Displayed board stats and `SettingsPanel` active states derive from live `state` (draft + Apply for custom numeric inputs); wire `GameUiSettingsSection` into settings.
- [ ] Share URLs are built lazily via `buildSearchUrl` (not raw `window.location.href`); Share buttons use `{ preferNativeShare: true }`.
- [ ] Dead board hover/click states are disabled on game over; no first-move vertical jump.
- [ ] Replay uses a `moves + cursor` timeline, reading `state.cursor` for displayed move counts, with shared `ReplayBar` disabled at `0/0` from turn 0 and replay-step tile highlighting.
- [ ] Mobile touch placement tips are gated behind long-press (~250 ms) or drag-aim.
- [ ] SFX preloaded on mount, `AudioContext` unlocked on `pointerdown` / sound toggle, win SFX fired synchronously inside move handlers.
- [ ] DOM/SVG boards are blind-playable: `role="grid"` + `aria-rowcount`/`aria-colcount`, `aria-describedby` instructions, roving tab stop via `getGridNavTarget`, `D` describe-board / `J` jump-to-hint, `aria-keyshortcuts`, observation parity (labels/announcements report only visible state).
- [ ] Advanced overlays/inspectors/hover previews/sound remain off by default.
