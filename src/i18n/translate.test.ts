import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { GameMeta } from "@/config/games.types";
import type { Catalog, MessageParams, Translator } from "./catalog.types";
import { getGameCopy } from "./gameCopy";
import { msg, plural } from "./messages";
import {
  createTranslator,
  formatMessage,
  getActiveTranslator,
  getEnglishTranslator,
  setActiveTranslator,
  t,
} from "./translate";

const enLike = {
  greeting: "Hello {{name}}",
  pair: "{{a}} + {{a}} = {{b}}",
  nested: "Value {{x}}",
  "items.one": "{{count}} item",
  "items.other": "{{count}} items",
  "trees.one": "{{count}} tree in {{place}}",
  "trees.other": "{{count}} trees in {{place}}",
  "onlyOther.other": "{{count}} thing(s)",
} as const;

type EnLike = typeof enLike;

function translatorFor(locale: string, catalogs: Record<string, Catalog>): Translator<EnLike> {
  return createTranslator<EnLike>({ en: enLike, ...catalogs }, locale);
}

function looseT(translator: Translator<EnLike>) {
  return translator.t as unknown as (key: string, params?: MessageParams) => string;
}

function loosePlural(translator: Translator<EnLike>) {
  return translator.plural as unknown as (
    base: string,
    count: number,
    params?: MessageParams,
  ) => string;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("translate lookup, fallback, and interpolation", () => {
  it("resolves the active locale, then falls back to en, then to the key", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const tr = translatorFor("ru", { ru: { greeting: "Привет, {{name}}!" } });

    expect(tr.t("greeting", { name: "Ada" })).toBe("Привет, Ada!");
    expect(tr.t("pair", { a: "1", b: 2 })).toBe("1 + 1 = 2");
    expect(looseT(tr)("no.such.key")).toBe("no.such.key");
  });

  it("interpolates repeated and numeric params in a single pass", () => {
    const tr = translatorFor("en", {});
    expect(tr.t("pair", { a: "1", b: 2 })).toBe("1 + 1 = 2");
    expect(tr.t("nested", { x: 42 })).toBe("Value 42");
  });

  it("never re-scans substituted values", () => {
    const tr = translatorFor("en", {});
    expect(tr.t("nested", { x: "{{y}}" })).toBe("Value {{y}}");
  });

  it("leaves missing placeholders visible and dev-warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tr = translatorFor("en", {});
    expect(looseT(tr)("greeting", {})).toBe("Hello {{name}}");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Missing interpolation param"));
  });

  it("leaves a missing key as the key and dev-warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tr = translatorFor("en", {});
    expect(looseT(tr)("no.such.key")).toBe("no.such.key");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Missing message key"));
  });
});

