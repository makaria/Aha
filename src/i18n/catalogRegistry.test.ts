import { describe, expect, it } from "vite-plus/test";
import type { LocaleMeta } from "./catalog.types";
import {
  getLocaleMeta,
  isSupportedLocale,
  resolveBrowserLocale,
  resolveLocaleFromLanguages,
  SUPPORTED_LOCALES,
} from "./catalogRegistry";

const fakeLocales: readonly LocaleMeta[] = [
  { code: "en", name: "English", dir: "ltr", order: 0 },
  { code: "zh-CN", name: "简体中文", dir: "ltr", order: 1 },
  { code: "zh-TW", name: "繁體中文", dir: "ltr", order: 2 },
  { code: "ar", name: "العربية", dir: "rtl", order: 3 },
];

describe("locale resolution", () => {
  it("matches exact tags case-insensitively and returns the canonical code", () => {
    expect(resolveLocaleFromLanguages(fakeLocales, ["zh-cn"])).toBe("zh-CN");
    expect(resolveLocaleFromLanguages(fakeLocales, ["AR"])).toBe("ar");
  });

  it("falls back to a base language only when exactly one locale uses it", () => {
    expect(resolveLocaleFromLanguages(fakeLocales, ["en-GB"])).toBe("en");
    expect(resolveLocaleFromLanguages(fakeLocales, ["ar-EG"])).toBe("ar");
  });

  it("skips an ambiguous base language and continues down the preference list", () => {
    expect(resolveLocaleFromLanguages(fakeLocales, ["zh", "en-US"])).toBe("en");
    expect(resolveLocaleFromLanguages(fakeLocales, ["zh"])).toBeNull();
  });

  it("respects preference order and falls back to null when nothing matches", () => {
    expect(resolveLocaleFromLanguages(fakeLocales, ["fr-FR", "zh-TW"])).toBe("zh-TW");
    expect(resolveLocaleFromLanguages(fakeLocales, [])).toBeNull();
    expect(resolveLocaleFromLanguages(fakeLocales, ["fr-FR"])).toBeNull();
  });
});

describe("registered locales", () => {
  it("discovers en from catalogs/*.meta.ts with metadata", () => {
    expect(SUPPORTED_LOCALES.map((locale) => locale.code)).toContain("en");
    expect(SUPPORTED_LOCALES.map((locale) => locale.order)).toEqual(
      SUPPORTED_LOCALES.map((locale) => locale.order).sort((a, b) => a - b),
    );
    expect(getLocaleMeta("en")).toEqual({
      code: "en",
      name: "English",
      dir: "ltr",
      order: 0,
    });
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("xx")).toBe(false);
    expect(resolveBrowserLocale(["en-US"])).toBe("en");
  });
});
