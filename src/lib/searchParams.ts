/**
 * Parses a URL query parameter into a non-negative integer, returning undefined if absent or invalid.
 */
export function parseOptionalNonNegInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}
