import {
  ParseError,
  parseEnum,
  parseIntegerInRange,
  parseNonNegInt,
  parseOptional,
  parseRecord,
} from "@/lib/parse";
import { parseBase64UrlParam, parseUrlNonNegInt } from "@/lib/searchParams";
import { DEFAULT_GRID_SIZE, MAX_GRID_SIZE, MIN_GRID_SIZE } from "./engine/constants";
import type { Difficulty } from "./engine/types";

export const CHAT_NOIR_SEARCH_KEYS = ["r", "c", "d", "w", "m", "k", "s", "cat", "t", "f"] as const;

export const SHORT_DIFFICULTIES = ["e", "n", "h"] as const;
export type ShortDifficulty = (typeof SHORT_DIFFICULTIES)[number];

export function difficultyToShort(difficulty: Difficulty): ShortDifficulty {
  return difficulty === "easy" ? "e" : difficulty === "normal" ? "n" : "h";
}

export function shortToDifficulty(code: ShortDifficulty): Difficulty {
  return code === "e" ? "easy" : code === "n" ? "normal" : "hard";
}

export interface ChatNoirSearch {
  /** Board rows (7..100); omitted only for the bare route. */
  r?: number;
  /** Board columns; omitted when square (cols === rows). */
  c?: number;
  /** Difficulty short code: "e" | "n" | "h". */
  d?: ShortDifficulty;
  /** Bit-packed initial walls (mode bit + adaptive-width indices or dense bitmask). */
  w?: string;
  /** Bit-packed user wall placements (b bits per move). */
  m?: string;
  /** Bit-packed cat direction path (3 bits/step; code 7 = trapped). */
  k?: string;
  /** Seed metadata and fallback generator seed when `w` is absent. */
  s?: number;
  /** Non-default starting cat cell index (omitted when centered). */
  cat?: number;
  /** Replay timeline cursor (0..moves.length); omitted at the latest step. */
  t?: number;
  /** Forge (custom board editor) mode flag (`1` when editing). */
  f?: 1;
}

function parseDimension(value: unknown, path: string): number {
  return parseIntegerInRange(value, MIN_GRID_SIZE, MAX_GRID_SIZE, path);
}

export function parseChatNoirSearchParams(search: Record<string, unknown>): ChatNoirSearch {
  const candidate: Record<string, unknown> = {};
  if (search.r !== undefined) candidate.r = parseUrlNonNegInt(search.r, "search.r");
  if (search.c !== undefined) candidate.c = parseUrlNonNegInt(search.c, "search.c");
  if (search.d !== undefined) candidate.d = search.d;
  if (search.s !== undefined) candidate.s = parseUrlNonNegInt(search.s, "search.s");
  if (search.cat !== undefined) candidate.cat = parseUrlNonNegInt(search.cat, "search.cat");
  if (search.t !== undefined) candidate.t = parseUrlNonNegInt(search.t, "search.t");
  if (search.w !== undefined) candidate.w = search.w;
  if (search.m !== undefined) candidate.m = search.m;
  if (search.k !== undefined) candidate.k = search.k;
  if (search.f !== undefined) candidate.f = parseUrlNonNegInt(search.f, "search.f");
  return parseChatNoirSearch(candidate);
}

/** Strict parser for restored/active-session search snapshots. Throws ParseError on bad data. */
export function parseChatNoirSearch(raw: unknown): ChatNoirSearch {
  const source = parseRecord(raw, "search");
  const result: ChatNoirSearch = {};
  const r = parseOptional(source.r, parseDimension, "search.r");
  if (r !== undefined) result.r = r;
  const c = parseOptional(source.c, parseDimension, "search.c");
  if (c !== undefined) result.c = c;
  const d = parseOptional(source.d, (v, p) => parseEnum(v, SHORT_DIFFICULTIES, p), "search.d");
  if (d !== undefined) result.d = d;
  const s = parseOptional(source.s, parseNonNegInt, "search.s");
  if (s !== undefined) result.s = s;
  const cat = parseOptional(source.cat, parseNonNegInt, "search.cat");
  if (cat !== undefined) result.cat = cat;
  const t = parseOptional(source.t, parseNonNegInt, "search.t");
  if (t !== undefined) result.t = t;
  const w = parseOptional(source.w, parseBase64UrlParam, "search.w");
  if (w !== undefined) result.w = w;
  const m = parseOptional(source.m, parseBase64UrlParam, "search.m");
  if (m !== undefined) result.m = m;
  const k = parseOptional(source.k, parseBase64UrlParam, "search.k");
  if (k !== undefined) result.k = k;
  const f = parseOptional(
    source.f,
    (v, p) => {
      const n = parseNonNegInt(v, p);
      if (n !== 1) throw new ParseError(p, "expected 1");
      return 1 as const;
    },
    "search.f",
  );
  if (f !== undefined) result.f = f;

  const rows = result.r ?? DEFAULT_GRID_SIZE;
  const cols = result.c ?? rows;
  if (result.cat !== undefined && result.cat >= rows * cols) {
    throw new ParseError("search.cat", "cat start out of range");
  }
  return result;
}
