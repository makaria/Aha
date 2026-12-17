import type {
  ArgsFor,
  EnCatalog,
  Message,
  MessageKeyDescriptor,
  MessageParams,
  PluralBaseKey,
  PluralMessageDescriptor,
  PluralParamsForKeyOf,
} from "./catalog.types";
import type { ParamsForKey } from "./catalog.types";

/** Creates a locale-free key message descriptor (`msg("key", { param })`). */
export function msg<K extends keyof EnCatalog & string>(
  key: K,
  ...args: ArgsFor<ParamsForKey<K>>
): MessageKeyDescriptor {
  return { kind: "key", key, params: args[0] as MessageParams | undefined };
}

/** Creates a locale-free plural message descriptor; `{{count}}` is injected when formatted. */
export function plural<B extends PluralBaseKey>(
  base: B,
  count: number,
  ...args: ArgsFor<PluralParamsForKeyOf<EnCatalog, B>>
): PluralMessageDescriptor {
  return {
    kind: "plural",
    base,
    count,
    params: args[0] as MessageParams | undefined,
  };
}

export type { Message };
