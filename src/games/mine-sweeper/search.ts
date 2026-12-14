import { parseOptionalNonNegInt } from "@/lib/searchParams";
import type { PresetId } from "./engine/types";

export interface MineSweeperSearch {
  p?: PresetId;
  r?: number;
  c?: number;
  m?: number;
  s?: number;
  ng?: number;
  f?: number;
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
  return out;
}
