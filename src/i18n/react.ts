import { useSyncExternalStore } from "react";
import type { GameMeta } from "@/config/games.types";
import type { Message, Translate } from "./catalog.types";
import { getGameCopy, type GameCopy } from "./gameCopy";
import {
  getLocale,
  getServerLocale,
  getServerTranslator,
  getTranslator,
  subscribeLocale,
} from "./localeStore";

export { getGameCopy, type GameCopy };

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

/** Formats a locale-free message descriptor (or passes through a string) for the current locale. */
export function useMessage(message: Message | string | null | undefined): string {
  const translate = useTranslator();
  if (!message) return "";
  return typeof message === "string" ? message : translate.formatMessage(message);
}

/** Localized metadata copy for a game (returns undefined when `game` is undefined). */
export function useGameCopy(game: GameMeta): GameCopy;
export function useGameCopy(game: GameMeta | undefined): GameCopy | undefined;
export function useGameCopy(game: GameMeta | undefined): GameCopy | undefined {
  const translate = useTranslator();
  return game ? getGameCopy(game, translate) : undefined;
}
