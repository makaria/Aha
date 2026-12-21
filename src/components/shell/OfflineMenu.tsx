import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { GAMES, type GameMeta } from "@/config/games";
import { usePWA } from "@/hooks/usePWA";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { offlineFilenameFor, offlineHtmlPathFor } from "@/i18n/artifactPaths";
import type { Message } from "@/i18n/catalog.types";
import { isSupportedLocale } from "@/i18n/catalogRegistry";
import { useGameCopy } from "@/i18n/gameCopy";
import { msg } from "@/i18n/messages";
import { useLocale, useMessage, useT } from "@/i18n/react";
import type { OfflineReadyStatus, UpdateCheckStatus } from "@/lib/pwa.types";

const INSTALL_READY_KEY = "aha:pwa-install-ready";

export interface OfflineMenuProps {
  currentGame?: GameMeta;
  lockedSingleGame?: boolean;
}

function getOfflineStatusMessage(
  isOnline: boolean,
  offlineStatus: OfflineReadyStatus,
): Message | null {
  if (!isOnline) {
    return offlineStatus === "ready"
      ? msg("offline.status.offlineReady")
      : msg("offline.status.offlineNotCached");
  }
  if (offlineStatus === "ready") return msg("offline.status.ready");
  if (offlineStatus === "installing") return msg("offline.status.installing");
  if (offlineStatus === "error") return msg("offline.status.error");
  return null;
}

function getUpdateStatusMessage(checkStatus: UpdateCheckStatus, updating: boolean): Message {
  if (updating) return msg("offline.update.updating");
  switch (checkStatus) {
    case "checking":
      return msg("offline.update.checking");
    case "up-to-date":
      return msg("offline.update.upToDate");
    case "offline":
      return msg("offline.update.offline");
    case "error":
      return msg("offline.update.error");
    case "update-available":
      return msg("offline.update.available");
    default:
      return msg("offline.update.idle");
  }
}

/**
 * Compact header popover (`popover="auto"`) for installing the active game (or full Aha! suite)
 * as a PWA, checking offline readiness, opting into update checks, and downloading standalone HTML.
 */
