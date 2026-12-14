/**
 * Appends or updates `?v=<hash>` on a public asset path when a matching hash exists.
 * Preserves any leading `./`, `../`, or `/` prefix and existing query parameters.
 */
export function versionedAssetPath(
  relPath: string,
  versions: Readonly<Record<string, string>>,
): string {
  const [cleanPath, existingQuery] = relPath.split("?");
  const normalizedKey = cleanPath.replace(/^(?:\.\.?\/)+/, "").replace(/^\/+/, "");
  const hash = versions[normalizedKey];
  if (!hash) return relPath;
  if (!existingQuery) return `${cleanPath}?v=${hash}`;
  const params = new URLSearchParams(existingQuery);
  params.set("v", hash);
  return `${cleanPath}?${params.toString()}`;
}
