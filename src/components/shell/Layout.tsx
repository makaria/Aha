import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { AHA_THEME_COLOR, findGameByPath, GAMES } from "@/config/games";
import { normalizeRoutePath, usePWAInstall, useRouteManifest } from "@/hooks/usePWAInstall";
import { announce } from "@/lib/announcer";
import { A11yAnnouncer } from "../primitives/A11yAnnouncer";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { PWAUpdatePrompt } from "./PWAUpdatePrompt";

export function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { standaloneGameSlug } = usePWAInstall();
  const mainRef = useRef<HTMLElement | null>(null);
  const prevPathnameRef = useRef(pathname);

  const lockedGame = standaloneGameSlug
    ? GAMES.find((game) => game.slug === standaloneGameSlug)
    : undefined;
  const currentGame = lockedGame ?? findGameByPath(pathname);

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
          manifestPath: currentGame.manifestPath,
          iconPath: currentGame.iconPath,
          appleIconPath: currentGame.appleIconPath,
          themeColor: currentGame.themeColor,
          shortTitle: currentGame.shortTitle,
        }
      : {
          manifestPath: "manifest.webmanifest",
          iconPath: "icon.svg",
          appleIconPath: "icons/aha-192.png",
          themeColor: AHA_THEME_COLOR,
          shortTitle: "Aha!",
        },
  );

  // On SPA route changes, move focus to the main landmark and announce the destination
  // so keyboard and screen-reader users land on the new page content.
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
    const destination = findGameByPath(pathname) ?? lockedGame;
    announce(destination ? `${destination.title} loaded.` : "Aha home loaded.");
  }, [pathname, lockedGame]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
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
      <A11yAnnouncer />
    </div>
  );
}
