import { useSyncExternalStore } from "react";
import type { Message, Translate } from "./catalog.types";
import {
  getLocale,
  getServerLocale,
  getServerTranslator,
  getTranslator,
  subscribeLocale,
} from "./localeStore";

function useTranslator(): Translate {
  return useSyncExternalStore(subscribeLocale, getTranslator, getServerTranslator);
}

/** Current locale code (SSR/first hydration render always uses `"en"`). */
export function useLocale(): string {
  return useSyncExternalStore(subscribeLocale, getLocale, getServerLocale);
}

/** Bound translator for the current locale (callable as `t(key, params?)`). */
export function useT(): Translate {
  return useTranslator();
}

/** Formats a locale-free message descriptor for the current locale. */
export function useMessage(message: Message | null | undefined): string {
  const translate = useTranslator();
  return message ? translate.formatMessage(message) : "";
}
