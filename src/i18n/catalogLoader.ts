import type { Catalog, CatalogLoader, CatalogModule } from "./catalog.types";

const catalogModules = import.meta.glob<CatalogModule>([
  "./catalogs/*.ts",
  "!./catalogs/en.ts",
  "!./catalogs/*.meta.ts",
]);

const importers = new Map<string, () => Promise<CatalogModule>>();
for (const [modPath, importer] of Object.entries(catalogModules)) {
  const match = /^\.\/catalogs\/([^/]+)\.ts$/.exec(modPath);
  if (!match) continue;
  const code = match[1];
  // `en` is statically bundled with the translator; metadata modules carry no messages.
  if (code === "en" || code.endsWith(".meta")) continue;
  importers.set(code, importer);
}

const cache = new Map<string, Promise<Catalog>>();

/**
 * Lazily dynamic-imports one non-default locale catalog chunk and caches the resolved
 * catalog. Rejects for unknown codes or chunk-load failures (cache entry is dropped so a
 * later attempt can retry).
 */
export const loadCatalog: CatalogLoader = (code) => {
  const cached = cache.get(code);
  if (cached) return cached;
  const importer = importers.get(code);
  if (!importer) {
    return Promise.reject(new Error(`Unsupported locale catalog: "${code}"`));
  }
  const promise = importer()
    .then((mod) => {
      const catalog = mod.default;
      if (!catalog || typeof catalog !== "object") {
        throw new Error(`Locale catalog "${code}" must have a default-exported catalog object`);
      }
      return catalog;
    })
    .catch((error: unknown) => {
      cache.delete(code);
      throw error;
    });
  cache.set(code, promise);
  return promise;
};

/** Test-only hook to clear the loader cache between cases. */
export function resetCatalogLoaderCacheForTests(): void {
  cache.clear();
}
