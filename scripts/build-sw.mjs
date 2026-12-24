import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { assertReplace, walkFilesAsync } from "../src/config/buildUtils.node.ts";
import { discoverGamesInNode } from "../src/config/games.node.ts";
import { discoverLocalesInNode } from "../src/i18n/locales.node.ts";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const templatePath = path.join(rootDir, "scripts", "sw.template.js");
const viteManifestPath = path.join(distDir, ".vite", "manifest.json");

function shouldExclude(relPosix) {
  if (relPosix === "sw.js" || relPosix === "pwa-version.json" || relPosix === "404.html") {
    return true;
  }
  if (relPosix.startsWith("offline/") || relPosix.startsWith(".vite/")) return true;
  if (relPosix.endsWith(".map")) return true;
  return false;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const [template, games, locales, allDistFiles] = await Promise.all([
  fs.readFile(templatePath, "utf8"),
  discoverGamesInNode(),
  discoverLocalesInNode(),
  walkFilesAsync(distDir, shouldExclude),
]);

let viteManifest = null;
try {
  viteManifest = JSON.parse(await fs.readFile(viteManifestPath, "utf8"));
} catch {
  viteManifest = null;
}

// Map each non-default locale catalog source to its emitted chunk; default `en` lives in the
// main shell bundle and is always available as the fallback.
const localeChunks = {};
const localeChunkFiles = new Set();
for (const locale of locales) {
  if (locale.code === "en") continue;
  if (!viteManifest) {
    throw new Error(
      `Missing dist/.vite/manifest.json required to map locale catalog chunk "${locale.code}"`,
    );
  }
  const entry = Object.entries(viteManifest).find(([key]) =>
    new RegExp(`(?:^|/)src/i18n/catalogs/${escapeRegExp(locale.code)}\\.ts$`).test(key),
  );
  if (!entry) {
    throw new Error(`Missing emitted catalog chunk for locale "${locale.code}" in Vite manifest`);
  }
  const file = entry[1].file;
  localeChunks[locale.code] = `./${file}`;
  localeChunkFiles.add(file);
}

// Locale chunks are precached on demand (install-time language + CACHE_LOCALE messages), not
// unconditionally for every locale.
const distFiles = allDistFiles.filter(({ relPosix }) => !localeChunkFiles.has(relPosix));

let totalBytes = 0;
const precacheManifest = await Promise.all(
  distFiles.map(async ({ fullPath, relPosix }) => {
    const content = await fs.readFile(fullPath);
    totalBytes += content.byteLength;
    const revision = createHash("sha256").update(content).digest("hex").slice(0, 12);
    return {
      url: `./${relPosix}`,
      revision,
      immutable: relPosix.startsWith("assets/"),
    };
  }),
);

const gameRoutes = games.map((game) => game.to.replace(/^\//, ""));
const localeCodes = locales.map((locale) => locale.code);
const manifestJson = JSON.stringify(precacheManifest, null, 2);
const routesJson = JSON.stringify(gameRoutes);
const localesJson = JSON.stringify(localeCodes);
const chunksJson = JSON.stringify(localeChunks);

const swRevision = createHash("sha256")
  .update(template)
  .update(manifestJson)
  .update(routesJson)
  .update(localesJson)
  .update(chunksJson)
  .digest("hex")
  .slice(0, 16);

let swSource = assertReplace(
  template,
  '"__SW_REVISION__"',
  JSON.stringify(swRevision),
  "SW_REVISION",
);
swSource = assertReplace(
  swSource,
  "/* __PRECACHE_MANIFEST__ */ []",
  manifestJson,
  "PRECACHE_MANIFEST",
);
swSource = assertReplace(swSource, "/* __GAME_ROUTES__ */ []", routesJson, "GAME_ROUTES");
swSource = assertReplace(
  swSource,
  "/* __SUPPORTED_LOCALES__ */ []",
  localesJson,
  "SUPPORTED_LOCALES",
);
swSource = assertReplace(swSource, "/* __LOCALE_CHUNKS__ */ {}", chunksJson, "LOCALE_CHUNKS");

await Promise.all([
  fs.writeFile(path.join(distDir, "sw.js"), swSource, "utf8"),
  fs.writeFile(
    path.join(distDir, "pwa-version.json"),
    `${JSON.stringify({ revision: swRevision, assetCount: precacheManifest.length, totalBytes }, null, 2)}\n`,
    "utf8",
  ),
]);

// The Vite manifest is consumed here and never shipped.
await fs.rm(path.join(distDir, ".vite"), { recursive: true, force: true });

console.log(
  `Generated dist/sw.js (rev ${swRevision}, ${precacheManifest.length} precached assets, ${(totalBytes / 1024).toFixed(1)} KB)`,
);