describe("plural selection", () => {
  it("selects English-like one/other categories and injects count", () => {
    const tr = translatorFor("en", {});
    expect(tr.plural("items", 1)).toBe("1 item");
    expect(tr.plural("items", 0)).toBe("0 items");
    expect(tr.plural("items", 5)).toBe("5 items");
    expect(tr.plural("trees", 2, { place: "Paris" })).toBe("2 trees in Paris");
  });

  it("selects Russian-like one/few/many/other categories", () => {
    const tr = translatorFor("ru", {
      ru: {
        "items.one": "{{count}} предмет",
        "items.few": "{{count}} предмета",
        "items.many": "{{count}} предметов",
        "items.other": "{{count}} предмета",
      },
    });
    expect(tr.plural("items", 1)).toBe("1 предмет");
    expect(tr.plural("items", 2)).toBe("2 предмета");
    expect(tr.plural("items", 5)).toBe("5 предметов");
    expect(tr.plural("items", 1.5)).toBe("1.5 предмета");
  });

  it("selects Arabic-like zero/one/two/few/many/other categories", () => {
    const tr = translatorFor("ar", {
      ar: {
        "items.zero": "{{count}} قطعة",
        "items.one": "قطعة واحدة",
        "items.two": "قطعتان",
        "items.few": "{{count}} قطع",
        "items.many": "{{count}} قطعة",
        "items.other": "{{count}} قطعة",
      },
    });
    expect(tr.plural("items", 0)).toBe("0 قطعة");
    expect(tr.plural("items", 1)).toBe("قطعة واحدة");
    expect(tr.plural("items", 2)).toBe("قطعتان");
    expect(tr.plural("items", 3)).toBe("3 قطع");
    expect(tr.plural("items", 11)).toBe("11 قطعة");
    expect(tr.plural("items", 100)).toBe("100 قطعة");
  });

  it("follows locale-category → en-category → locale-.other → en-.other → key", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    // Locale has only `.other` while en has `.one`: en category wins over locale `.other`.
    const partialRu = translatorFor("ru", { ru: { "items.other": "ru other {{count}}" } });
    expect(partialRu.plural("items", 1)).toBe("1 item");
    expect(partialRu.plural("items", 5)).toBe("ru other 5");

    // En has only `.other` (no `.one`): locale `.other` wins over en `.other` for category one.
    const onlyOtherRu = translatorFor("ru", {
      ru: { "onlyOther.other": "ru-only {{count}}" },
    });
    expect(onlyOtherRu.plural("onlyOther", 1)).toBe("ru-only 1");

    // Nothing found anywhere: returns the base key and dev-warns.
    expect(loosePlural(partialRu)("missing", 2)).toBe("missing");
  });
});

describe("message descriptors", () => {
  it("formats key and plural descriptors with the active translator", () => {
    const previous = getActiveTranslator();
    try {
      expect(formatMessage(msg("app.nav.allGames", { count: 3 }))).toBe("All Games (3)");
      expect(formatMessage(plural("game.mineSweeper.solver.loss.logicalMiss", 1))).toBe(
        "There was 1 guaranteed safe tile you could have clicked.",
      );
      expect(formatMessage(plural("game.mineSweeper.solver.loss.logicalMiss", 4))).toBe(
        "There were 4 guaranteed safe tiles you could have clicked.",
      );

      const ru = createTranslator(
        {
          en: { "app.nav.primary": "Primary" },
          ru: { "app.nav.primary": "Основная" },
        },
        "ru",
      );
      setActiveTranslator(ru as typeof previous);
      expect(formatMessage(msg("app.nav.primary"))).toBe("Основная");
    } finally {
      setActiveTranslator(previous);
    }
  });
});

describe("type safety", () => {
  it("rejects invalid keys, wrong params, and non-plural bases at compile time", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // @ts-expect-error unknown key
    t("app.nav.missing");

    // @ts-expect-error required params missing
    t("app.nav.allGames");

    // @ts-expect-error wrong params shape
    t("app.nav.allGames", { wrong: 1 });

    // @ts-expect-error not a plural base (does not end in .other)
    getEnglishTranslator().plural("game.chatNoir.meta.title", 1);

    expect(t("app.nav.allGames", { count: 2 })).toBe("All Games (2)");
    expect(getEnglishTranslator().plural("game.mineSweeper.solver.loss.logicalMiss", 1)).toBe(
      "There was 1 guaranteed safe tile you could have clicked.",
    );
  });
});

describe("getGameCopy", () => {
  it("resolves known game metadata and falls back to game.config.ts for unknown slugs", () => {
    const tr = getEnglishTranslator();
    const known = {
      to: "/Chat-Noir",
      slug: "chat-noir",
      title: "Fallback",
      shortTitle: "Fallback",
      description: "Fallback",
      tag: "Fallback",
      themeColor: "#000",
      manifestPath: "m",
      iconPath: "i",
      appleIconPath: "a",
      png192Path: "p1",
      png512Path: "p2",
    } satisfies GameMeta;
    expect(getGameCopy(known, tr).title).toBe("Chat Noir");

    const unknown = { ...known, slug: "future-puzzle", title: "Future Puzzle" };
    expect(getGameCopy(unknown, tr).title).toBe("Future Puzzle");
  });
});
