import type { GameMeta } from "../config/games.types.ts";
import type { MessageKey, Translate } from "./catalog.types.ts";
import { en } from "./catalogs/en.ts";

export interface GameCopy {
  title: string;
  shortTitle: string;
  description: string;
  tag: string;
}

function camelCaseSlug(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

/**
 * Localized display copy for a game. Derives catalog keys dynamically from `game.slug` and
 * falls back to the English `game.config.ts` metadata if a newly added game's catalog keys
 * are not yet present.
 */
export function getGameCopy(game: GameMeta, translate: Translate): GameCopy {
  const prefix = `game.${camelCaseSlug(game.slug)}.meta`;
  const titleKey = `${prefix}.title`;
  if (!Object.hasOwn(en, titleKey)) {
    return {
      title: game.title,
      shortTitle: game.shortTitle,
      description: game.description,
      tag: game.tag,
    };
  }
  const tLoose = translate as unknown as (key: MessageKey) => string;
  return {
    title: tLoose(`${prefix}.title` as MessageKey),
    shortTitle: tLoose(`${prefix}.shortTitle` as MessageKey),
    description: tLoose(`${prefix}.description` as MessageKey),
    tag: tLoose(`${prefix}.tag` as MessageKey),
  };
}
