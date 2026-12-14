import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";
import { viteSingleFile } from "vite-plugin-singlefile";
import { discoverGamesInNode } from "./src/config/games.node";
import type { GameMeta } from "./src/config/games.types";

const games = await discoverGamesInNode();
const slug = process.env.OFFLINE_GAME ?? "chat-noir";
const gameMeta = games.find((g) => g.slug === slug && g.offlineEntry);
if (!gameMeta || !gameMeta.offlineEntry) {
  throw new Error(`Unknown or non-offline game slug: "${slug}"`);
}

const virtualHtmlPath = fileURLToPath(new URL(`./offline/${gameMeta.slug}.html`, import.meta.url));

function buildOfflineHtml(game: GameMeta): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="${game.title} — ${game.description}" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="${game.themeColor}" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#17171a" media="(prefers-color-scheme: dark)" />
    <title>${game.title} (Offline)</title>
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

/**
 * Generates the offline HTML entry directly from `src/config/games.ts` so no hand-maintained
 * `offline/<slug>.html` files are needed.
 */
function virtualOfflineHtmlPlugin(game: GameMeta): Plugin {
  const html = buildOfflineHtml(game);
  return {
    name: "aha-virtual-offline-html",
    enforce: "pre",
    resolveId(id) {
      if (id === virtualHtmlPath) return id;
      if (id === VIRTUAL_PUBLIC_ASSET_VERSIONS_ID) return RESOLVED_PUBLIC_ASSET_VERSIONS_ID;
      return null;
    },
    load(id) {
      if (id === virtualHtmlPath) return html;
      if (id === RESOLVED_PUBLIC_ASSET_VERSIONS_ID) {
        return "export const PUBLIC_ASSET_VERSIONS = {};";
      }
      return null;
    },
  };
}

export default defineConfig({
  publicDir: false,
  plugins: [virtualOfflineHtmlPlugin(gameMeta), react(), tailwindcss(), viteSingleFile()],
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
