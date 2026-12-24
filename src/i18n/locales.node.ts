import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Catalog, LocaleMeta } from "./catalog.types.ts";
import { sortLocaleMetas, validateLocaleMeta } from "./localeMeta.ts";

interface LocaleMetaModule {
  readonly meta?: LocaleMeta;
}

interface CatalogModule {
  readonly default?: Catalog;
}

/** Discovers `src/i18n/catalogs/*.meta.ts` locale metadata at build time (Node fs, no Vite). */
export async function discoverLocalesInNode(): Promise<readonly LocaleMeta[]> {
  const dir = fileURLToPath(new URL("./catalogs", import.meta.url));
  const seen = new Set<string>();
  const locales: LocaleMeta[] = [];
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".meta.ts")) continue;
      const fileCode = entry.name.slice(0, -".meta.ts".length);
      const mod = (await import(
        pathToFileURL(path.join(dir, entry.name)).href
      )) as LocaleMetaModule;
      if (mod.meta) {
        const meta = validateLocaleMeta(mod.meta, fileCode);
        if (seen.has(meta.code)) {
          throw new Error(`Duplicate locale metadata for "${meta.code}"`);
        }
        seen.add(meta.code);
        locales.push(meta);
      }
    }
  }
  return sortLocaleMetas(locales);
}

/** Loads one locale catalog module for build-time artifact generation. */
export async function loadLocaleCatalogInNode(code: string): Promise<Catalog> {
  const catalogPath = fileURLToPath(new URL(`./catalogs/${code}.ts`, import.meta.url));
  const mod = (await import(pathToFileURL(catalogPath).href)) as CatalogModule;
  if (!mod.default) {
    throw new Error(`Locale catalog "${code}" must default-export its catalog object`);
  }
  return mod.default;
}

export async function loadLocaleCatalogsInNode(
  locales: readonly LocaleMeta[],
): Promise<Record<string, Catalog>> {
  const entries = await Promise.all(
    locales.map(
      async (locale) => [locale.code, await loadLocaleCatalogInNode(locale.code)] as const,
    ),
  );
  return Object.fromEntries(entries);
}
