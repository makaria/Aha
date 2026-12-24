import type { LocaleMeta } from "./catalog.types.ts";

export const DEFAULT_LOCALE = "en";

const LOCALE_CODE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

export function validateLocaleMeta(meta: LocaleMeta, fileCode: string): LocaleMeta {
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

export function sortLocaleMetas(locales: readonly LocaleMeta[]): LocaleMeta[] {
  return [...locales].sort(
    (a, b) => a.order - b.order || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
  );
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
