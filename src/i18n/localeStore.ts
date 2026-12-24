import { createLocalStore, resetLocalStoreMemoryForTests } from "@/lib/localStore";
import type { LocalStore, StorageLike } from "@/lib/localStore.types";
import type { Catalog, CatalogLoader, LocaleMeta, Translate } from "./catalog.types";
import { en } from "./catalogs/en";
import { resolveLocaleFromLanguages, SUPPORTED_LOCALES } from "./catalogRegistry";
import { DEFAULT_LOCALE } from "./localeMeta";
import { createTranslator, getEnglishTranslator, setActiveTranslator } from "./translate";

export const LOCALE_PREFERENCE_KEY = "app:locale";
export const PWA_LOCALE_PREFERENCE_KEY = "app:pwa-locale";
export { DEFAULT_LOCALE };

const DEFAULT_LOCALES = SUPPORTED_LOCALES;

function isLocaleIn(locales: readonly LocaleMeta[], code: string): boolean {
  return locales.some((locale) => locale.code === code);
}

function metaFor(locales: readonly LocaleMeta[], code: string): LocaleMeta | undefined {
  return locales.find((locale) => locale.code === code);
}

function warnDev(message: string): void {
  const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
  if (env?.DEV) {
    console.warn(`[i18n] ${message}`);
  }
}

const englishTranslator: Translate = getEnglishTranslator();

let locales: readonly LocaleMeta[] = DEFAULT_LOCALES;
let catalogs: Record<string, Catalog> = { [DEFAULT_LOCALE]: en };
let locale = DEFAULT_LOCALE;
let translator: Translate = englishTranslator;
let catalogLoader: CatalogLoader | null = null;
let storageOverride: StorageLike | undefined;
let languagesOverride: readonly string[] | null = null;
let preferenceStore: LocalStore<string> | null = null;
let pinnedStore: LocalStore<string> | null = null;
let installedPwa = false;
let requestVersion = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function getPreferenceStore(): LocalStore<string> {
  preferenceStore ??= createLocalStore<string>({
    key: LOCALE_PREFERENCE_KEY,
    defaultValue: "",
    parse: (raw) => (typeof raw === "string" ? raw : ""),
    storage: storageOverride,
  });
  return preferenceStore;
}

function getPinnedStore(): LocalStore<string> {
  pinnedStore ??= createLocalStore<string>({
    key: PWA_LOCALE_PREFERENCE_KEY,
    defaultValue: "",
    parse: (raw) => (typeof raw === "string" ? raw : ""),
    storage: storageOverride,
  });
  return pinnedStore;
}

function applyDocumentLocale(code: string): void {
  if (typeof document === "undefined" || !document.documentElement) return;
  const meta = metaFor(locales, code);
  document.documentElement.lang = code;
  document.documentElement.dir = meta?.dir ?? "ltr";
}

function readBrowserLanguages(): readonly string[] {
  if (languagesOverride) return languagesOverride;
  if (typeof navigator === "undefined") return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  if (typeof navigator.language === "string" && navigator.language.length > 0) {
    return [navigator.language];
  }
  return [];
}

function detectLocale(): string | null {
  return resolveLocaleFromLanguages(locales, readBrowserLanguages());
}

function persistLocaleChoice(code: string): void {
  if (installedPwa) getPinnedStore().set(code);
  else getPreferenceStore().set(code);
}

function commitLocale(code: string, persist: boolean): void {
  const changed = code !== locale;
  if (changed) {
    locale = code;
    translator = createTranslator(catalogs, code);
    setActiveTranslator(translator);
  }
  applyDocumentLocale(code);
  if (persist && typeof window !== "undefined") {
    persistLocaleChoice(code);
  }
  if (changed) notify();
}

