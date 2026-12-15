import { parseOptionalNonNegInt } from "@/lib/searchParams";
import type { GameMode, GridPreset, LavaFountainSearchParams, Topology } from "./engine/types";

const VALID_MODES = new Set<GameMode>(["random", "daily", "campaign", "forge"]);
const VALID_PRESETS = new Set<GridPreset>(["3x3", "4x4", "5x5", "6x6", "7x7", "custom"]);
const VALID_TOPOLOGIES = new Set<Topology>(["cross", "diagonal", "burst"]);

export function validateLavaFountainSearch(
  search: Record<string, unknown>,
): LavaFountainSearchParams {
  const result: LavaFountainSearchParams = {};

  if (typeof search.m === "string" && VALID_MODES.has(search.m as GameMode)) {
    result.m = search.m as GameMode;
  }
  if (typeof search.p === "string" && VALID_PRESETS.has(search.p as GridPreset)) {
    result.p = search.p as GridPreset;
  }
  const r = parseOptionalNonNegInt(search.r);
  if (r !== undefined && r >= 2 && r <= 16) result.r = r;
  const c = parseOptionalNonNegInt(search.c);
  if (c !== undefined && c >= 2 && c <= 16) result.c = c;
  if (typeof search.t === "string" && VALID_TOPOLOGIES.has(search.t as Topology)) {
    result.t = search.t as Topology;
  }
  const w = parseOptionalNonNegInt(search.w);
  if (w === 0 || w === 1) result.w = w;
  const s = parseOptionalNonNegInt(search.s);
  if (s !== undefined) result.s = s;
  if (typeof search.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search.d)) {
    result.d = search.d;
  }
  if (typeof search.lvl === "string" && search.lvl.length > 0) {
    result.lvl = search.lvl;
  }
  if (typeof search.b === "string" && /^[0-9a-fA-F]+$/.test(search.b)) {
    result.b = search.b;
  }
  if (typeof search.mv === "string" && /^[A-Za-z0-9_-]+$/.test(search.mv)) {
    result.mv = search.mv;
  }
  const step = parseOptionalNonNegInt(search.step);
  if (step !== undefined) result.step = step;

  return result;
}
