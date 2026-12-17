import type { GameMeta } from "../config/games.types.ts";
import type { Translate } from "./catalog.types.ts";
import type { GameCopy } from "./gameCopy.types.ts";

type GameMetaKey =
  | "game.chatNoir.meta.title"
  | "game.chatNoir.meta.shortTitle"
  | "game.chatNoir.meta.description"
  | "game.chatNoir.meta.tag"
  | "game.mineSweeper.meta.title"
  | "game.mineSweeper.meta.shortTitle"
  | "game.mineSweeper.meta.description"
  | "game.mineSweeper.meta.tag"
  | "game.lavaFountain.meta.title"
  | "game.lavaFountain.meta.shortTitle"
  | "game.lavaFountain.meta.description"
  | "game.lavaFountain.meta.tag";

interface GameCopyKeys {
  title: GameMetaKey;
  shortTitle: GameMetaKey;
  description: GameMetaKey;
  tag: GameMetaKey;
}

export const GAME_COPY_KEYS: Readonly<Record<string, GameCopyKeys | undefined>> = {
  "chat-noir": {
    title: "game.chatNoir.meta.title",
    shortTitle: "game.chatNoir.meta.shortTitle",
    description: "game.chatNoir.meta.description",
    tag: "game.chatNoir.meta.tag",
  },
  "mine-sweeper": {
    title: "game.mineSweeper.meta.title",
    shortTitle: "game.mineSweeper.meta.shortTitle",
    description: "game.mineSweeper.meta.description",
    tag: "game.mineSweeper.meta.tag",
  },
  "lava-fountain": {
    title: "game.lavaFountain.meta.title",
    shortTitle: "game.lavaFountain.meta.shortTitle",
    description: "game.lavaFountain.meta.description",
    tag: "game.lavaFountain.meta.tag",
  },
};

/**
 * Localized display copy for a game. Unknown slugs fall back to the English
 * `game.config.ts` metadata so newly added games remain renderable before their catalog
 * keys are added.
 */
export function getGameCopy(game: GameMeta, translate: Translate): GameCopy {
  const keys = GAME_COPY_KEYS[game.slug];
  if (!keys) {
    return {
      title: game.title,
      shortTitle: game.shortTitle,
      description: game.description,
      tag: game.tag,
    };
  }
  return {
    title: translate(keys.title),
    shortTitle: translate(keys.shortTitle),
    description: translate(keys.description),
    tag: translate(keys.tag),
  };
}
