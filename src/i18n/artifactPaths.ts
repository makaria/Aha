import type { GameMeta } from "../config/games.types.ts";
import { DEFAULT_LOCALE } from "./localeMeta.ts";

export { DEFAULT_LOCALE };

export type ManifestKind = "root" | "game";

/** Relative path of a game's standalone offline HTML for `locale` (default locale keeps existing path). */
export function offlineHtmlPathFor(game: GameMeta, locale: string = DEFAULT_LOCALE): string {
  if (locale === DEFAULT_LOCALE) {
    return game.offlineHtmlPath ?? `offline/${game.slug}.html`;
  }
  return `offline/${game.slug}.${locale}.html`;
}

/** Download filename used for a game's standalone offline HTML. */
export function offlineFilenameFor(game: GameMeta, locale: string = DEFAULT_LOCALE): string {
  if (locale === DEFAULT_LOCALE) {
    return game.offlineFilename ?? `${game.slug}.html`;
  }
  return `${game.slug}.${locale}.html`;
}

/** Relative path of the root or per-game PWA manifest for `locale`. */
export function manifestPathFor(kind: "root", game: undefined, locale?: string): string;
export function manifestPathFor(kind: "game", game: GameMeta, locale?: string): string;
export function manifestPathFor(
  kind: ManifestKind,
  game: GameMeta | undefined,
  locale: string = DEFAULT_LOCALE,
): string {
  if (kind === "root") {
    return locale === DEFAULT_LOCALE ? "manifest.webmanifest" : `manifest.${locale}.webmanifest`;
  }
  if (!game) {
    throw new Error('manifestPathFor("game") requires a game');
  }
  if (locale === DEFAULT_LOCALE) return game.manifestPath;
  const suffix = ".webmanifest";
  const base = game.manifestPath.endsWith(suffix)
    ? game.manifestPath.slice(0, -suffix.length)
    : game.manifestPath;
  return `${base}.${locale}${suffix}`;
}
