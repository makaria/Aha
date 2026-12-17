import type { GameMeta } from "../config/games.types.ts";
import type { GameManifestCopy, RootManifestCopy } from "../config/manifest.types.ts";
import type { LocaleMeta, Translate } from "./catalog.types.ts";
import { getGameCopy } from "./gameCopyCore.ts";

export function getRootManifestCopy(
  games: readonly GameMeta[],
  locale: LocaleMeta,
  translate: Translate,
): RootManifestCopy {
  const copies = games.map((game) => getGameCopy(game, translate));
  const gameList = copies.map((copy) => copy.title).join(", ");
  return {
    lang: locale.code,
    dir: locale.dir,
    name: translate.t("app.manifest.root.name"),
    shortName: translate.t("app.manifest.root.shortName"),
    description: gameList
      ? translate.t("app.manifest.root.description", { games: gameList })
      : translate.t("app.manifest.root.descriptionEmpty"),
    shortcuts: copies.map((copy) => ({
      name: copy.title,
      shortName: copy.shortTitle,
      description: copy.description,
    })),
  };
}

export function getGameManifestCopy(
  game: GameMeta,
  locale: LocaleMeta,
  translate: Translate,
): GameManifestCopy {
  const copy = getGameCopy(game, translate);
  return {
    lang: locale.code,
    dir: locale.dir,
    name: copy.title,
    shortName: copy.shortTitle,
    description: copy.description,
  };
}
