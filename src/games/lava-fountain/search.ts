import {
  parseEnum,
  parseIntegerInRange,
  parseNonEmptyString,
  parseNonNegInt,
  parseOptional,
  parseRecord,
  parseString,
} from "@/lib/parse";
import { parseUrlNonNegInt } from "@/lib/searchParams";
import type { GameMode, GridPreset, LavaFountainSearchParams, Topology } from "./engine/types";

export const LAVA_FOUNTAIN_SEARCH_KEYS = [
  "m",
  "p",
  "r",
  "c",
  "t",
  "w",
  "s",
  "d",
  "lvl",
  "b",
  "mv",
  "step",
] as const;

const VALID_MODES = new Set<GameMode>(["random", "daily", "campaign", "forge"]);
const VALID_PRESETS = new Set<GridPreset>(["3x3", "4x4", "5x5", "6x6", "7x7", "custom"]);
const VALID_TOPOLOGIES = new Set<Topology>(["cross", "diagonal", "burst"]);

export function parseLavaFountainSearchParams(
  search: Record<string, unknown>,
): LavaFountainSearchParams {
  const candidate: Record<string, unknown> = {};
  if (search.m !== undefined) candidate.m = search.m;
  if (search.p !== undefined) candidate.p = search.p;
  if (search.r !== undefined) candidate.r = parseUrlNonNegInt(search.r, "search.r");
  if (search.c !== undefined) candidate.c = parseUrlNonNegInt(search.c, "search.c");
  if (search.t !== undefined) candidate.t = search.t;
  if (search.w !== undefined) candidate.w = parseUrlNonNegInt(search.w, "search.w");
  if (search.s !== undefined) candidate.s = parseUrlNonNegInt(search.s, "search.s");
  if (search.d !== undefined) candidate.d = search.d;
  if (search.lvl !== undefined) candidate.lvl = search.lvl;
  if (search.b !== undefined) candidate.b = search.b;
  if (search.mv !== undefined) candidate.mv = search.mv;
  if (search.step !== undefined) candidate.step = parseUrlNonNegInt(search.step, "search.step");
  return parseLavaFountainSearch(candidate);
}

/** Strict parser for restored/active-session search snapshots. Throws ParseError on bad data. */
export function parseLavaFountainSearch(raw: unknown): LavaFountainSearchParams {
  const source = parseRecord(raw, "search");
  const result: LavaFountainSearchParams = {};
  const m = parseOptional(
    source.m,
    (v, p) => parseEnum(v, [...VALID_MODES] as GameMode[], p),
    "search.m",
  );
  if (m !== undefined) result.m = m;
  const p = parseOptional(
    source.p,
    (v, path) => parseEnum(v, [...VALID_PRESETS] as GridPreset[], path),
    "search.p",
  );
  if (p !== undefined) result.p = p;
  const r = parseOptional(source.r, (v, path) => parseIntegerInRange(v, 2, 16, path), "search.r");
  if (r !== undefined) result.r = r;
  const c = parseOptional(source.c, (v, path) => parseIntegerInRange(v, 2, 16, path), "search.c");
  if (c !== undefined) result.c = c;
  const t = parseOptional(
    source.t,
    (v, path) => parseEnum(v, [...VALID_TOPOLOGIES] as Topology[], path),
    "search.t",
  );
  if (t !== undefined) result.t = t;
  const w = parseOptional(source.w, (v, path) => parseIntegerInRange(v, 0, 1, path), "search.w");
  if (w !== undefined) result.w = w;
  const s = parseOptional(source.s, parseNonNegInt, "search.s");
  if (s !== undefined) result.s = s;
  const d = parseOptional(
    source.d,
    (v, path) => {
      const value = parseString(v, path);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("expected YYYY-MM-DD");
      return value;
    },
    "search.d",
  );
  if (d !== undefined) result.d = d;
  const lvl = parseOptional(source.lvl, parseNonEmptyString, "search.lvl");
  if (lvl !== undefined) result.lvl = lvl;
  const b = parseOptional(
    source.b,
    (v, path) => {
      const value = parseString(v, path);
      if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("expected base64url bitboard");
      return value;
    },
    "search.b",
  );
  if (b !== undefined) result.b = b;
  const mv = parseOptional(
    source.mv,
    (v, path) => {
      const value = parseString(v, path);
      if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("expected base64url");
      return value;
    },
    "search.mv",
  );
  if (mv !== undefined) result.mv = mv;
  const step = parseOptional(source.step, parseNonNegInt, "search.step");
  if (step !== undefined) result.step = step;
  return result;
}
