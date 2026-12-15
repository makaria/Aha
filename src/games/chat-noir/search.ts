import { parseOptionalNonNegInt } from "@/lib/searchParams";
import type { Difficulty } from "./engine/types";

export interface ChatNoirSearch {
  /** Cat AI difficulty ("easy" | "normal" | "hard"). */
  d?: Difficulty;
  /** PRNG seed for starting wall layout and deterministic tie-breaking. */
  s?: number;
  /** Custom hex grid row count; omitted when matching the default 11×11 grid. */
  r?: number;
  /** Custom hex grid column count; omitted when matching the default 11×11 grid. */
  c?: number;
  /** Base64URL-encoded sequence of player wall placements (1 byte/move for <= 255 cells, 2 bytes/move otherwise). */
  m?: string;
  /** Replay timeline cursor (0..moves.length) when viewing an earlier step; omitted at the latest step. */
  t?: number;
}

export function validateChatNoirSearch(search: Record<string, unknown>): ChatNoirSearch {
  const result: ChatNoirSearch = {};
  if (search.d === "easy" || search.d === "normal" || search.d === "hard") {
    result.d = search.d;
  }
  const s = parseOptionalNonNegInt(search.s);
  if (s !== undefined) result.s = s;
  const r = parseOptionalNonNegInt(search.r);
  if (r !== undefined) result.r = r;
  const c = parseOptionalNonNegInt(search.c);
  if (c !== undefined) result.c = c;
  if (typeof search.m === "string" && search.m.length > 0) {
    result.m = search.m;
  }
  const t = parseOptionalNonNegInt(search.t);
  if (t !== undefined) result.t = t;
  return result;
}
