import { createHash } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { normalizeBasePath } from "./basePath.ts";
import { walkFilesSync } from "./buildUtils.node.ts";

/**
 * Computes deterministic 8-char SHA-256 content hashes for every file under `public/`.
 */
export function computePublicAssetVersions(
  publicDir = fileURLToPath(new URL("../../public", import.meta.url)),
): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const { fullPath, relPosix } of walkFilesSync(publicDir)) {
    const content = fs.readFileSync(fullPath);
    versions[relPosix] = createHash("sha256").update(content).digest("hex").slice(0, 8);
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
  const normalizedBase = normalizeBasePath(base);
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
