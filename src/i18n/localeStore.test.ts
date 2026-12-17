import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { StorageLike } from "@/lib/localStore.types";
import type { Catalog, CatalogLoader, LocaleMeta } from "./catalog.types";
import {
  getLocale,
  getServerLocale,
  getServerTranslator,
  getTranslator,
  initLocale,
  LOCALE_PREFERENCE_KEY,
  pinLocale,
  PWA_LOCALE_PREFERENCE_KEY,
  resetLocaleStoreForTests,
  setLocale,
  subscribeLocale,
} from "./localeStore";
import { useLocale, useT } from "./react";
import { t } from "./translate";

const testLocales: readonly LocaleMeta[] = [
  { code: "en", name: "English", dir: "ltr", order: 0 },
  { code: "fr", name: "Français", dir: "ltr", order: 1 },
  { code: "ar", name: "العربية", dir: "rtl", order: 2 },
];

const frCatalog: Catalog = { "app.nav.primary": "Principale" };
const arCatalog: Catalog = { "app.nav.primary": "رئيسي" };

function createFakeStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error("storage blocked");
    },
    setItem: () => {
      throw new Error("storage blocked");
    },
    removeItem: () => {
      throw new Error("storage blocked");
    },
  };
}

function stubBrowser(): { lang: string; dir: string } {
  const documentElement = { lang: "", dir: "" };
  vi.stubGlobal("document", { documentElement });
  vi.stubGlobal("window", {});
  return documentElement;
}

function createLoader(catalogs: Record<string, Catalog>) {
  return vi.fn(async (code: string): Promise<Catalog> => {
    const catalog = catalogs[code];
    if (!catalog) throw new Error(`No catalog for ${code}`);
    return catalog;
  });
}

function LocaleProbe() {
  const locale = useLocale();
  const translate = useT();
  return createElement("span", null, `${locale}|${translate("app.nav.primary")}`);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetLocaleStoreForTests();
});

