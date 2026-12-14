import { parseOptionalNonNegInt } from "@/lib/searchParams";
import type { Difficulty } from "./engine/types";

export interface ChatNoirSearch {
  d?: Difficulty;
  s?: number;
  r?: number;
  c?: number;
  m?: string;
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
