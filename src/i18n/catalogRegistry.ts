import type { LocaleMeta } from "./catalog.types";
import { resolveLocaleFromLanguages, sortLocaleMetas, validateLocaleMeta } from "./localeMeta";

export { resolveLocaleFromLanguages };

interface LocaleMetaModule {
  readonly meta: LocaleMeta;
}

const metaModules = import.meta.glob<LocaleMetaModule>("./catalogs/*.meta.ts", { eager: true });

function discoverLocales(): readonly LocaleMeta[] {
  const seen = new Set<string>();
  const locales: LocaleMeta[] = [];
  for (const [modPath, mod] of Object.entries(metaModules)) {
    const match = /^\.\/catalogs\/([^/]+)\.meta\.ts$/.exec(modPath);
    if (!match) continue;
    const meta = validateLocaleMeta(mod.meta, match[1]);
    if (seen.has(meta.code)) {
      throw new Error(`Duplicate locale metadata for "${meta.code}"`);
    }
    seen.add(meta.code);
    locales.push(meta);
  }
  return sortLocaleMetas(locales);
}

/** All locales discovered from `src/i18n/catalogs/*.meta.ts`, ordered for the switcher. */
export const SUPPORTED_LOCALES: readonly LocaleMeta[] = discoverLocales();

const localesByCode = new Map(SUPPORTED_LOCALES.map((locale) => [locale.code, locale]));

export function getLocaleMeta(code: string): LocaleMeta | undefined {
  return localesByCode.get(code);
}

export function isSupportedLocale(code: string): boolean {
  return localesByCode.has(code);
}

/** Resolves the negotiated browser locale against the registered locales. */
export function resolveBrowserLocale(languages: readonly string[]): string | null {
  return resolveLocaleFromLanguages(SUPPORTED_LOCALES, languages);
}
