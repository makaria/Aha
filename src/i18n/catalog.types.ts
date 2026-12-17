import type { en } from "./catalogs/en";

/** The English catalog's shape — the source of truth for message keys and placeholders. */
export type EnCatalog = typeof en;

/** Every valid message key (derived from the English catalog). */
export type MessageKey = keyof EnCatalog & string;

/** Any locale's message catalog: flat dot-namespaced keys mapped to plain-text templates. */
export type Catalog = Readonly<Record<string, string>>;

/** Shape of a locale catalog module (default export). */
export interface CatalogModule {
  readonly default: Catalog;
}

/** Loads one locale's catalog (lazy chunk loader on the web, stub in offline bundles). */
export type CatalogLoader = (code: string) => Promise<Catalog>;

/** Interpolation values; plain text only, never re-scanned. */
export type MessageParam = string | number;
export type MessageParams = Readonly<Record<string, MessageParam>>;

/** Extracts `{{name}}` placeholder names from a template string literal type. */
export type ParamNames<S extends string> = S extends `${string}{{${infer Name}}}${infer Rest}`
  ? Name | ParamNames<Rest>
  : never;

/** Required params object for a template, or `never` when the template has no placeholders. */
export type ParamsForTemplate<S extends string> = [ParamNames<S>] extends [never]
  ? never
  : { readonly [P in ParamNames<S>]: MessageParam };

/** Params inferred from the English template for key `K`. */
export type ParamsForKey<K extends MessageKey> = ParamsForTemplate<EnCatalog[K]>;

/** `foo` for a key `foo.other` — plural bases are keys ending in `.other`. */
export type PluralBaseOfKey<K extends string> = K extends `${infer Base}.other` ? Base : never;

/** Plural base keys available in the English catalog. */
export type PluralBaseKey = PluralBaseOfKey<MessageKey>;

export type KeyOfCatalog<C extends Catalog> = keyof C & string;

export type PluralBaseKeyOfCatalog<C extends Catalog> = PluralBaseOfKey<KeyOfCatalog<C>>;

/** Params inferred from catalog `C`'s template for key `K`. */
export type ParamsForKeyOf<C extends Catalog, K extends KeyOfCatalog<C>> = ParamsForTemplate<
  C[K] & string
>;

/** Params for a plural call, inferred from `.other` minus the injected `count`. */
export type PluralParamsForKeyOf<C extends Catalog, B extends PluralBaseKeyOfCatalog<C>> = [
  ParamsForTemplate<C[`${B}.other`] & string>,
] extends [never]
  ? never
  : Omit<ParamsForTemplate<C[`${B}.other`] & string>, "count">;

/** Rest-args tuple: `[params]` when params are required, `[]` when the template has none. */
export type ArgsFor<P> = [P] extends [never] ? [] : keyof P extends never ? [] : [params: P];

export interface MessageKeyDescriptor {
  readonly kind: "key";
  readonly key: MessageKey;
  readonly params?: MessageParams;
}

export interface PluralMessageDescriptor {
  readonly kind: "plural";
  readonly base: PluralBaseKey;
  readonly count: number;
  readonly params?: MessageParams;
}

/** Locale-free message descriptor, safe to retain in engine state. */
export type Message = MessageKeyDescriptor | PluralMessageDescriptor;

/** Typed translate/plural/format surface for catalog `C` (callable as `t(key, params)`). */
export interface Translator<C extends Catalog> {
  readonly locale: string;
  <K extends KeyOfCatalog<C>>(key: K, ...args: ArgsFor<ParamsForKeyOf<C, K>>): string;
  t<K extends KeyOfCatalog<C>>(key: K, ...args: ArgsFor<ParamsForKeyOf<C, K>>): string;
  plural<B extends PluralBaseKeyOfCatalog<C>>(
    base: B,
    count: number,
    ...args: ArgsFor<PluralParamsForKeyOf<C, B>>
  ): string;
  formatMessage(message: Message): string;
}

/** English-typed translator (the shape call sites use). */
export type Translate = Translator<EnCatalog>;

/** Bound plural function type. */
export type Plural = Translate["plural"];

/** Per-locale metadata: kept separate from messages so listing locales never loads catalogs. */
export interface LocaleMeta {
  readonly code: string;
  /** Endonym shown in the language switcher. */
  readonly name: string;
  readonly dir: "ltr" | "rtl";
  readonly order: number;
}
