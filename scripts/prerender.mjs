import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { versionedAssetPath } from "../src/config/assetVersion.ts";
import { normalizeBasePath } from "../src/config/basePath.ts";
import { assertReplace, escapeHtml } from "../src/config/buildUtils.node.ts";
import { computePublicAssetVersions } from "../src/config/publicAssets.node.ts";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const ssrDir = path.join(rootDir, "dist-ssr");
const base = process.env.BASE_PATH ?? "/";
const normalizedBase = normalizeBasePath(base);
const siteOrigin = (process.env.SITE_ORIGIN ?? "").replace(/\/$/, "");
const assetVersions = computePublicAssetVersions();

function toPublicUrl(relPath) {
  const versioned = versionedAssetPath(relPath.replace(/^\//, ""), assetVersions);
  return `${siteOrigin}${normalizedBase}${versioned}`;
}

const templatePath = path.join(distDir, "index.html");
const template = await fs.readFile(templatePath, "utf8");
const manifestPath = path.join(distDir, ".vite", "manifest.json");
const viteManifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));

function collectGamePreloads(manifest, slug, baseUrl, templateHtml) {
  const entryPrefix = `src/games/${slug}/`;
  const entryKey = Object.keys(manifest).find((key) => {
    const chunk = manifest[key];
    return (
      chunk?.isDynamicEntry && (key.startsWith(entryPrefix) || chunk.src?.startsWith(entryPrefix))
    );
  });

  if (!entryKey) {
    throw new Error(`Missing dynamic Vite manifest entry for game "${slug}" (${entryPrefix}*)`);
  }

  const visited = new Set();
  const jsFiles = new Set();
  const cssFiles = new Set();

  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) return;
    if (chunk.file) {
      jsFiles.add(chunk.file);
    }
    for (const cssFile of chunk.css ?? []) {
      cssFiles.add(cssFile);
    }
    for (const importedKey of chunk.imports ?? []) {
      visit(importedKey);
    }
  }

  visit(entryKey);

  const tags = [];
  for (const file of jsFiles) {
    const href = `${baseUrl}${file}`;
    if (!templateHtml.includes(href)) {
      tags.push(`    <link rel="modulepreload" crossorigin href="${href}">`);
    }
  }
  for (const file of cssFiles) {
    const href = `${baseUrl}${file}`;
    if (!templateHtml.includes(href)) {
      tags.push(`    <link rel="stylesheet" crossorigin href="${href}">`);
    }
  }
  return tags.join("\n");
}

function buildGameBootShell(game, iconUrl) {
  return `<div class="aha-boot-shell" aria-busy="true"><img src="${escapeHtml(iconUrl)}" width="56" height="56" alt="" /><h1>${escapeHtml(game.title)}</h1><p>Loading…</p></div>`;
}

// Write a clean SPA fallback for static hosts (e.g. GitHub Pages) on non-root routes.
const spaFallback = assertReplace(template, "<!--app-html-->", "", "spaFallback");
await fs.writeFile(path.join(distDir, "404.html"), spaFallback, "utf8");

// Load SSR entry (exports `render` and the single-source `GAMES` registry).
const ssrEntry = pathToFileURL(path.join(ssrDir, "entry-server.js")).href;
const { render, GAMES } = await import(ssrEntry);

