import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { resolveLocaleFromLanguages, validateLocaleMeta } from "../i18n/localeMeta";
import { normalizeBasePath } from "./basePath";
import { assertReplace, escapeHtml } from "./buildUtils.node";
import { versionHtmlPublicUrls } from "./publicAssets.node";

describe("normalizeBasePath", () => {
  it("normalizes empty, root, and subpath strings with leading and trailing slashes", () => {
    expect(normalizeBasePath("")).toBe("/");
    expect(normalizeBasePath("/")).toBe("/");
    expect(normalizeBasePath("/Aha")).toBe("/Aha/");
    expect(normalizeBasePath("Aha/")).toBe("/Aha/");
    expect(normalizeBasePath(" /Aha/ ")).toBe("/Aha/");
  });
});

describe("escapeHtml & assertReplace", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<a title="x&y">`)).toBe("&lt;a title=&quot;x&amp;y&quot;&gt;");
  });

  it("replaces matching patterns and throws on misses", () => {
    expect(assertReplace("hello __X__", "__X__", "world", "test")).toBe("hello world");
    expect(
      assertReplace("<title>Old</title>", /<title>[^<]*<\/title>/, "<title>New</title>", "t"),
    ).toBe("<title>New</title>");
    expect(() => assertReplace("hello", "__MISSING__", "x", "missing")).toThrow(/missing/);
    expect(() => assertReplace("hello", /<title>/, "x", "missing-re")).toThrow(/missing-re/);
  });
});

describe("versionHtmlPublicUrls", () => {
  it("appends ?v=<hash> for known public/ assets while preserving existing params", () => {
    const html =
      '<link rel="icon" href="/Aha/icons/aha.svg?old=1"><meta property="og:image" content="/icons/aha-512.png">';
    const out = versionHtmlPublicUrls(html, "/Aha", {
      "icons/aha.svg": "abcd1234",
      "icons/aha-512.png": "efgh5678",
    });
    expect(out).toBe(
      '<link rel="icon" href="/Aha/icons/aha.svg?old=1&v=abcd1234"><meta property="og:image" content="/icons/aha-512.png?v=efgh5678">',
    );
  });
});

describe("validateLocaleMeta & SW resolveBrowserLocale parity", () => {
  it("validates locale metadata strictly", () => {
    expect(
      validateLocaleMeta({ code: "en", name: "English", dir: "ltr", order: 0 }, "en").code,
    ).toBe("en");
    expect(() =>
      validateLocaleMeta({ code: "en", name: "English", dir: "ltr", order: 0 }, "zh-CN"),
    ).toThrow(/must match its filename/);
    expect(() => validateLocaleMeta({ code: "en", name: " ", dir: "ltr", order: 0 }, "en")).toThrow(
      /non-empty/,
    );
  });

  it("keeps scripts/sw.template.js resolveBrowserLocale in sync with resolveLocaleFromLanguages", () => {
    const swPath = fileURLToPath(new URL("../../scripts/sw.template.js", import.meta.url));
    const swSource = fs.readFileSync(swPath, "utf8");
    const match =
      /function normalizeLanguageTag[\s\S]*?function resolveBrowserLocale[\s\S]*?\n\}/m.exec(
        swSource,
      );
    expect(match).not.toBeNull();

    const locales = [
      { code: "en", name: "English", dir: "ltr" as const, order: 0 },
      { code: "zh-CN", name: "简体中文", dir: "ltr" as const, order: 1 },
      { code: "zh-TW", name: "繁體中文", dir: "ltr" as const, order: 2 },
    ];
    const swResolveBrowserLocale = new Function(
      "SUPPORTED_LOCALES",
      `${match![0]}; return resolveBrowserLocale;`,
    )(locales.map((l) => l.code)) as (langs: readonly string[]) => string;

    const cases: string[][] = [
      ["en-US"],
      ["zh_cn"],
      ["zh-TW"],
      ["zh"], // ambiguous base -> falls back to "en"
      ["fr", "zh-tw"],
      ["de-DE"],
      [],
    ];
    for (const langs of cases) {
      expect(swResolveBrowserLocale(langs), `langs=${JSON.stringify(langs)}`).toBe(
        resolveLocaleFromLanguages(locales, langs) ?? "en",
      );
    }
    expect(path.basename(swPath)).toBe("sw.template.js");
  });
});
