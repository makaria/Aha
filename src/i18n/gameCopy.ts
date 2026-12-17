import type { GameMeta } from "@/config/games.types";
import { getGameCopy } from "./gameCopyCore";
import type { GameCopy } from "./gameCopy.types";
import { useT } from "./react";

export { getGameCopy };
export type { GameCopy };

/** React binding for localized game metadata copy. */
export function useGameCopy(game: GameMeta): GameCopy {
  return getGameCopy(game, useT());
}
