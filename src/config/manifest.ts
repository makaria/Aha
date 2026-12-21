import { versionedAssetPath } from "./assetVersion.ts";
import type { GameMeta } from "./games.types.ts";
import type { GameManifestCopy, RootManifestCopy, WebAppManifest } from "./manifest.types.ts";

export const AHA_THEME_COLOR = "#defbed";

function normalizeManifestBase(base: string): string {
  const withLeading = base.startsWith("/") ? base : `/${base}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

function versionedManifestAsset(
  normalizedBase: string,
  relPath: string,
  assetVersions: Readonly<Record<string, string>>,
): string {
  const cleanRel = relPath.replace(/^\/+/, "");
  return `${normalizedBase}${versionedAssetPath(cleanRel, assetVersions)}`;
}

/**
 * Generates the root Web App Manifest for the full Aha! suite using explicit root-relative paths.
 */
export function buildRootManifest(
  games: readonly GameMeta[],
  assetVersions: Readonly<Record<string, string>> = {},
  copy?: RootManifestCopy,
  base = "/",
): WebAppManifest {
  const normalizedBase = normalizeManifestBase(base);
  const gameList = games.map((g) => g.title).join(", ");
  return {
    id: normalizedBase,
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
    start_url: normalizedBase,
    scope: normalizedBase,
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
        src: versionedManifestAsset(normalizedBase, "icons/aha-192.png", assetVersions),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, "icons/aha-512.png", assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, "icon.svg", assetVersions),
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, "icons/aha-512.png", assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: games.map((game, index) => ({
      name: copy?.shortcuts[index]?.name ?? game.title,
      short_name: copy?.shortcuts[index]?.shortName ?? game.shortTitle,
      description: copy?.shortcuts[index]?.description ?? game.description,
      url: `${normalizedBase}${game.to.replace(/^\//, "")}/?launch=suite`,
      icons: [
        {
          src: versionedManifestAsset(normalizedBase, game.png192Path, assetVersions),
          sizes: "192x192",
          type: "image/png",
        },
      ],
    })),
  };
}

/**
 * Generates a standalone per-game Web App Manifest using explicit root-relative paths.
 */
export function buildGameManifest(
  game: GameMeta,
  assetVersions: Readonly<Record<string, string>> = {},
  copy?: GameManifestCopy,
  base = "/",
): WebAppManifest {
  const normalizedBase = normalizeManifestBase(base);
  const routePath = `${normalizedBase}${game.to.replace(/^\//, "")}`;
  return {
    id: routePath,
    name: copy?.name ?? game.title,
    short_name: copy?.shortName ?? game.shortTitle,
    description: copy?.description ?? game.description,
    lang: copy?.lang ?? "en",
    dir: copy?.dir ?? "ltr",
    orientation: "any",
    start_url: `${routePath}/`,
    scope: routePath,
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
        src: versionedManifestAsset(normalizedBase, game.png192Path, assetVersions),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, game.png512Path, assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, game.iconPath, assetVersions),
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: versionedManifestAsset(normalizedBase, game.png512Path, assetVersions),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