describe("locale store", () => {
  it("serves en on the server and for the initial client render", () => {
    resetLocaleStoreForTests();
    expect(getServerLocale()).toBe("en");
    expect(getLocale()).toBe("en");
    expect(getServerTranslator().t("app.nav.primary")).toBe("Primary");

    const html = renderToStaticMarkup(createElement(LocaleProbe));
    expect(html).toContain("en|Primary");
    expect(getLocale()).toBe("en");
  });

  it("starts on en and commits a saved non-en locale only after its chunk resolves", async () => {
    stubBrowser();
    const storage = createFakeStorage({ [LOCALE_PREFERENCE_KEY]: JSON.stringify("fr") });
    let resolveCatalog!: (catalog: Catalog) => void;
    const loader = vi.fn(
      () =>
        new Promise<Catalog>((resolve) => {
          resolveCatalog = resolve;
        }),
    );
    resetLocaleStoreForTests({ locales: testLocales, storage, loader, languages: ["fr"] });

    expect(getLocale()).toBe("en");
    const pending = initLocale();
    expect(getLocale()).toBe("en");
    resolveCatalog(frCatalog);
    await pending;

    expect(getLocale()).toBe("fr");
    expect(getTranslator().t("app.nav.primary")).toBe("Principale");
  });

  it("prefers a saved choice over browser detection", async () => {
    stubBrowser();
    const storage = createFakeStorage({ [LOCALE_PREFERENCE_KEY]: JSON.stringify("fr") });
    const loader = createLoader({ fr: frCatalog, ar: arCatalog });
    resetLocaleStoreForTests({
      locales: testLocales,
      storage,
      loader,
      languages: ["ar-EG"],
    });

    await initLocale();

    expect(getLocale()).toBe("fr");
    expect(loader).toHaveBeenCalledWith("fr");
    expect(loader).not.toHaveBeenCalledWith("ar");
  });

  it("ignores an invalid saved choice and falls back to detection", async () => {
    stubBrowser();
    const storage = createFakeStorage({ [LOCALE_PREFERENCE_KEY]: JSON.stringify("zz") });
    const loader = createLoader({ fr: frCatalog });
    resetLocaleStoreForTests({
      locales: testLocales,
      storage,
      loader,
      languages: ["fr-FR"],
    });

    await initLocale();

    expect(getLocale()).toBe("fr");
    expect(storage.data.get(LOCALE_PREFERENCE_KEY)).toBe(JSON.stringify("zz"));
  });

  it("auto-detects without persisting and applies document lang/dir", async () => {
    const documentElement = stubBrowser();
    const storage = createFakeStorage();
    const loader = createLoader({ fr: frCatalog });
    resetLocaleStoreForTests({
      locales: testLocales,
      storage,
      loader,
      languages: ["fr-CA"],
    });

    await initLocale();

    expect(getLocale()).toBe("fr");
    expect(storage.data.has(LOCALE_PREFERENCE_KEY)).toBe(false);
    expect(documentElement).toEqual({ lang: "fr", dir: "ltr" });
  });

  it("persists explicit choices, notifies, updates lang/dir, and rebinds runtime t", async () => {
    const documentElement = stubBrowser();
    const storage = createFakeStorage();
    const loader = createLoader({ fr: frCatalog, ar: arCatalog });
    resetLocaleStoreForTests({ locales: testLocales, storage, loader });
    await initLocale();

    const listener = vi.fn();
    const unsubscribe = subscribeLocale(listener);
    const ok = await setLocale("ar");

    expect(ok).toBe(true);
    expect(getLocale()).toBe("ar");
    expect(getTranslator().t("app.nav.primary")).toBe("رئيسي");
    expect(t("app.nav.primary")).toBe("رئيسي");
    expect(documentElement).toEqual({ lang: "ar", dir: "rtl" });
    expect(JSON.parse(storage.data.get(LOCALE_PREFERENCE_KEY) ?? "null")).toBe("ar");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();

    // Explicitly choosing the current locale still persists the preference.
    await setLocale("ar");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported locales without mutating state, storage, or listeners", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const documentElement = stubBrowser();
    const storage = createFakeStorage();
    resetLocaleStoreForTests({ locales: testLocales, storage });
    const listener = vi.fn();
    subscribeLocale(listener);

    const ok = await setLocale("zz");

    expect(ok).toBe(false);
    expect(getLocale()).toBe("en");
    expect(storage.data.has(LOCALE_PREFERENCE_KEY)).toBe(false);
    expect(documentElement).toEqual({ lang: "", dir: "" });
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps the previous locale when a catalog chunk fails to load", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const documentElement = stubBrowser();
    const storage = createFakeStorage();
    const loader: CatalogLoader = (code) => {
      if (code === "fr") return Promise.reject(new Error("offline"));
      return Promise.resolve(arCatalog);
    };
    resetLocaleStoreForTests({ locales: testLocales, storage, loader });

    await setLocale("ar");
    expect(getLocale()).toBe("ar");

    const ok = await setLocale("fr");

    expect(ok).toBe(false);
    expect(getLocale()).toBe("ar");
    expect(documentElement).toEqual({ lang: "ar", dir: "rtl" });
    expect(JSON.parse(storage.data.get(LOCALE_PREFERENCE_KEY) ?? "null")).toBe("ar");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Failed to load locale catalog"));
  });

  it("works in memory for the session when storage is unavailable", async () => {
    const documentElement = stubBrowser();
    const loader = createLoader({ fr: frCatalog });
    resetLocaleStoreForTests({
      locales: testLocales,
      storage: createThrowingStorage(),
      loader,
    });
    await initLocale();

    expect(await setLocale("fr")).toBe(true);
    expect(getLocale()).toBe("fr");
    expect(documentElement.lang).toBe("fr");
    expect(getTranslator().t("app.nav.primary")).toBe("Principale");

    // A fresh session (reset clears in-memory fallback) starts without a saved choice.
    resetLocaleStoreForTests({
      locales: testLocales,
      storage: createFakeStorage(),
      loader,
    });
    await initLocale();
    expect(getLocale()).toBe("en");
  });

  it("keeps renderToString English without mutating shared state", async () => {
    stubBrowser();
    const storage = createFakeStorage();
    const loader = createLoader({ ar: arCatalog });
    resetLocaleStoreForTests({ locales: testLocales, storage, loader });
    await setLocale("ar");
    expect(getLocale()).toBe("ar");

    const html = renderToStaticMarkup(createElement(LocaleProbe));

    expect(html).toContain("en|Primary");
    expect(getLocale()).toBe("ar");
    expect(getServerLocale()).toBe("en");
  });

  it("pins the resolved locale for installed PWAs and ignores later browser changes", async () => {
    stubBrowser();
    const storage = createFakeStorage({ [LOCALE_PREFERENCE_KEY]: JSON.stringify("fr") });
    const loader = createLoader({ fr: frCatalog, ar: arCatalog });
    resetLocaleStoreForTests({ locales: testLocales, storage, loader, languages: ["ar"] });

    await initLocale({ installed: true });

    expect(getLocale()).toBe("fr");
    expect(JSON.parse(storage.data.get(PWA_LOCALE_PREFERENCE_KEY) ?? "null")).toBe("fr");

    // Browser tab changes its saved locale; the installed app stays on the pinned one.
    storage.data.set(LOCALE_PREFERENCE_KEY, JSON.stringify("ar"));
    resetLocaleStoreForTests({ locales: testLocales, storage, loader, languages: ["ar"] });
    await initLocale({ installed: true });

    expect(getLocale()).toBe("fr");
    expect(JSON.parse(storage.data.get(PWA_LOCALE_PREFERENCE_KEY) ?? "null")).toBe("fr");
  });

  it("pins en for an installed PWA when no other locale resolves", async () => {
    stubBrowser();
    const storage = createFakeStorage();
    const loader = createLoader({ fr: frCatalog });
    resetLocaleStoreForTests({ locales: testLocales, storage, loader, languages: ["en-US"] });

    await initLocale({ installed: true });

    expect(getLocale()).toBe("en");
    expect(JSON.parse(storage.data.get(PWA_LOCALE_PREFERENCE_KEY) ?? "null")).toBe("en");
  });

  it("pins an offline locale directly without loader, detection, or persistence", () => {
    const documentElement = stubBrowser();
    const storage = createFakeStorage({ [LOCALE_PREFERENCE_KEY]: JSON.stringify("fr") });
    const loader = createLoader({ fr: frCatalog, ar: arCatalog });
    resetLocaleStoreForTests({
      locales: testLocales,
      storage,
      loader,
      languages: ["fr"],
    });

    expect(pinLocale("ar", arCatalog)).toBe(true);

    expect(getLocale()).toBe("ar");
    expect(documentElement).toEqual({ lang: "ar", dir: "rtl" });
    expect(loader).not.toHaveBeenCalled();
    expect(storage.data.get(LOCALE_PREFERENCE_KEY)).toBe(JSON.stringify("fr"));
  });
});
