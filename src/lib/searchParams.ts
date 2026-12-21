import { ParseError } from "./parse";

/**
 * Parses a URL query parameter into a non-negative integer, returning undefined if absent or invalid.
 */
export function parseOptionalNonNegInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  let n: number;
  if (typeof raw === "number") {
    n = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") return undefined;
    n = Number(trimmed);
  } else {
    return undefined;
  }
  if (!Number.isInteger(n) || n < 0) return undefined;
  return n === 0 ? 0 : n;
}

/**
 * Strictly parses a present URL query parameter into a non-negative integer, throwing ParseError if invalid.
 */
export function parseUrlNonNegInt(raw: unknown, path: string): number {
  const n = parseOptionalNonNegInt(raw);
  if (n === undefined) {
    throw new ParseError(path, "expected a non-negative integer");
  }
  return n;
}

/**
 * Builds a shareable URL by replacing only the known game query parameters on `currentHref`
 * with the defined values from `search`.
 */
export function buildSearchUrl(
  currentHref: string,
  search: object,
  knownKeys: readonly string[],
): string {
  const record = search as Record<string, unknown>;
  try {
    const url = new URL(currentHref);
    for (const key of knownKeys) {
      url.searchParams.delete(key);
    }
    for (const key of knownKeys) {
      const val = record[key];
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
    return url.toString();
  } catch {
    const params = new URLSearchParams();
    for (const key of knownKeys) {
      const val = record[key];
      if (val !== undefined) {
        params.set(key, String(val));
      }
    }
    const qs = params.toString();
    if (!currentHref) return qs ? `?${qs}` : "";
    const base = currentHref.split("?")[0];
    return qs ? `${base}?${qs}` : base;
  }
}
