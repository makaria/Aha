import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function walkPublicFiles(dir: string, baseDir: string, out: Record<string, string>): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkPublicFiles(fullPath, baseDir, out);
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      const content = fs.readFileSync(fullPath);
      out[relPosix] = createHash("sha256").update(content).digest("hex").slice(0, 8);
    }
  }
}

/**
 * Computes deterministic 8-char SHA-256 content hashes for every file under `public/`.
 */
export function computePublicAssetVersions(
  publicDir = fileURLToPath(new URL("../../public", import.meta.url)),
): Record<string, string> {
  const versions: Record<string, string> = {};
  if (fs.existsSync(publicDir)) {
    walkPublicFiles(publicDir, publicDir, versions);
  }
  return versions;
}

/**
 * Rewrites HTML `href` and `content` attributes pointing at known `public/` files to include `?v=<hash>`.
 */
export function versionHtmlPublicUrls(
  html: string,
  base: string,
  versions: Readonly<Record<string, string>>,
): string {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return html.replace(
    /\b(href|content)="([^"?#]+)(?:\?([^"#]*))?"/g,
    (full, attr: string, rawPath: string, rawQuery?: string) => {
      let relKey: string | null = null;
      if (rawPath.startsWith(normalizedBase)) {
        relKey = rawPath.slice(normalizedBase.length);
      } else if (rawPath.startsWith("/")) {
        relKey = rawPath.slice(1);
      }
      if (!relKey) return full;

      const hash = versions[relKey];
      if (!hash) return full;

      const params = new URLSearchParams(rawQuery ?? "");
      params.set("v", hash);
      return `${attr}="${rawPath}?${params.toString()}"`;
    },
  );
}
