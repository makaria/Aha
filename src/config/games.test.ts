import { describe, expect, it } from "vite-plus/test";
import { versionedAssetPath } from "./assetVersion";
import {
  AHA_THEME_COLOR,
  buildGameManifest,
  buildRootManifest,
  findGameByPath,
  GAMES,
} from "./games";
import { PUBLIC_ASSET_VERSIONS } from "./publicAssets";

describe("game registry and PWA manifest builder", () => {
  it("finds games with or without trailing slashes", () => {
    expect(findGameByPath("/Chat-Noir")?.slug).toBe("chat-noir");
    expect(findGameByPath("/Chat-Noir/")?.slug).toBe("chat-noir");
    expect(findGameByPath("/Mine-Sweeper")?.slug).toBe("mine-sweeper");
    expect(findGameByPath("/Lava-Fountain")?.slug).toBe("lava-fountain");
    expect(findGameByPath("/")).toBeUndefined();
    expect(findGameByPath("/unknown")).toBeUndefined();
  });

  it("builds a rich root suite manifest with shortcuts, launch_handler, and separate any/maskable icons", () => {
    const root = buildRootManifest(GAMES);
    expect(root.id).toBe("/");
    expect(root.start_url).toBe("/");
    expect(root.scope).toBe("/");
    expect(root.display).toBe("standalone");
    expect(root.theme_color).toBe(AHA_THEME_COLOR);
    expect(root.display_override).toEqual(["standalone", "minimal-ui"]);
    expect(root.categories).toEqual(["games", "puzzle", "education"]);
    expect(root.launch_handler).toEqual({ client_mode: ["navigate-existing", "auto"] });
    expect(root.icons.map((i) => `${i.sizes}:${i.purpose}`)).toEqual([
      "192x192:any",
      "512x512:any",
      "any:any",
      "512x512:maskable",
    ]);
    expect(root.shortcuts).toHaveLength(GAMES.length);
    expect(root.shortcuts?.map((s) => s.url)).toEqual(GAMES.map((g) => `${g.to}/?launch=suite`));
  });

  it("builds valid standalone manifests with separate any/maskable icons for every game", () => {
    for (const game of GAMES) {
      const manifest = buildGameManifest(game);
      expect(manifest.id).toBe(game.to);
      expect(manifest.start_url).toBe(`${game.to}/`);
      expect(manifest.scope).toBe(game.to);
      expect(manifest.display).toBe("standalone");
      expect(manifest.display_override).toEqual(["standalone", "minimal-ui"]);
      expect(manifest.launch_handler).toEqual({ client_mode: ["navigate-existing", "auto"] });
      expect(manifest.name).toBe(game.title);
      expect(manifest.theme_color).toBe(game.themeColor);
      expect(manifest.icons.map((i) => `${i.sizes}:${i.purpose}`)).toEqual([
        "192x192:any",
        "512x512:any",
        "any:any",
        "512x512:maskable",
      ]);
    }
    expect(Object.fromEntries(GAMES.map((g) => [g.slug, g.themeColor]))).toEqual({
      "chat-noir": "#bef264",
      "mine-sweeper": "#d8dce1",
      "lava-fountain": "#ffedd5",
    });
  });

  it("appends deterministic 8-char content hashes to public asset paths and manifest icons", () => {
    expect(versionedAssetPath("/icon.svg", { "icon.svg": "1234abcd" })).toBe(
      "/icon.svg?v=1234abcd",
    );
    expect(
      versionedAssetPath("../icons/chat-noir.svg", { "icons/chat-noir.svg": "deadbeef" }),
    ).toBe("../icons/chat-noir.svg?v=deadbeef");
    expect(versionedAssetPath("./icon.svg?foo=bar", { "icon.svg": "1234abcd" })).toBe(
      "./icon.svg?foo=bar&v=1234abcd",
    );
    expect(versionedAssetPath("/unknown.svg", { "icon.svg": "1234abcd" })).toBe("/unknown.svg");

    expect(PUBLIC_ASSET_VERSIONS["icon.svg"]).toMatch(/^[0-9a-f]{8}$/);
    expect(PUBLIC_ASSET_VERSIONS["favicon.ico"]).toMatch(/^[0-9a-f]{8}$/);
    for (const game of GAMES) {
      expect(PUBLIC_ASSET_VERSIONS[game.iconPath]).toMatch(/^[0-9a-f]{8}$/);
      expect(PUBLIC_ASSET_VERSIONS[game.appleIconPath]).toMatch(/^[0-9a-f]{8}$/);
      expect(PUBLIC_ASSET_VERSIONS[game.png192Path]).toMatch(/^[0-9a-f]{8}$/);
      expect(PUBLIC_ASSET_VERSIONS[game.png512Path]).toMatch(/^[0-9a-f]{8}$/);
    }

    const root = buildRootManifest(GAMES, PUBLIC_ASSET_VERSIONS);
    for (const icon of root.icons) {
      expect(icon.src).toMatch(/\?v=[0-9a-f]{8}$/);
    }
    for (const shortcut of root.shortcuts ?? []) {
      for (const icon of shortcut.icons ?? []) {
        expect(icon.src).toMatch(/\?v=[0-9a-f]{8}$/);
      }
    }

    for (const game of GAMES) {
      const manifest = buildGameManifest(game, PUBLIC_ASSET_VERSIONS);
      for (const icon of manifest.icons) {
        expect(icon.src).toMatch(/\?v=[0-9a-f]{8}$/);
      }
    }
  });

  it("prefixes root and game manifest URLs and versioned icons with subpath base", () => {
    const root = buildRootManifest(GAMES, PUBLIC_ASSET_VERSIONS, undefined, "/Aha/");
    expect(root.id).toBe("/Aha/");
    expect(root.start_url).toBe("/Aha/");
    expect(root.scope).toBe("/Aha/");
    for (const icon of root.icons) {
      expect(icon.src).toMatch(/^\/Aha\/.+\?v=[0-9a-f]{8}$/);
    }
    expect(root.shortcuts?.map((s) => s.url)).toEqual(
      GAMES.map((g) => `/Aha${g.to}/?launch=suite`),
    );
    for (const shortcut of root.shortcuts ?? []) {
      for (const icon of shortcut.icons ?? []) {
        expect(icon.src).toMatch(/^\/Aha\/.+\?v=[0-9a-f]{8}$/);
      }
    }

    for (const game of GAMES) {
      const manifest = buildGameManifest(game, PUBLIC_ASSET_VERSIONS, undefined, "/Aha/");
      expect(manifest.id).toBe(`/Aha${game.to}`);
      expect(manifest.start_url).toBe(`/Aha${game.to}/`);
      expect(manifest.scope).toBe(`/Aha${game.to}`);
      for (const icon of manifest.icons) {
        expect(icon.src).toMatch(/^\/Aha\/.+\?v=[0-9a-f]{8}$/);
      }
    }
  });
});
