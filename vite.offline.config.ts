import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";
import { viteSingleFile } from "vite-plugin-singlefile";
import { offlineHtmlPathFor } from "./src/i18n/artifactPaths.ts";
import { getGameCopy } from "./src/i18n/gameCopyCore.ts";
import { discoverLocalesInNode, loadLocaleCatalogInNode } from "./src/i18n/locales.node.ts";
import { createTranslator } from "./src/i18n/translate.ts";
import { discoverGamesInNode } from "./src/config/games.node";
import type { GameMeta } from "./src/config/games.types";
import type { LocaleMeta } from "./src/i18n/catalog.types.ts";

const games = await discoverGamesInNode();
const slug = process.env.OFFLINE_GAME ?? "chat-noir";
const gameMeta = games.find((g) => g.slug === slug && g.offlineEntry);
if (!gameMeta || !gameMeta.offlineEntry) {
  throw new Error(`Unknown or non-offline game slug: "${slug}"`);
}

const localeCode = process.env.OFFLINE_LOCALE ?? "en";
const locales = await discoverLocalesInNode();
const localeMeta = locales.find((locale) => locale.code === localeCode);
if (!localeMeta) {
  throw new Error(`Unknown offline locale: "${localeCode}"`);
}
const catalog = await loadLocaleCatalogInNode(localeMeta.code);
const translate = createTranslator({ [localeMeta.code]: catalog }, localeMeta.code);
const gameCopy = getGameCopy(gameMeta, translate);
const offlineTitle = translate.t("offline.html.title", { game: gameCopy.title });
const offlineDescription = translate.t("offline.html.description", {
  game: gameCopy.title,
  description: gameCopy.description,
});

const virtualHtmlPath = fileURLToPath(
  new URL(`./${offlineHtmlPathFor(gameMeta, localeMeta.code)}`, import.meta.url),
);

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildOfflineHtml(game: GameMeta, locale: LocaleMeta): string {
  const dirAttr = locale.dir === "rtl" ? ' dir="rtl"' : "";
  return `<!doctype html>
<html lang="${escapeHtml(locale.code)}"${dirAttr}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="${escapeHtml(offlineDescription)}" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="${game.themeColor}" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#17171a" media="(prefers-color-scheme: dark)" />
    <title>${escapeHtml(offlineTitle)}</title>
  </head>
  <body class="min-h-screen bg-canvas text-ink antialiased">
    <div id="root"></div>
    <script type="module" src="${game.offlineEntry}"></script>
  </body>
</html>
`;
}

const VIRTUAL_PUBLIC_ASSET_VERSIONS_ID = "virtual:public-asset-versions";
const RESOLVED_PUBLIC_ASSET_VERSIONS_ID = `\0${VIRTUAL_PUBLIC_ASSET_VERSIONS_ID}`;
const VIRTUAL_OFFLINE_LOCALE_ID = "virtual:offline-locale";
const RESOLVED_OFFLINE_LOCALE_ID = `\0${VIRTUAL_OFFLINE_LOCALE_ID}`;
const catalogFilePath = fileURLToPath(
  new URL(`./src/i18n/catalogs/${localeMeta.code}.ts`, import.meta.url),
);

/**
 * Generates the offline HTML entry directly from `src/config/games.ts` and pins the build
 * locale's catalog via `virtual:offline-locale` so only that catalog enters the bundle graph.
 */
function virtualOfflineHtmlPlugin(game: GameMeta, locale: LocaleMeta): Plugin {
  const html = buildOfflineHtml(game, locale);
  return {
    name: "aha-virtual-offline-html",
    enforce: "pre",
    resolveId(id) {
      if (id === virtualHtmlPath) return id;
      if (id === VIRTUAL_PUBLIC_ASSET_VERSIONS_ID) return RESOLVED_PUBLIC_ASSET_VERSIONS_ID;
      if (id === VIRTUAL_OFFLINE_LOCALE_ID) return RESOLVED_OFFLINE_LOCALE_ID;
      return null;
    },
    load(id) {
      if (id === virtualHtmlPath) return html;
      if (id === RESOLVED_PUBLIC_ASSET_VERSIONS_ID) {
        return "export const PUBLIC_ASSET_VERSIONS = {};";
      }
      if (id === RESOLVED_OFFLINE_LOCALE_ID) {
        return `import catalog from ${JSON.stringify(catalogFilePath)};
export const OFFLINE_LOCALE = ${JSON.stringify(locale.code)};
export const OFFLINE_LOCALE_CATALOG = catalog;
`;
      }
      return null;
    },
  };
}

export default defineConfig({
  publicDir: false,
  plugins: [
    virtualOfflineHtmlPlugin(gameMeta, localeMeta),
    react(),
    tailwindcss(),
    viteSingleFile(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: false,
    rollupOptions: {
      input: virtualHtmlPath,
    },
  },
});
