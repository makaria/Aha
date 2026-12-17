import { versionedAssetPath } from "./assetVersion.ts";
import type { GameMeta } from "./games.types.ts";
import type { GameManifestCopy, RootManifestCopy, WebAppManifest } from "./manifest.types.ts";

export const AHA_THEME_COLOR = "#defbed";

/**
 * Generates the root Web App Manifest for the full Aha! suite relative to `./manifest.webmanifest`.
 */
export function buildRootManifest(
  games: readonly GameMeta[],
  assetVersions: Readonly<Record<string, string>> = {},
  copy?: RootManifestCopy,
): WebAppManifest {
  const gameList = games.map((g) => g.title).join(", ");
  return {
    id: "./",
    name: copy?.name ?? "Aha! — Algorithm Puzzle Games",
    short_name: copy?.shortName ?? "Aha!",
    description:
      copy?.description ??
      (gameList
        ? `Interactive algorithm puzzle games: ${gameList}.`
        : "Interactive algorithm puzzle games."),
    lang: copy?.lang ?? "en",
    dir: copy?.dir ?? "ltr",
    orientation: "any",
    start_url: "./",
    scope: "./",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#f7f8fa",
    theme_color: AHA_THEME_COLOR,
    categories: ["games", "puzzle", "education"],
    launch_handler: {
      client_mode: ["navigate-existing", "auto"],
    },
    icons: [
      {
        src: versionedAssetPath("./icons/aha-192.png", assetVersions),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedAssetPath("./icons/aha-512.png", assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedAssetPath("./icon.svg", assetVersions),
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: versionedAssetPath("./icons/aha-512.png", assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: games.map((game, index) => ({
      name: copy?.shortcuts[index]?.name ?? game.title,
      short_name: copy?.shortcuts[index]?.shortName ?? game.shortTitle,
      description: copy?.shortcuts[index]?.description ?? game.description,
      url: `.${game.to}/?launch=suite`,
      icons: [
        {
          src: versionedAssetPath(`./${game.png192Path}`, assetVersions),
          sizes: "192x192",
          type: "image/png",
        },
      ],
    })),
  };
}

/**
 * Generates a standalone per-game Web App Manifest relative to `manifests/<slug>.webmanifest`.
 */
export function buildGameManifest(
  game: GameMeta,
  assetVersions: Readonly<Record<string, string>> = {},
  copy?: GameManifestCopy,
): WebAppManifest {
  const routeRel = `..${game.to}`;
  return {
    id: routeRel,
    name: copy?.name ?? game.title,
    short_name: copy?.shortName ?? game.shortTitle,
    description: copy?.description ?? game.description,
    lang: copy?.lang ?? "en",
    dir: copy?.dir ?? "ltr",
    orientation: "any",
    start_url: `${routeRel}/`,
    scope: routeRel,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#f7f8fa",
    theme_color: game.themeColor,
    categories: ["games", "puzzle", "education"],
    launch_handler: {
      client_mode: ["navigate-existing", "auto"],
    },
    icons: [
      {
        src: versionedAssetPath(`../${game.png192Path}`, assetVersions),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedAssetPath(`../${game.png512Path}`, assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedAssetPath(`../${game.iconPath}`, assetVersions),
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: versionedAssetPath(`../${game.png512Path}`, assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
