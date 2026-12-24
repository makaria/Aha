import {
  ParseError,
  parseEnum,
  parseIntegerInRange,
  parseNonEmptyString,
  parseNonNegInt,
  parseOptional,
  parseRecord,
} from "@/lib/parse";
import { parseUrlNonNegInt } from "@/lib/searchParams";
import { MAX_DIM, maxMinesForBoard, MIN_DIM, PRESETS } from "./engine/constants";
import type { PresetId } from "./engine/types";

export const MINE_SWEEPER_SEARCH_KEYS = ["p", "r", "c", "m", "s", "ng", "f", "g", "t"] as const;

export interface MineSweeperSearch {
  /** Board preset ("beginner" | "intermediate" | "expert" | "custom"); superseded when `g` is set. */
  p?: PresetId;
  /** Custom board row count (5..50); only emitted when `p` is "custom" and `g` is absent. */
  r?: number;
  /** Custom board column count (5..50); only emitted when `p` is "custom" and `g` is absent. */
  c?: number;
  /** Custom mine count; only emitted when `p` is "custom" and `g` is absent. */
  m?: number;
  /** PRNG seed for mine generation (100000..999999 or 32-bit unsigned int); superseded when `g` is set. */
  s?: number;
  /** No-Guess solver mode flag (`0` = Classic random mines, `1` or omitted = No-Guess); superseded when `g` is set. */
  ng?: number;
  /** First clicked cell index (0..rows*cols-1) for safe 3x3 opening; omitted before first click or when `g` is set. */
  f?: number;
  /** Compact Base64URL-packed replay code (header + ranked-candidate moves); supersedes `p`/`r`/`c`/`m`/`s`/`ng`/`f`. */
  g?: string;
  /** Replay timeline cursor (`0..moves.length`) when viewing an earlier step; omitted at the latest step. */
  t?: number;
}

export function parseMineSweeperSearchParams(raw: Record<string, unknown>): MineSweeperSearch {
  const candidate: Record<string, unknown> = {};
  if (raw.p !== undefined) candidate.p = raw.p;
  if (raw.r !== undefined) candidate.r = parseUrlNonNegInt(raw.r, "search.r");
  if (raw.c !== undefined) candidate.c = parseUrlNonNegInt(raw.c, "search.c");
  if (raw.m !== undefined) candidate.m = parseUrlNonNegInt(raw.m, "search.m");
  if (raw.s !== undefined) candidate.s = parseUrlNonNegInt(raw.s, "search.s");
  if (raw.ng !== undefined) candidate.ng = parseUrlNonNegInt(raw.ng, "search.ng");
  if (raw.f !== undefined) candidate.f = parseUrlNonNegInt(raw.f, "search.f");
  if (raw.g !== undefined) candidate.g = raw.g;
  if (raw.t !== undefined) candidate.t = parseUrlNonNegInt(raw.t, "search.t");
  return parseMineSweeperSearch(candidate);
}

const PRESET_IDS = ["beginner", "intermediate", "expert", "custom"] as const;

/** Strict parser for restored/active-session search snapshots. Throws ParseError on bad data. */
export function parseMineSweeperSearch(raw: unknown): MineSweeperSearch {
  const source = parseRecord(raw, "search");
  const result: MineSweeperSearch = {};
  const p = parseOptional(source.p, (v, path) => parseEnum(v, PRESET_IDS, path), "search.p");
  if (p !== undefined) result.p = p;
  const r = parseOptional(
    source.r,
    (v, path) => parseIntegerInRange(v, MIN_DIM, MAX_DIM, path),
    "search.r",
  );
  if (r !== undefined) result.r = r;
  const c = parseOptional(
    source.c,
    (v, path) => parseIntegerInRange(v, MIN_DIM, MAX_DIM, path),
    "search.c",
  );
  if (c !== undefined) result.c = c;
  const m = parseOptional(source.m, parseNonNegInt, "search.m");
  if (m !== undefined) result.m = m;
  const s = parseOptional(source.s, parseNonNegInt, "search.s");
  if (s !== undefined) result.s = s;
  const ng = parseOptional(source.ng, (v, path) => parseIntegerInRange(v, 0, 1, path), "search.ng");
  if (ng !== undefined) result.ng = ng;
  const f = parseOptional(source.f, parseNonNegInt, "search.f");
  if (f !== undefined) result.f = f;
  const g = parseOptional(source.g, parseNonEmptyString, "search.g");
  if (g !== undefined) result.g = g;
  const t = parseOptional(source.t, parseNonNegInt, "search.t");
  if (t !== undefined) result.t = t;

  if (result.m !== undefined) {
    const presetSpec = result.p && result.p !== "custom" ? PRESETS[result.p] : undefined;
    const rows = result.r ?? presetSpec?.rows ?? PRESETS.beginner.rows;
    const cols = result.c ?? presetSpec?.cols ?? PRESETS.beginner.cols;
    if (result.m < 1 || result.m > maxMinesForBoard(rows, cols)) {
      throw new ParseError("search.m", "mine count out of range for board");
    }
  }
  return result;
}
