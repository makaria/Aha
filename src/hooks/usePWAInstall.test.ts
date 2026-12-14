import { describe, expect, it } from "vite-plus/test";
import { normalizeRoutePath, resolveStandaloneLaunchMode } from "./usePWAInstall";

const findGameSlug = (routePath: string) => {
  if (routePath === "/Chat-Noir") return "chat-noir";
  if (routePath === "/Mine-Sweeper") return "mine-sweeper";
  if (routePath === "/Lava-Fountain") return "lava-fountain";
  return undefined;
};

describe("normalizeRoutePath", () => {
  it("normalizes root and subpath routes with or without trailing slashes", () => {
    expect(normalizeRoutePath("/", "/")).toBe("/");
    expect(normalizeRoutePath("/Chat-Noir", "/")).toBe("/Chat-Noir");
    expect(normalizeRoutePath("/Chat-Noir/", "/")).toBe("/Chat-Noir");
    expect(normalizeRoutePath("/Aha/", "/Aha/")).toBe("/");
    expect(normalizeRoutePath("/Aha/Chat-Noir", "/Aha/")).toBe("/Chat-Noir");
    expect(normalizeRoutePath("/Aha/Chat-Noir/", "/Aha/")).toBe("/Chat-Noir");
  });
});

describe("resolveStandaloneLaunchMode", () => {
  it("returns browser mode when not installed", () => {
    expect(
      resolveStandaloneLaunchMode({
        isInstalled: false,
        pathname: "/Chat-Noir",
        search: "",
        baseUrl: "/",
        storedMode: null,
        findGameSlug,
      }),
    ).toEqual({ mode: "browser", standaloneGameSlug: null });
  });

  it("locks to single-game mode when launched standalone on a game route", () => {
    expect(
      resolveStandaloneLaunchMode({
        isInstalled: true,
        pathname: "/Aha/Chat-Noir/",
        search: "?s=12345",
        baseUrl: "/Aha/",
        storedMode: null,
        findGameSlug,
      }),
    ).toEqual({ mode: "game:chat-noir", standaloneGameSlug: "chat-noir" });
  });

  it("uses suite mode when launched standalone on root or via ?launch=suite shortcut", () => {
    expect(
      resolveStandaloneLaunchMode({
        isInstalled: true,
        pathname: "/",
        search: "",
        baseUrl: "/",
        storedMode: null,
        findGameSlug,
      }),
    ).toEqual({ mode: "suite", standaloneGameSlug: null });

    expect(
      resolveStandaloneLaunchMode({
        isInstalled: true,
        pathname: "/Chat-Noir",
        search: "?launch=suite",
        baseUrl: "/",
        storedMode: "game:chat-noir",
        findGameSlug,
      }),
    ).toEqual({ mode: "suite", standaloneGameSlug: null });
  });

  it("preserves stored standalone mode across reloads", () => {
    expect(
      resolveStandaloneLaunchMode({
        isInstalled: true,
        pathname: "/",
        search: "",
        baseUrl: "/",
        storedMode: "game:mine-sweeper",
        findGameSlug,
      }),
    ).toEqual({ mode: "game:mine-sweeper", standaloneGameSlug: "mine-sweeper" });

    expect(
      resolveStandaloneLaunchMode({
        isInstalled: true,
        pathname: "/Chat-Noir",
        search: "",
        baseUrl: "/",
        storedMode: "suite",
        findGameSlug,
      }),
    ).toEqual({ mode: "suite", standaloneGameSlug: null });
  });
});
