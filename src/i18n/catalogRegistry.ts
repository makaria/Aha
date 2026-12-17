import type { LocaleMeta } from "./catalog.types";

interface LocaleMetaModule {
  readonly meta: LocaleMeta;
}

const LOCALE_CODE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

function validateLocaleMeta(meta: LocaleMeta, fileCode: string): LocaleMeta {
  if (!meta || typeof meta !== "object") {
    throw new Error(`Invalid locale metadata for "${fileCode}": expected an object`);
  }
  if (typeof meta.code !== "string" || !LOCALE_CODE_PATTERN.test(meta.code)) {
    throw new Error(`Invalid locale code "${String(meta.code)}" in ${fileCode}.meta.ts`);
  }
  if (meta.code !== fileCode) {
    throw new Error(
      `Locale code "${meta.code}" in catalogs/${fileCode}.meta.ts must match its filename`,
    );
  }
  if (typeof meta.name !== "string" || meta.name.trim() === "") {
    throw new Error(`Locale "${meta.code}" must declare a non-empty endonym name`);
  }
  if (meta.dir !== "ltr" && meta.dir !== "rtl") {
    throw new Error(`Locale "${meta.code}" must declare dir "ltr" or "rtl"`);
  }
  if (typeof meta.order !== "number" || !Number.isFinite(meta.order)) {
    throw new Error(`Locale "${meta.code}" must declare a finite order`);
  }
  return meta;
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
  return locales.sort(
    (a, b) => a.order - b.order || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
  );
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

function normalizeLanguageTag(tag: string): string {
  return tag.trim().replace(/_/g, "-").toLowerCase();
}

/**
 * Resolves a browser language list against a locale registry: exact tag match first, then a
 * base-language match only when the registry has exactly one locale for that base.
 */
export function resolveLocaleFromLanguages(
  locales: readonly LocaleMeta[],
  languages: readonly string[],
): string | null {
  for (const raw of languages) {
    if (typeof raw !== "string") continue;
    const tag = normalizeLanguageTag(raw);
    if (!tag) continue;
    const exact = locales.find((locale) => locale.code.toLowerCase() === tag);
    if (exact) return exact.code;
    const base = tag.split("-")[0];
    const baseMatches = locales.filter(
      (locale) => locale.code.toLowerCase().split("-")[0] === base,
    );
    if (baseMatches.length === 1) return baseMatches[0].code;
  }
  return null;
}

/** Resolves the negotiated browser locale against the registered locales. */
export function resolveBrowserLocale(languages: readonly string[]): string | null {
  return resolveLocaleFromLanguages(SUPPORTED_LOCALES, languages);
}
