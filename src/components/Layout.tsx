import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { AHA_THEME_COLOR, findGameByPath, GAMES } from "@/config/games";
import { normalizeRoutePath, usePWAInstall, useRouteManifest } from "@/hooks/usePWAInstall";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { PWAUpdatePrompt } from "./PWAUpdatePrompt";

export function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { standaloneGameSlug } = usePWAInstall();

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

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar lockedGame={lockedGame} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 py-4 sm:px-4 sm:py-5">
        <Outlet />
      </main>
      {!lockedGame && <Footer />}
      <PWAUpdatePrompt />
    </div>
  );
}
