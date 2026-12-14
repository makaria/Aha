import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { versionedAssetPath } from "../src/config/assetVersion.ts";
import { computePublicAssetVersions } from "../src/config/publicAssets.node.ts";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const ssrDir = path.join(rootDir, "dist-ssr");
const base = process.env.BASE_PATH ?? "/";
const normalizedBase = base.endsWith("/") ? base : `${base}/`;
const siteOrigin = (process.env.SITE_ORIGIN ?? "").replace(/\/$/, "");
const assetVersions = computePublicAssetVersions();

function toPublicUrl(relPath) {
  const versioned = versionedAssetPath(relPath.replace(/^\//, ""), assetVersions);
  return `${siteOrigin}${normalizedBase}${versioned}`;
}

const templatePath = path.join(distDir, "index.html");
const template = await fs.readFile(templatePath, "utf8");

// Write a clean SPA fallback for static hosts (e.g. GitHub Pages) on non-root routes.
const spaFallback = template.replace("<!--app-html-->", "");
await fs.writeFile(path.join(distDir, "404.html"), spaFallback, "utf8");

// Load SSR entry (exports `render` and the single-source `GAMES` registry).
const ssrEntry = pathToFileURL(path.join(ssrDir, "entry-server.js")).href;
const { render, GAMES } = await import(ssrEntry);

// Emit per-game static HTML shells with each game's dedicated PWA manifest & icons
// so direct visits (and Safari/iOS Add-to-Home-Screen) install individual games cleanly.
for (const game of GAMES) {
  const routeSegment = game.to.replace(/^\//, "");
  const gameTitle = `${game.title} — Aha!`;
  const gameHtml = spaFallback
    .replace(/<title>[^<]*<\/title>/, `<title>${gameTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${game.description}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${gameTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${game.description}" />`,
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:image" content="${toPublicUrl(game.png512Path)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:title" content="${gameTitle}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:description" content="${game.description}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
      `<meta name="twitter:image" content="${toPublicUrl(game.png512Path)}" />`,
    )
    .replace(
      /<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/?>/,
      `<meta name="apple-mobile-web-app-title" content="${game.shortTitle}" />`,
    )
    .replace(
      /<meta name="theme-color" content="[^"]*" media="\(prefers-color-scheme: light\)"\s*\/?>/,
      `<meta name="theme-color" content="${game.themeColor}" media="(prefers-color-scheme: light)" />`,
    )
    .replace(
      /<link rel="manifest" href="[^"]*"\s*\/?>/,
      `<link rel="manifest" href="${normalizedBase}${game.manifestPath}" />`,
    )
    .replace(
      /<link rel="icon" type="image\/svg\+xml" href="[^"]*"\s*\/?>/,
      `<link rel="icon" type="image/svg+xml" href="${normalizedBase}${versionedAssetPath(game.iconPath, assetVersions)}" />`,
    )
    .replace(
      /<link rel="apple-touch-icon"(?:\s+sizes="[^"]*")?\s+href="[^"]*"\s*\/?>/,
      `<link rel="apple-touch-icon" sizes="192x192" href="${normalizedBase}${versionedAssetPath(game.appleIconPath, assetVersions)}" />`,
    );
  const routeDir = path.join(distDir, routeSegment);
  await fs.mkdir(routeDir, { recursive: true });
  await fs.writeFile(path.join(routeDir, "index.html"), gameHtml, "utf8");
}

// Server-render the home page into dist/index.html.
const appHtml = await render(normalizedBase, base);
const homeIconUrl = toPublicUrl("icons/aha-512.png");
const prerendered = template
  .replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:image" content="${homeIconUrl}" />`,
  )
  .replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image" content="${homeIconUrl}" />`,
  )
  .replace(
    '<div id="root"><!--app-html--></div>',
    `<div id="root" data-prerendered="home">${appHtml}</div>`,
  );
await fs.writeFile(templatePath, prerendered, "utf8");

await fs.rm(ssrDir, { recursive: true, force: true });
console.log(
  `Prerendered ${normalizedBase} -> dist/index.html (+ ${GAMES.length} game PWA shells and dist/404.html)`,
);
