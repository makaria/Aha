/**
 * Normalizes a Vite/router base path to always start and end with `/`
 * (e.g. `""` or `"/"` -> `"/"`, `"/Aha"` or `"Aha/"` -> `"/Aha/"`).
 */
export function normalizeBasePath(base = "/"): string {
  const trimmed = base.trim();
  if (!trimmed || trimmed === "/") return "/";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}
