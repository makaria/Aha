import {
  parseEnum,
  parseNonEmptyString,
  parseNonNegInt,
  parseOptional,
  parseRecord,
} from "@/lib/parse";
import { parseOptionalNonNegInt } from "@/lib/searchParams";
import { DIFFICULTIES, type Difficulty } from "./engine/types";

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

export function parseChatNoirSearchParams(search: Record<string, unknown>): ChatNoirSearch {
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

/** Strict parser for restored/active-session search snapshots. Throws ParseError on bad data. */
export function parseChatNoirSearch(raw: unknown): ChatNoirSearch {
  const source = parseRecord(raw, "search");
  const result: ChatNoirSearch = {};
  const d = parseOptional(source.d, (v, p) => parseEnum(v, DIFFICULTIES, p), "search.d");
  if (d !== undefined) result.d = d;
  const s = parseOptional(source.s, parseNonNegInt, "search.s");
  if (s !== undefined) result.s = s;
  const r = parseOptional(
    source.r,
    (v, p) => {
      const n = parseNonNegInt(v, p);
      if (n < 7 || n > 100) throw new Error("rows out of range");
      return n;
    },
    "search.r",
  );
  if (r !== undefined) result.r = r;
  const c = parseOptional(
    source.c,
    (v, p) => {
      const n = parseNonNegInt(v, p);
      if (n < 7 || n > 100) throw new Error("cols out of range");
      return n;
    },
    "search.c",
  );
  if (c !== undefined) result.c = c;
  const m = parseOptional(source.m, parseNonEmptyString, "search.m");
  if (m !== undefined) result.m = m;
  const t = parseOptional(source.t, parseNonNegInt, "search.t");
  if (t !== undefined) result.t = t;
  return result;
}
