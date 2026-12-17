import { describe, expect, it } from "vite-plus/test";
import { GAMES } from "../config/games";
import { manifestPathFor, offlineFilenameFor, offlineHtmlPathFor } from "./artifactPaths";

describe("i18n artifact paths", () => {
  it("keeps the existing literals for the default locale", () => {
    expect(manifestPathFor("root", undefined)).toBe("manifest.webmanifest");
    expect(manifestPathFor("root", undefined, "en")).toBe("manifest.webmanifest");
    for (const game of GAMES) {
      expect(offlineHtmlPathFor(game)).toBe(game.offlineHtmlPath);
      expect(offlineHtmlPathFor(game, "en")).toBe(game.offlineHtmlPath);
      expect(offlineFilenameFor(game)).toBe(game.offlineFilename);
      expect(manifestPathFor("game", game)).toBe(game.manifestPath);
      expect(manifestPathFor("game", game, "en")).toBe(game.manifestPath);
    }
  });

  it("derives per-locale paths for non-default locales", () => {
    const chatNoir = GAMES.find((game) => game.slug === "chat-noir")!;
    expect(offlineHtmlPathFor(chatNoir, "xx")).toBe("offline/chat-noir.xx.html");
    expect(offlineFilenameFor(chatNoir, "xx")).toBe("chat-noir.xx.html");
    expect(manifestPathFor("game", chatNoir, "xx")).toBe("manifests/chat-noir.xx.webmanifest");
    expect(manifestPathFor("root", undefined, "zh-CN")).toBe("manifest.zh-CN.webmanifest");
  });
});
