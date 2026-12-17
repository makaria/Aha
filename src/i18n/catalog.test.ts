import { describe, expect, it } from "vite-plus/test";
import { GAMES } from "../config/games";
import { loadCatalog } from "./catalogLoader";
import { SUPPORTED_LOCALES } from "./catalogRegistry";
import { en } from "./catalogs/en";

function placeholderNames(template: string): string[] {
  return [...template.matchAll(/\{\{([^{}]+)\}\}/g)].map((match) => match[1]).sort();
}

function pluralBases(catalog: Record<string, string>): string[] {
  return Object.keys(catalog)
    .filter((key) => key.endsWith(".other"))
    .map((key) => key.slice(0, -".other".length));
}

function camelCaseSlug(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

describe("message catalog", () => {
  it("has only non-empty string values for every key", () => {
    const entries = Object.entries(en);
    expect(entries.length).toBeGreaterThan(0);
    for (const [key, value] of entries) {
      expect(key.length).toBeGreaterThan(0);
      expect(typeof value).toBe("string");
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("contains game metadata matching each game.config.ts", () => {
    const catalog = en as Record<string, string>;
    for (const game of GAMES) {
      const prefix = `game.${camelCaseSlug(game.slug)}.meta`;
      expect(catalog[`${prefix}.title`]).toBe(game.title);
      expect(catalog[`${prefix}.shortTitle`]).toBe(game.shortTitle);
      expect(catalog[`${prefix}.description`]).toBe(game.description);
      expect(catalog[`${prefix}.tag`]).toBe(game.tag);
    }
  });

  it.each(SUPPORTED_LOCALES.map((locale) => [locale.code, locale] as const))(
    "locale %s covers plural categories and keeps placeholders consistent",
    async (code) => {
      const catalog: Record<string, string> =
        code === "en" ? (en as Record<string, string>) : await loadCatalog(code);

      if (code !== "en") {
        for (const key of Object.keys(en)) {
          expect(typeof catalog[key], `${code} missing key ${key}`).toBe("string");
          expect(catalog[key]?.trim().length).toBeGreaterThan(0);
        }
      }

      const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
      for (const base of pluralBases(catalog)) {
        const forms = Object.keys(catalog).filter(
          (key) => key === `${base}.other` || key.startsWith(`${base}.`),
        );
        for (const category of categories) {
          expect(typeof catalog[`${base}.${category}`], `${code} missing ${base}.${category}`).toBe(
            "string",
          );
        }
        const expected = placeholderNames(catalog[`${base}.other`]);
        for (const form of forms) {
          expect(placeholderNames(catalog[form]), `${code} ${form} placeholders`).toEqual(expected);
        }
      }
    },
  );

  it("keeps placeholder names aligned across all locale catalogs", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      if (locale.code === "en") continue;
      const catalog: Record<string, string> = await loadCatalog(locale.code);
      for (const [key, value] of Object.entries(en)) {
        expect(placeholderNames(catalog[key]), `${locale.code} ${key}`).toEqual(
          placeholderNames(value),
        );
      }
    }
  });
});
