import { parseOptionalNonNegInt } from "@/lib/searchParams";
import type { PresetId } from "./engine/types";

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

function parsePreset(val: unknown): PresetId | undefined {
  if (val === "beginner" || val === "intermediate" || val === "expert" || val === "custom") {
    return val;
  }
  return undefined;
}

export function validateMineSweeperSearch(raw: Record<string, unknown>): MineSweeperSearch {
  const out: MineSweeperSearch = {};
  const p = parsePreset(raw.p);
  if (p !== undefined) out.p = p;
  const r = parseOptionalNonNegInt(raw.r);
  if (r !== undefined) out.r = r;
  const c = parseOptionalNonNegInt(raw.c);
  if (c !== undefined) out.c = c;
  const m = parseOptionalNonNegInt(raw.m);
  if (m !== undefined) out.m = m;
  const s = parseOptionalNonNegInt(raw.s);
  if (s !== undefined) out.s = s;
  const ng = parseOptionalNonNegInt(raw.ng);
  if (ng === 0 || ng === 1) out.ng = ng;
  const f = parseOptionalNonNegInt(raw.f);
  if (f !== undefined) out.f = f;
  if (typeof raw.g === "string" && raw.g.length > 0) {
    out.g = raw.g;
  }
  const t = parseOptionalNonNegInt(raw.t);
  if (t !== undefined) out.t = t;
  return out;
}
