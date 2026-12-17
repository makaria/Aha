import type {
  ArgsFor,
  Catalog,
  EnCatalog,
  Message,
  MessageKey,
  MessageParams,
  ParamsForKey,
  PluralBaseKey,
  PluralParamsForKeyOf,
  Translate,
  Translator,
} from "./catalog.types";
import { en } from "./catalogs/en.ts";

const PLACEHOLDER_PATTERN = /\{\{([^{}]+)\}\}/g;

function warnDev(message: string): void {
  const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
  if (env?.DEV) {
    console.warn(`[i18n] ${message}`);
  }
}

/** Single-pass `{{name}}` interpolation; substituted values are never re-scanned. */
export function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(PLACEHOLDER_PATTERN, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) {
      warnDev(`Missing interpolation param "${name}" for template "${template}"`);
      return match;
    }
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

const pluralRulesCache = new Map<string, Intl.PluralRules | null>();

function getPluralRules(locale: string): Intl.PluralRules | null {
  if (pluralRulesCache.has(locale)) return pluralRulesCache.get(locale) ?? null;
  let rules: Intl.PluralRules | null = null;
  try {
    rules = new Intl.PluralRules(locale);
  } catch {
    rules = null;
  }
  pluralRulesCache.set(locale, rules);
  return rules;
}

type CatalogMap = Readonly<Record<string, Catalog | undefined>>;

function lookupTemplate(map: CatalogMap, locale: string, key: string): string | undefined {
  const template = map[locale]?.[key];
  return typeof template === "string" ? template : undefined;
}

function translateKey(
  map: CatalogMap,
  locale: string,
  fallback: string,
  fallbackCatalog: Catalog,
  key: string,
  params?: MessageParams,
): string {
  const local = lookupTemplate(map, locale, key);
  if (local !== undefined) return interpolate(local, params);
  const fallbackTemplate = lookupTemplate(map, fallback, key) ?? fallbackCatalog[key] ?? undefined;
  if (typeof fallbackTemplate === "string") return interpolate(fallbackTemplate, params);
  warnDev(`Missing message key "${key}" in locale "${locale}" (fallback "${fallback}")`);
  return key;
}

function translatePlural(
  map: CatalogMap,
  locale: string,
  fallback: string,
  fallbackCatalog: Catalog,
  base: string,
  count: number,
  params?: MessageParams,
): string {
  const injected: MessageParams = { ...params, count };
  const category = getPluralRules(locale)?.select(count) ?? getPluralRules(fallback)?.select(count);

  const localeCatalog = map[locale];
  const localeKey = (key: string) => lookupTemplateIfPresent(localeCatalog, key);
  const fallbackKey = (key: string) => {
    const template = lookupTemplate(map, fallback, key) ?? fallbackCatalog[key];
    return typeof template === "string" ? template : undefined;
  };

  // Exact fallback order: locale category → en category → locale .other → en .other → key.
  if (category) {
    const localCategory = localeKey(`${base}.${category}`);
    if (localCategory !== undefined) return interpolate(localCategory, injected);
    const fallbackCategory = fallbackKey(`${base}.${category}`);
    if (fallbackCategory !== undefined) return interpolate(fallbackCategory, injected);
  }
  const localeOther = localeKey(`${base}.other`);
  if (localeOther !== undefined) return interpolate(localeOther, injected);
  const fallbackOther = fallbackKey(`${base}.other`);
  if (fallbackOther !== undefined) return interpolate(fallbackOther, injected);

  warnDev(`Missing plural message "${base}" in locale "${locale}" (fallback "${fallback}")`);
  return base;
}

function lookupTemplateIfPresent(catalog: Catalog | undefined, key: string): string | undefined {
  const template = catalog?.[key];
  return typeof template === "string" ? template : undefined;
}

/**
 * Pure translator factory: `t`/`plural` with fallback chain (active locale → fallback → key)
 * and `Intl.PluralRules` category selection. `C` defaults to the English catalog for typing.
 * The returned translator is callable (`t(key, params)`) and also exposes `.t`/`.plural`/
 * `.formatMessage`/`.locale`.
 */
export function createTranslator<C extends Catalog = EnCatalog>(
  catalogs: CatalogMap,
  locale: string,
  fallback = "en",
): Translator<C> {
  const fallbackCatalog: Catalog = catalogs[fallback] ?? (fallback === "en" ? (en as Catalog) : {});
  const t = (key: string, params?: MessageParams): string =>
    translateKey(catalogs, locale, fallback, fallbackCatalog, key, params);
  const plural = (base: string, count: number, params?: MessageParams): string =>
    translatePlural(catalogs, locale, fallback, fallbackCatalog, base, count, params);
  const translateFn = (key: string, params?: MessageParams): string => t(key, params);
  return Object.assign(translateFn, {
    locale,
    t: t as Translator<C>["t"],
    plural: plural as Translator<C>["plural"],
    formatMessage(message: Message): string {
      if (message.kind === "plural") {
        return plural(message.base, message.count, message.params);
      }
      return t(message.key, message.params);
    },
  }) as unknown as Translator<C>;
}

const englishTranslator: Translate = createTranslator({ en }, "en");
let activeTranslator: Translate = englishTranslator;

/** English fallback translator (used as an engine-side default). */
export function getEnglishTranslator(): Translate {
  return englishTranslator;
}

/** Activates the translator backing the runtime `t`/`plural`/`formatMessage` helpers. */
export function setActiveTranslator(translator: Translate): void {
  activeTranslator = translator;
}

export function getActiveTranslator(): Translate {
  return activeTranslator;
}

/** Runtime translate bound to the active locale store. */
export function t<K extends MessageKey>(key: K, ...args: ArgsFor<ParamsForKey<K>>): string {
  return (activeTranslator.t as (key: string, params?: MessageParams) => string)(
    key,
    args[0] as MessageParams | undefined,
  );
}

/** Runtime plural translate bound to the active locale store. */
export function plural<B extends PluralBaseKey>(
  base: B,
  count: number,
  ...args: ArgsFor<PluralParamsForKeyOf<EnCatalog, B>>
): string {
  return (
    activeTranslator.plural as (base: string, count: number, params?: MessageParams) => string
  )(base, count, args[0] as MessageParams | undefined);
}

/** Formats a locale-free message descriptor with the active (or provided) translator. */
export function formatMessage(message: Message, translate?: Translate): string {
  const translator = translate ?? activeTranslator;
  if (message.kind === "plural") {
    return (translator.plural as (base: string, count: number, params?: MessageParams) => string)(
      message.base,
      message.count,
      message.params,
    );
  }
  return (translator.t as (key: string, params?: MessageParams) => string)(
    message.key,
    message.params,
  );
}