// Emit per-game static HTML shells with each game's dedicated PWA manifest & icons
// so direct visits (and Safari/iOS Add-to-Home-Screen) install individual games cleanly.
for (const game of GAMES) {
  const routeSegment = game.to.replace(/^\//, "");
  const gameTitle = escapeHtml(`${game.title} — Aha!`);
  const gameDescription = escapeHtml(game.description);
  const gameShortTitle = escapeHtml(game.shortTitle);
  const gameThemeColor = escapeHtml(game.themeColor);
  const gameIconUrl = escapeHtml(
    `${normalizedBase}${versionedAssetPath(game.iconPath, assetVersions)}`,
  );
  const gamePng512Url = escapeHtml(toPublicUrl(game.png512Path));
  const gameManifestUrl = escapeHtml(`${normalizedBase}${game.manifestPath}`);
  const gameAppleIconUrl = escapeHtml(
    `${normalizedBase}${versionedAssetPath(game.appleIconPath, assetVersions)}`,
  );
  const preloadTags = collectGamePreloads(viteManifest, game.slug, normalizedBase, spaFallback);
  const gameBootShell = buildGameBootShell(
    game,
    `${normalizedBase}${versionedAssetPath(game.iconPath, assetVersions)}`,
  );

  const replacements = [
    [/<title>[^<]*<\/title>/, `<title>${gameTitle}</title>`, `${game.slug}:title`],
    [
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${gameDescription}" />`,
      `${game.slug}:description`,
    ],
    [
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${gameTitle}" />`,
      `${game.slug}:og:title`,
    ],
    [
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${gameDescription}" />`,
      `${game.slug}:og:description`,
    ],
    [
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:image" content="${gamePng512Url}" />`,
      `${game.slug}:og:image`,
    ],
    [
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:title" content="${gameTitle}" />`,
      `${game.slug}:twitter:title`,
    ],
    [
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:description" content="${gameDescription}" />`,
      `${game.slug}:twitter:description`,
    ],
    [
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:image" content="${gamePng512Url}" />`,
      `${game.slug}:twitter:image`,
    ],
    [
      /<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/?>/,
      `<meta name="apple-mobile-web-app-title" content="${gameShortTitle}" />`,
      `${game.slug}:apple-title`,
    ],
    [
      /<meta name="theme-color" content="[^"]*" media="\(prefers-color-scheme: light\)"\s*\/?>/,
      `<meta name="theme-color" content="${gameThemeColor}" media="(prefers-color-scheme: light)" />`,
      `${game.slug}:theme-color`,
    ],
    [
      /<link rel="manifest" href="[^"]*"\s*\/?>/,
      `<link rel="manifest" href="${gameManifestUrl}" />`,
      `${game.slug}:manifest`,
    ],
    [
      /<link rel="icon" type="image\/svg\+xml" href="[^"]*"\s*\/?>/,
      `<link rel="icon" type="image/svg+xml" href="${gameIconUrl}" />`,
      `${game.slug}:icon`,
    ],
    [
      /<link rel="apple-touch-icon"(?:\s+sizes="[^"]*")?\s+href="[^"]*"\s*\/?>/,
      `<link rel="apple-touch-icon" sizes="192x192" href="${gameAppleIconUrl}" />`,
      `${game.slug}:apple-icon`,
    ],
    [
      '<div id="root"></div>',
      `<div id="root" data-boot-shell="game">${gameBootShell}</div>`,
      `${game.slug}:boot-shell`,
    ],
  ];
  let gameHtml = spaFallback;
  for (const [pattern, replacement, label] of replacements) {
    gameHtml = assertReplace(gameHtml, pattern, replacement, label);
  }
  if (preloadTags) {
    gameHtml = assertReplace(
      gameHtml,
      "  </head>",
      `${preloadTags}\n  </head>`,
      `${game.slug}:preloads`,
    );
  }
  const routeDir = path.join(distDir, routeSegment);
  await fs.mkdir(routeDir, { recursive: true });
  await fs.writeFile(path.join(routeDir, "index.html"), gameHtml, "utf8");
}

// Server-render the home page into dist/index.html.
const appHtml = await render(normalizedBase, base);
const homeIconUrl = escapeHtml(toPublicUrl("icons/aha-512.png"));
let prerendered = assertReplace(
  template,
  /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
  `<meta property="og:image" content="${homeIconUrl}" />`,
  "home:og:image",
);
prerendered = assertReplace(
  prerendered,
  /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
  `<meta name="twitter:image" content="${homeIconUrl}" />`,
  "home:twitter:image",
);
prerendered = assertReplace(
  prerendered,
  '<div id="root"><!--app-html--></div>',
  `<div id="root" data-prerendered="home">${appHtml}</div>`,
  "home:root",
);
await fs.writeFile(templatePath, prerendered, "utf8");

await fs.rm(ssrDir, { recursive: true, force: true });
console.log(
  `Prerendered ${normalizedBase} -> dist/index.html (+ ${GAMES.length} game PWA shells and dist/404.html)`,
);
