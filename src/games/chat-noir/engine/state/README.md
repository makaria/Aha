# Chat Noir State Snapshot Codec

Shared, engine-independent serialization for Chat Noir game state, used by both URL/share links (`engine/serialization.ts`) and persisted history (`engine/storage.ts`). A stored snapshot always reconstructs the exact original board, move log, and cat trajectory even if the board generator or Cat AI changes later.

## Encoding (`codec.ts`)

All binary payloads are bit-packed into a padding-free Base64url alphabet (`A–Z a–z 0–9 - _`).

- **Adaptive cell width**: `bitsPerCell(size) = max(6, ceil(log2(size)))`; the clamp to 6 guarantees trailing Base64url padding (0–5 bits) can never be decoded as a phantom cell index.
- **Walls (`encodeWalls` / `decodeWalls`)**: first bit selects mode — `0` = sparse `b`-bit cell indices, `1` = dense `size`-bit mask. The encoder picks whichever bit count is smaller; `encodeWalls` returns `""` for an empty wall set, while `serialization.ts` and `customBoards.ts` emit `EMPTY_WALLS_TOKEN = "A"` (sparse mode bit `0` + 5 zero padding bits, which `decodeWalls` decodes to an all-zero board) for 0-wall custom boards (`seed === 0` or Forge) so restore never falls back to `generateStartBlocked`.
- **User moves (`encodeUserMoves` / `decodeUserMoves`)**: ordered wall cell indices at `b` bits each.
- **Cat moves (`encodeCatMoves` / `decodeCatMoves`)**: 3 bits per step, canonical direction `dir + 1` (`1..6`) in the frozen neighbor order from `engine/hex.ts`; code `7` is the terminal trapped sentinel (`catAfter = null`), and `0` terminates on Base64 padding. Adjacent cells are validated against the odd-r neighbor tables (`stepToCatDir` / `applyCatDir`).
- Decoders are strict: they reject invalid alphabet characters, truncated streams, out-of-range/duplicate wall indices, non-zero padding bits, and moves after the trapped sentinel.

## State Helpers (`index.ts`)

- `getStateStartCatIndex(state)` / `getInitialCatIndex(state)` — starting cat cell from `history[0].catBefore` (or current cat at cursor 0).
- `getStateCatPath(state)` — `[startCat, ...catAfter per move]` with `null` for a trapped cat.
- State reconstruction from decoded walls/moves/cat path lives in `createChatNoirGameFromSnapshot` (`engine/game.ts`).

## Consumers

- `engine/serialization.ts` — compact URL/share query: `r`, `c?`, `d=e|n|h`, `w?`, `m?`, `k?`, `s?`, `cat?`, `t?`, `f?` (`1` when editing in Forge mode); `s` is omitted for custom boards (`seed === 0`), and `w="A"` encodes empty custom walls. Otherwise seed `s` is metadata plus generator fallback when `w` is absent.
- `engine/storage.ts` — history entries store `w?`, `m`, `k`, and `cat` (always) alongside display metadata (`outcome`, `movesCount`); saved custom boards (`chat-noir:custom-boards`, `SavedCustomBoard` via `engine/customBoards.ts`) also store bit-packed `w` (or `"A"`) and `cat`.

Keeping both adapters on this single codec/validator prevents URL and history behavior from drifting as the engine evolves.
