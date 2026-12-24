import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { findGameByPath, GAMES, type GameMeta } from "@/config/games";
import { versionedPublicAsset } from "@/config/publicAssets";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useGameCopy } from "@/i18n/gameCopy";
import { useT } from "@/i18n/react";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { OfflineMenu } from "./OfflineMenu";
import { SoundToggleButton } from "../primitives/SoundToggleButton";

export interface NavbarProps {
  lockedGame?: GameMeta;
}

function isPointerOutsideDialog(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

const DESKTOP_LINK_BASE =
  "rounded-md px-2 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand md:px-3";
const DESKTOP_LINK_IDLE = "text-ink-secondary hover:bg-subtle hover:text-ink";
const DESKTOP_LINK_ACTIVE =
  "bg-brand-soft font-semibold text-brand-ink ring-1 ring-inset ring-brand-line";

function GameTitleText({ game }: { game: GameMeta }) {
  const copy = useGameCopy(game);
  return <>{copy.title}</>;
}

function DesktopGameNavItem({ game }: { game: GameMeta }) {
  const copy = useGameCopy(game);
  return (
    <li>
      <Link
        to={game.to}
        className={DESKTOP_LINK_BASE}
        inactiveProps={{ className: DESKTOP_LINK_IDLE }}
        activeProps={{ className: DESKTOP_LINK_ACTIVE }}
      >
        {copy.shortTitle}
      </Link>
    </li>
  );
}

function DrawerGameItem({ game, onSelect }: { game: GameMeta; onSelect: () => void }) {
  const copy = useGameCopy(game);
  return (
    <li>
      <Link
        to={game.to}
        onClick={onSelect}
        className="flex items-center justify-between rounded-xl border px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        inactiveProps={{
          className: "border-line bg-subtle text-ink hover:bg-hover",
        }}
        activeProps={{
          className: "border-brand-line bg-brand-soft text-brand-ink",
        }}
      >
        <div>
          <div className="text-sm font-semibold">{copy.title}</div>
          <div className="text-[11px] text-ink-muted">{copy.tag}</div>
        </div>
        <span aria-hidden="true" className="text-xs text-ink-muted">
          &rarr;
        </span>
      </Link>
    </li>
  );
}

function LockedNavbar({ game }: { game: GameMeta }) {
  const copy = useGameCopy(game);
  const t = useT();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
      <nav
        aria-label={t("app.nav.primary")}
        className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5"
      >
        <div className="flex min-w-0 items-center gap-2">
          <img
            src={`${import.meta.env.BASE_URL}${versionedPublicAsset(game.iconPath)}`}
            alt=""
            width={20}
            height={20}
            className="h-5 w-5 shrink-0 rounded-md"
          />
          <span className="truncate text-sm font-bold tracking-tight text-ink sm:text-base">
            {copy.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SoundToggleButton />
          <OfflineMenu currentGame={game} lockedSingleGame />
        </div>
      </nav>
    </header>
  );
}

export function Navbar({ lockedGame }: NavbarProps = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const drawerTitleId = useId();
  const drawerId = useId();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isSmUp = useMediaQuery("(min-width: 640px)");
  const [prevPathname, setPrevPathname] = useState(pathname);
  const t = useT();

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    if (menuOpen) setMenuOpen(false);
  }
  if (isSmUp && menuOpen) {
    setMenuOpen(false);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (menuOpen && !dialog.open) {
      dialog.showModal();
    } else if (!menuOpen && dialog.open) {
      dialog.close();
    }
  }, [menuOpen]);

  // Fallback light-dismiss for browsers without native `closedby="any"` (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isPointerOutsideDialog(e, dialog);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isPointerOutsideDialog(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  if (lockedGame) {
    return <LockedNavbar game={lockedGame} />;
  }

  const currentGame = findGameByPath(pathname);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
      <nav
        aria-label={t("app.nav.primary")}
        className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3"
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls={drawerId}
            aria-label={menuOpen ? t("app.nav.closeGamesMenu") : t("app.nav.openGamesMenu")}
            className="inline-flex flex-nowrap min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:hidden"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <path d="M3 4.5A1.5 1.5 0 014.5 3h3A1.5 1.5 0 019 4.5v3A1.5 1.5 0 017.5 9h-3A1.5 1.5 0 013 7.5v-3zm8 0A1.5 1.5 0 0112.5 3h3A1.5 1.5 0 0117 4.5v3A1.5 1.5 0 0115.5 9h-3A1.5 1.5 0 0111 7.5v-3zm-8 8A1.5 1.5 0 014.5 11h3A1.5 1.5 0 019 12.5v3A1.5 1.5 0 017.5 17h-3A1.5 1.5 0 013 15.5v-3zm8 0a1.5 1.5 0 011.5-1.5h3a1.5 1.5 0 011.5 1.5v3a1.5 1.5 0 01-1.5 1.5h-3a1.5 1.5 0 01-1.5-1.5v-3z" />
            </svg>
            <span className="text-nowrap">{t("app.nav.games")}</span>
          </button>
          <Link
            to="/"
            className="shrink-0 text-base font-bold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:text-lg"
          >
            Aha!
          </Link>
          {currentGame && (
            <span className="min-w-0 truncate text-xs font-medium text-ink-muted sm:hidden">
              /{" "}
              <span className="text-ink-secondary">
                <GameTitleText game={currentGame} />
              </span>
            </span>
          )}
        </div>

        {/* Desktop horizontal nav + shared Sound & Offline controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <ul className="hidden items-center gap-1.5 sm:flex">
            <li>
              <Link
                to="/"
                activeOptions={{ exact: true }}
                className={DESKTOP_LINK_BASE}
                inactiveProps={{ className: DESKTOP_LINK_IDLE }}
                activeProps={{ className: DESKTOP_LINK_ACTIVE }}
              >
                {t("app.nav.home")}
              </Link>
            </li>
            {GAMES.map((game) => (
              <DesktopGameNavItem key={game.to} game={game} />
            ))}
          </ul>
          <div className="flex items-center gap-1.5 sm:ml-1.5 sm:border-l sm:border-line sm:pl-2">
            <SoundToggleButton />
            <OfflineMenu currentGame={currentGame} />
            <LanguageSwitcher />
          </div>
        </div>
      </nav>

      {/* Native modal <dialog> for Mobile Games Navigation */}
      <dialog
        ref={dialogRef}
        id={drawerId}
        aria-labelledby={drawerTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setMenuOpen(false)}
        className="m-0 max-h-[80dvh] w-full max-w-none overflow-y-auto rounded-b-2xl bg-surface px-4 py-4 text-ink shadow-xl sm:hidden"
      >
        <div className="mb-3 flex items-center justify-between">
          <span
            id={drawerTitleId}
            className="text-xs font-semibold tracking-wide text-ink-muted uppercase"
          >
            {t("app.nav.allGames", { count: GAMES.length })}
          </span>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              onClick={() => setMenuOpen(false)}
              className="rounded-md px-2 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              inactiveProps={{
                className: "text-ink-secondary hover:bg-subtle",
              }}
              activeProps={{
                className:
                  "bg-brand-soft font-semibold text-brand-ink ring-1 ring-inset ring-brand-line",
              }}
            >
              {t("app.nav.home")}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="min-h-9 cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-ink-secondary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {t("app.nav.close")}
            </button>
          </div>
        </div>
        <ul className="grid grid-cols-1 gap-1.5">
          {GAMES.map((game) => (
            <DrawerGameItem key={game.to} game={game} onSelect={() => setMenuOpen(false)} />
          ))}
        </ul>
      </dialog>
    </header>
  );
}
