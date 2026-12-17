import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { AHA_THEME_COLOR, findGameByPath, GAMES } from "@/config/games";
import { normalizeRoutePath, usePWAInstall, useRouteManifest } from "@/hooks/usePWAInstall";
import { manifestPathFor } from "@/i18n/artifactPaths";
import { getGameCopy, useGameCopy } from "@/i18n/gameCopy";
import { useLocale, useT } from "@/i18n/react";
import { announce } from "@/lib/announcer";
import { A11yAnnouncer } from "../primitives/A11yAnnouncer";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { PWAUpdatePrompt } from "./PWAUpdatePrompt";
import { DataRestoreNotice } from "./DataRestoreNotice";

export function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { standaloneGameSlug } = usePWAInstall();
  const mainRef = useRef<HTMLElement | null>(null);
  const prevPathnameRef = useRef(pathname);
  const locale = useLocale();
  const t = useT();

  const lockedGame = standaloneGameSlug
    ? GAMES.find((game) => game.slug === standaloneGameSlug)
    : undefined;
  const currentGame = lockedGame ?? findGameByPath(pathname);
  const gameCopy = useGameCopy(currentGame ?? GAMES[0]);

  useEffect(() => {
    if (!lockedGame) return;
    const currentRoute = normalizeRoutePath(pathname, import.meta.env.BASE_URL);
    if (currentRoute !== lockedGame.to) {
      void navigate({ to: lockedGame.to, replace: true });
    }
  }, [lockedGame, navigate, pathname]);

  useRouteManifest(
    currentGame
      ? {
          manifestPath: manifestPathFor("game", currentGame, locale),
          iconPath: currentGame.iconPath,
          appleIconPath: currentGame.appleIconPath,
          themeColor: currentGame.themeColor,
          shortTitle: gameCopy.shortTitle,
          locale,
        }
      : {
          manifestPath: manifestPathFor("root", undefined, locale),
          iconPath: "icon.svg",
          appleIconPath: "icons/aha-192.png",
          themeColor: AHA_THEME_COLOR,
          shortTitle: t("app.manifest.root.shortName"),
          locale,
        },
  );

  // On SPA route changes, move focus to the main landmark and announce the destination
  // so keyboard and screen-reader users land on the new page content.
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
    const destination = findGameByPath(pathname) ?? lockedGame;
    announce(
      destination
        ? t("app.route.gameLoaded", { title: getGameCopy(destination, t).title })
        : t("app.route.homeLoaded"),
    );
  }, [pathname, lockedGame, t]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        {t("app.skipToContent")}
      </a>
      <Navbar lockedGame={lockedGame} />
      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 py-4 focus:outline-none sm:px-4 sm:py-5"
      >
        <Outlet />
      </main>
      {!lockedGame && <Footer />}
      <PWAUpdatePrompt />
      <DataRestoreNotice />
      <A11yAnnouncer />
    </div>
  );
}
