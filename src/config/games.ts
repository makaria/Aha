import type { GameConfigModule, GameMeta } from "./games.types";

export type { GameConfigModule, GameMeta, GameRoutePath } from "./games.types";
export { AHA_THEME_COLOR, buildGameManifest, buildRootManifest } from "./manifest.ts";
export type {
  WebAppManifest,
  WebManifestIcon,
  WebManifestLaunchHandler,
  WebManifestShortcut,
} from "./manifest.types";

const discoveredModules = import.meta.glob<GameConfigModule>("../games/*/game.config.ts", {
  eager: true,
});

export const GAMES: readonly GameMeta[] = Object.values(discoveredModules)
  .map((mod) => mod.gameConfig)
  .sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || a.title.localeCompare(b.title));

export function findGameByPath(pathname: string): GameMeta | undefined {
  const normalized =
    pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  return GAMES.find((game) => game.to === normalized);
}
