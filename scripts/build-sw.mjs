import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { discoverGamesInNode } from "../src/config/games.node.ts";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const templatePath = path.join(rootDir, "scripts", "sw.template.js");

function shouldExclude(relPosix) {
  if (relPosix === "sw.js" || relPosix === "pwa-version.json" || relPosix === "404.html") {
    return true;
  }
  if (relPosix.startsWith("offline/") || relPosix.startsWith(".vite/")) return true;
  if (relPosix.endsWith(".map")) return true;
  if (path.posix.basename(relPosix) === ".DS_Store") return true;
  return false;
}

async function walkFiles(dir, baseDir = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath, baseDir)));
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      if (!shouldExclude(relPosix)) {
        files.push({ fullPath, relPosix });
      }
    }
  }
  return files;
}

const [template, games, distFiles] = await Promise.all([
  fs.readFile(templatePath, "utf8"),
  discoverGamesInNode(),
  walkFiles(distDir),
]);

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
const manifestJson = JSON.stringify(precacheManifest, null, 2);
const routesJson = JSON.stringify(gameRoutes);

const swRevision = createHash("sha256")
  .update(template)
  .update(manifestJson)
  .update(routesJson)
  .digest("hex")
  .slice(0, 16);

const swSource = template
  .replace('"__SW_REVISION__"', JSON.stringify(swRevision))
  .replace("/* __PRECACHE_MANIFEST__ */ []", manifestJson)
  .replace("/* __GAME_ROUTES__ */ []", routesJson);

await Promise.all([
  fs.writeFile(path.join(distDir, "sw.js"), swSource, "utf8"),
  fs.writeFile(
    path.join(distDir, "pwa-version.json"),
    `${JSON.stringify({ revision: swRevision, assetCount: precacheManifest.length, totalBytes }, null, 2)}\n`,
    "utf8",
  ),
]);

console.log(
  `Generated dist/sw.js (rev ${swRevision}, ${precacheManifest.length} precached assets, ${(totalBytes / 1024).toFixed(1)} KB)`,
);