export function OfflineMenu({ currentGame, lockedSingleGame = false }: OfflineMenuProps) {
  const { canInstall, isInstalled, isOfflineFile, initialDocumentRoute, installApp } =
    usePWAInstall();
  const {
    supported,
    offlineStatus,
    isOnline,
    autoCheckUpdates,
    checkStatus,
    updateAvailable,
    updating,
    checkForUpdates,
    setAutoCheckUpdates,
    applyUpdate,
  } = usePWA();

  const [showBrowserHint, setShowBrowserHint] = useState(false);
  const [installReadyAfterReload, setInstallReadyAfterReload] = useState(false);
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const t = useT();
  const locale = useLocale();
  const onlineLocale = isSupportedLocale(locale) ? locale : "en";
  const gameCopy = useGameCopy(currentGame ?? GAMES[0]);
  const offlineStatusMessage = getOfflineStatusMessage(isOnline, offlineStatus);
  const offlineCopy = useMessage(offlineStatusMessage ?? msg("offline.status.ready"));
  const updateCopy = useMessage(getUpdateStatusMessage(checkStatus, updating));

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      const next = (event as ToggleEvent).newState === "open";
      setPopoverOpen(next);
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);

  const currentRoutePath = currentGame ? currentGame.to : "/";

  useEffect(() => {
    if (isOfflineFile || isInstalled) return;
    const el = popoverRef.current;
    if (!el?.isConnected) return;
    try {
      const pendingRoute = window.sessionStorage.getItem(INSTALL_READY_KEY);
      if (pendingRoute === currentRoutePath) {
        window.sessionStorage.removeItem(INSTALL_READY_KEY);
        setShowBrowserHint(true);
        setInstallReadyAfterReload(true);
        el.showPopover?.();
      }
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, [currentRoutePath, isInstalled, isOfflineFile]);

  if (isOfflineFile) {
    return null;
  }

  const appName = currentGame ? gameCopy.shortTitle : "Aha!";
  const offlineFilename = currentGame ? offlineFilenameFor(currentGame, onlineLocale) : "aha.html";
  const needsReloadForInstall =
    !isInstalled &&
    !canInstall &&
    initialDocumentRoute !== null &&
    initialDocumentRoute !== currentRoutePath;

  const closePopover = () => {
    popoverRef.current?.hidePopover?.();
  };

  const handleInstallClick = async () => {
    if (canInstall) {
      setShowBrowserHint(false);
      const accepted = await installApp();
      if (accepted) closePopover();
      return;
    }
    setShowBrowserHint((prev) => !prev);
  };

  const handleReloadForInstall = () => {
    try {
      window.sessionStorage.setItem(INSTALL_READY_KEY, currentRoutePath);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    window.location.reload();
  };

  const handleApplyUpdate = () => {
    closePopover();
    applyUpdate();
  };

  return (
    <div className="relative">
      <button
        type="button"
        popoverTarget={popoverId}
        aria-expanded={popoverOpen}
        aria-controls={popoverId}
        onClick={() => setShowBrowserHint(false)}
        className="relative inline-flex min-h-9 min-w-9 cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5 text-brand-ink"
        >
          <path d="M10.75 2.75a.75.75 0 00-1.5 0v8.614L6.295 8.235a.75.75 0 10-1.09 1.03l4.25 4.5a.75.75 0 001.09 0l4.25-4.5a.75.75 0 00-1.09-1.03l-2.955 3.129V2.75z" />
          <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
        </svg>
        <span>{t("offline.button")}</span>
        {updateAvailable ? (
          <>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-brand"
              title={t("offline.badge.updateAvailable")}
            />
            <span className="sr-only">, {t("offline.badge.updateAvailable")}</span>
          </>
        ) : !isOnline ? (
          <>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-amber-500"
              title={t("offline.badge.offline")}
            />
            <span className="sr-only">, {t("offline.badge.offline")}</span>
          </>
        ) : null}
      </button>

      <div
        id={popoverId}
        ref={popoverRef}
        popover="auto"
        role="region"
        aria-label={t("offline.menu.label")}
        className="aha-popover w-72 max-w-[calc(100vw-1.5rem)]"
      >
        {offlineStatusMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`mb-1.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
              !isOnline
                ? "bg-warn-soft text-warn-ink"
                : offlineStatus === "ready"
                  ? "bg-brand-soft text-brand-ink"
                  : "bg-subtle text-ink-secondary"
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                !isOnline ? "bg-amber-500" : offlineStatus === "ready" ? "bg-brand" : "bg-ink-muted"
              }`}
            />
            <span>{offlineCopy}</span>
          </div>
        )}

        {isInstalled ? (
          <div className="rounded-lg bg-brand-soft px-2.5 py-2 text-xs font-medium text-brand-ink">
            {t("offline.installed", { app: appName })}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-brand-ink hover:bg-brand-soft"
          >
            <span>{t("offline.install.label", { app: appName })}</span>
            <span className="text-[11px] font-normal">{t("offline.install.badge")}</span>
          </button>
        )}

        {showBrowserHint && !isInstalled && (
          <div className="mt-1 space-y-2 rounded-lg bg-subtle px-2.5 py-2 text-[11px] leading-relaxed text-ink-secondary">
            {installReadyAfterReload && (
              <p className="font-semibold text-brand-ink">
                {t("offline.hint.ready", { app: appName })}
              </p>
            )}
            <p>
              {t("offline.hint.lead")} <strong>{t("offline.hint.installWord")}</strong>{" "}
              {t("offline.hint.afterInstall")} <strong>{t("offline.hint.shareAction")}</strong> /{" "}
              <strong>{t("offline.hint.fileAction")}</strong> {t("offline.hint.afterFile")}{" "}
              <strong>{appName}</strong>.
            </p>
            {needsReloadForInstall && (
              <div className="border-t border-line pt-1.5">
                <p className="mb-1.5 text-ink-muted">{t("offline.hint.safariNote")}</p>
                <button
                  type="button"
                  onClick={handleReloadForInstall}
                  className="w-full cursor-pointer rounded-md bg-brand px-2.5 py-1.5 text-center text-[11px] font-semibold text-white transition-colors hover:bg-brand-hover"
                >
                  {t("offline.hint.reloadForApp", { app: appName })}
                </button>
              </div>
            )}
          </div>
        )}

        {supported && (
          <>
            <hr className="my-1.5 border-line" />
            <div className="space-y-1 px-0.5">
              {updateAvailable && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={handleApplyUpdate}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-brand px-2.5 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {updating ? t("offline.update.updatingButton") : t("offline.update.updateNow")}
                  </span>
                  <span className="text-[11px] font-normal opacity-90">
                    {t("offline.update.reloadBadge")}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={checkStatus === "checking" || updating || !isOnline}
                onClick={() => void checkForUpdates()}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span>{t("offline.update.checkForUpdates")}</span>
                <span aria-hidden="true" className="text-[11px] text-ink-muted">
                  {checkStatus === "checking" ? "..." : "↻"}
                </span>
              </button>

              <div
                role="status"
                aria-live="polite"
                className="flex min-h-4 items-center px-2.5 text-[11px] text-ink-muted"
              >
                {updateCopy}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink">
                    {t("offline.update.autoCheckLabel")}
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    {t("offline.update.autoCheckDescription")}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoCheckUpdates}
                  aria-label={t("offline.update.autoCheckLabel")}
                  onClick={() => setAutoCheckUpdates(!autoCheckUpdates)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                    autoCheckUpdates ? "border-brand bg-brand" : "border-line-strong bg-subtle"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                      autoCheckUpdates ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          </>
        )}

        {currentGame?.offlineHtmlPath && (
          <>
            <hr className="my-1.5 border-line" />
            <a
              href={`${import.meta.env.BASE_URL}${offlineHtmlPathFor(currentGame, onlineLocale)}`}
              download={offlineFilename}
              onClick={closePopover}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink hover:bg-subtle"
            >
              <span>{t("offline.saveHtml")}</span>
              <span aria-hidden="true" className="text-ink-muted">
                &darr;
              </span>
            </a>
          </>
        )}

        {currentGame && (
          <>
            <hr className="my-1 border-line" />
            {lockedSingleGame ? (
              <a
                href={import.meta.env.BASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={closePopover}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink-secondary hover:bg-subtle"
              >
                <span>{t("offline.lockedMenu.openAllGames")}</span>
                <span aria-hidden="true" className="text-ink-muted">
                  &#8599;
                </span>
              </a>
            ) : (
              <Link
                to="/"
                onClick={closePopover}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink-secondary hover:bg-subtle"
              >
                <span>{t("offline.menu.allGamesHome")}</span>
                <span aria-hidden="true" className="text-ink-muted">
                  &rarr;
                </span>
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