async function loadAndCommit(code: string, request: number, persist: boolean): Promise<boolean> {
  if (!isLocaleIn(locales, code)) {
    warnDev(`Unsupported locale "${code}"`);
    return false;
  }
  if (code !== DEFAULT_LOCALE && !catalogs[code]) {
    if (!catalogLoader) {
      warnDev(`No catalog loader registered for locale "${code}"`);
      return false;
    }
    let loaded: Catalog;
    try {
      loaded = await catalogLoader(code);
    } catch (error) {
      if (request === requestVersion) {
        const reason = error instanceof Error ? error.message : String(error);
        warnDev(`Failed to load locale catalog "${code}": ${reason}`);
      }
      return false;
    }
    if (request !== requestVersion) return false;
    catalogs = { ...catalogs, [code]: loaded };
  }
  if (request !== requestVersion) return false;
  commitLocale(code, persist);
  return true;
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLocale(): string {
  return locale;
}

export function getServerLocale(): string {
  return DEFAULT_LOCALE;
}

export function getTranslator(): Translate {
  return translator;
}

export function getServerTranslator(): Translate {
  return englishTranslator;
}

export interface InitLocaleOptions {
  loader?: CatalogLoader | null;
  languages?: readonly string[];
  /** True inside an installed standalone PWA window: pin the locale and ignore browser changes. */
  installed?: boolean;
}

/**
 * Client startup: reads the saved `app:locale` choice (or browser detection when absent) and
 * commits the locale once its catalog is available. Saved/en fallbacks apply synchronously;
 * a non-en catalog is lazy-loaded before committing. Never persists auto-detection.
 * Installed PWAs prefer a previously pinned `app:pwa-locale` (ignoring `app:locale` and browser
 * detection) and pin the resolved locale on first launch.
 */
export function initLocale(options: InitLocaleOptions = {}): Promise<void> {
  if (options.loader !== undefined) catalogLoader = options.loader;
  installedPwa = Boolean(options.installed);
  if (typeof window === "undefined") return Promise.resolve();

  const pinnedRaw = installedPwa ? getPinnedStore().getSnapshot() : "";
  const pinned = pinnedRaw && isLocaleIn(locales, pinnedRaw) ? pinnedRaw : null;
  const savedRaw = getPreferenceStore().getSnapshot();
  const saved = savedRaw && isLocaleIn(locales, savedRaw) ? savedRaw : null;
  const detected = options.languages
    ? resolveLocaleFromLanguages(locales, options.languages)
    : detectLocale();
  const target = pinned ?? saved ?? detected ?? DEFAULT_LOCALE;
  const pinAfterCommit = installedPwa && pinned === null;

  if (target === DEFAULT_LOCALE) {
    commitLocale(DEFAULT_LOCALE, false);
    if (pinAfterCommit) getPinnedStore().set(DEFAULT_LOCALE);
    return Promise.resolve();
  }

  const request = ++requestVersion;
  return loadAndCommit(target, request, false).then((ok) => {
    if (ok && pinAfterCommit) getPinnedStore().set(target);
  });
}

/**
 * Explicit locale choice: validates against the registry, loads the catalog if needed,
 * commits, persists `app:locale`, and applies document lang/dir. Resolves to `true` when
 * the locale is active afterwards; on load failure stays on the previous locale.
 */
export async function setLocale(next: string): Promise<boolean> {
  if (!isLocaleIn(locales, next)) {
    warnDev(`Unsupported locale "${next}"`);
    return false;
  }
  const request = ++requestVersion;
  if (next === locale) {
    if (typeof window !== "undefined") {
      persistLocaleChoice(next);
      applyDocumentLocale(next);
    }
    return true;
  }
  return loadAndCommit(next, request, true);
}

/**
 * Pins a build-time locale (offline standalone HTML): registers the inlined catalog and
 * commits immediately, ignoring saved preferences and browser detection.
 */
export function pinLocale(code: string, catalog: Catalog): boolean {
  if (!isLocaleIn(locales, code)) {
    warnDev(`Unsupported pinned locale "${code}"`);
    return false;
  }
  requestVersion += 1;
  catalogs = { ...catalogs, [code]: catalog };
  commitLocale(code, false);
  return true;
}

export interface ResetLocaleStoreForTestsOptions {
  locales?: readonly LocaleMeta[];
  catalogs?: Readonly<Record<string, Catalog>>;
  loader?: CatalogLoader | null;
  storage?: StorageLike;
  languages?: readonly string[];
}

/** Test-only reset helper restoring the store to its SSR/boot state. */
export function resetLocaleStoreForTests(options: ResetLocaleStoreForTestsOptions = {}): void {
  requestVersion += 1;
  locales = options.locales ?? DEFAULT_LOCALES;
  catalogs = { [DEFAULT_LOCALE]: en, ...options.catalogs };
  locale = DEFAULT_LOCALE;
  translator = englishTranslator;
  setActiveTranslator(englishTranslator);
  catalogLoader = options.loader ?? null;
  storageOverride = options.storage;
  languagesOverride = options.languages ?? null;
  preferenceStore = null;
  pinnedStore = null;
  installedPwa = false;
  listeners.clear();
  resetLocalStoreMemoryForTests();
}
