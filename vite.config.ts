import path from "node:path";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";
import { normalizeBasePath } from "./src/config/basePath";
import { buildGameManifest, buildRootManifest, discoverGamesInNode } from "./src/config/games.node";
import type { GameMeta } from "./src/config/games.types";
import { computePublicAssetVersions, versionHtmlPublicUrls } from "./src/config/publicAssets.node";
import { manifestPathFor } from "./src/i18n/artifactPaths";
import type { Catalog, LocaleMeta } from "./src/i18n/catalog.types";
import { discoverLocalesInNode, loadLocaleCatalogsInNode } from "./src/i18n/locales.node";
import { getGameManifestCopy, getRootManifestCopy } from "./src/i18n/manifestCopy";
import { createTranslator } from "./src/i18n/translate";

const VIRTUAL_PUBLIC_ASSET_VERSIONS_ID = "virtual:public-asset-versions";
const RESOLVED_PUBLIC_ASSET_VERSIONS_ID = `\0${VIRTUAL_PUBLIC_ASSET_VERSIONS_ID}`;

/**
 * Exposes content hashes for all `public/` assets and rewrites HTML links with `?v=<hash>`.
 */
function publicAssetVersioningPlugin(base: string): Plugin {
  const publicDir = fileURLToPath(new URL("./public", import.meta.url));
  return {
    name: "aha-public-asset-versioning",
    resolveId(id) {
      if (id === VIRTUAL_PUBLIC_ASSET_VERSIONS_ID) {
        return RESOLVED_PUBLIC_ASSET_VERSIONS_ID;
      }
      return null;
    },
    load(id) {
      if (id === RESOLVED_PUBLIC_ASSET_VERSIONS_ID) {
        return `export const PUBLIC_ASSET_VERSIONS = ${JSON.stringify(computePublicAssetVersions(publicDir))};`;
      }
      return null;
    },
    transformIndexHtml: {
      order: "post",
      handler(html) {
        return versionHtmlPublicUrls(html, base, computePublicAssetVersions(publicDir));
      },
    },
    configureServer(server) {
      const publicPrefix = `${path.resolve(publicDir)}${path.sep}`;
      const onPublicChange = (filePath: string) => {
        if (!path.resolve(filePath).startsWith(publicPrefix)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_PUBLIC_ASSET_VERSIONS_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("all", (_event, filePath) => onPublicChange(filePath));
    },
  };
}

/**
 * Serves the root and per-game PWA manifests dynamically in dev and emits them into `dist/`
 * during client production builds for every supported locale, keeping
 * `src/games/<slug>/game.config.ts` + `src/i18n/catalogs/` as the source of truth.
 */
function gameManifestsPlugin(
  base: string,
  games: readonly GameMeta[],
  locales: readonly LocaleMeta[],
  catalogs: Readonly<Record<string, Catalog>>,
): Plugin {
  const normalizedBase = normalizeBasePath(base);
  type ManifestAsset = {
    relPath: string;
    build: (versions: Readonly<Record<string, string>>) => string;
  };
  const manifestAssets: ManifestAsset[] = [];
  for (const locale of locales) {
    const translate = createTranslator(catalogs, locale.code);
    const isDefault = locale.code === "en";
    const rootCopy = isDefault ? undefined : getRootManifestCopy(games, locale, translate);
    manifestAssets.push({
      relPath: manifestPathFor("root", undefined, locale.code),
      build: (v) => JSON.stringify(buildRootManifest(games, v, rootCopy, normalizedBase), null, 2),
    });
    for (const game of games) {
      const gameCopy = isDefault ? undefined : getGameManifestCopy(game, locale, translate);
      manifestAssets.push({
        relPath: manifestPathFor("game", game, locale.code),
        build: (v) => JSON.stringify(buildGameManifest(game, v, gameCopy, normalizedBase), null, 2),
      });
    }
  }
  const manifestGenerators = new Map(
    manifestAssets.map((asset) => [`${normalizedBase}${asset.relPath}`, asset.build]),
  );

  return {
    name: "aha-game-manifests",
    transformIndexHtml(html) {
      return html.replace(
        /<link\s+rel="manifest"\s+href="[^"]*"\s*\/?>/,
        `<link rel="manifest" href="${normalizedBase}manifest.webmanifest" />`,
      );
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split("?")[0];
        if (!pathname) {
          next();
          return;
        }
        const buildManifest = manifestGenerators.get(pathname);
        if (!buildManifest) {
          next();
          return;
        }
        res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(buildManifest(computePublicAssetVersions()));
      });
    },
    generateBundle(options) {
      // Only emit during the client build (skip SSR bundle).
      if (options.format === "cjs" || this.environment?.name === "ssr") return;
      const assetVersions = computePublicAssetVersions();
      for (const asset of manifestAssets) {
        this.emitFile({
          type: "asset",
          fileName: asset.relPath,
          source: `${asset.build(assetVersions)}\n`,
        });
      }
    },
  };
}

const base = process.env.BASE_PATH ?? "/";

export default defineConfig(async ({ isSsrBuild }) => {
  const [games, locales] = await Promise.all([discoverGamesInNode(), discoverLocalesInNode()]);
  const catalogs = await loadLocaleCatalogsInNode(locales);
  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      publicAssetVersioningPlugin(base),
      gameManifestsPlugin(base, games, locales, catalogs),
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    build: isSsrBuild
      ? undefined
      : {
          manifest: true,
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  {
                    name: "vendor-react",
                    test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                    priority: 30,
                  },
                  {
                    name: "vendor-router",
                    test: /node_modules[\\/]@tanstack[\\/]/,
                    priority: 20,
                  },
                ],
              },
            },
          },
        },
    test: {
      include: ["src/**/*.test.{ts,tsx}"],
    },
  };
});
