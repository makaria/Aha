import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Replaces `pattern` in `source` and throws immediately if the pattern did not match,
 * preventing silent build-template drift.
 */
export function assertReplace(
  source: string,
  pattern: string | RegExp,
  replacement: string,
  label: string,
): string {
  if (typeof pattern === "string") {
    const idx = source.indexOf(pattern);
    if (idx === -1) {
      throw new Error(`Template replacement failed (${label}): pattern not found`);
    }
    return `${source.slice(0, idx)}${replacement}${source.slice(idx + pattern.length)}`;
  }
  const flags = pattern.flags.replace("g", "");
  const singlePattern = new RegExp(pattern.source, flags);
  if (!singlePattern.test(source)) {
    throw new Error(`Template replacement failed (${label}): regex did not match`);
  }
  return source.replace(pattern, replacement);
}

export interface WalkedFile {
  fullPath: string;
  relPosix: string;
}

/**
 * Recursively walks `dir` synchronously in sorted POSIX-relative order, skipping `.DS_Store`
 * and any file matching `exclude(relPosix)`.
 */
export function walkFilesSync(
  dir: string,
  exclude?: (relPosix: string) => boolean,
  baseDir: string = dir,
): WalkedFile[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files: WalkedFile[] = [];
  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFilesSync(fullPath, exclude, baseDir));
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      if (!exclude?.(relPosix)) {
        files.push({ fullPath, relPosix });
      }
    }
  }
  return files;
}

/**
 * Recursively walks `dir` asynchronously in sorted POSIX-relative order, skipping `.DS_Store`
 * and any file matching `exclude(relPosix)`.
 */
export async function walkFilesAsync(
  dir: string,
  exclude?: (relPosix: string) => boolean,
  baseDir: string = dir,
): Promise<WalkedFile[]> {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files: WalkedFile[] = [];
  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFilesAsync(fullPath, exclude, baseDir)));
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      if (!exclude?.(relPosix)) {
        files.push({ fullPath, relPosix });
      }
    }
  }
  return files;
}
