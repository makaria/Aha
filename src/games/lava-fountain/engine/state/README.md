# Lava Fountain State Snapshot Codec

Bit-packed Base64url encoding of Lava Fountain boards and move timelines, shared by URL/share links and persisted history.

- `encodeBoardBits` / `decodeBoardBits`: 1 bit per cell (fixed width implied by `rows*cols`), strict length and zero-padding validation.
- `encodeMoveIndices` / `decodeMoveIndices`: ordered cell indices at adaptive width `max(6, ceil(log2(cells)))` (6 bits minimum avoids phantom indices from Base64url padding).
- Both decoders reject invalid Base64url characters, wrong lengths, non-zero padding, and out-of-range indices.

URL state (`stateToSearch`) always emits `b` (board snapshot) so restoring never re-runs `generateSolvableBoard` or campaign data; `mv` carries the move timeline and `step` the replay cursor. History payloads store `board` + `mv` and `replayFromHistory` reconstructs state from them directly.
