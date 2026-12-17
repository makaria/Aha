import { useEffect, useId, useRef, useState } from "react";
import { usePWA } from "@/hooks/usePWA";
import { isOfflineFileProtocol } from "@/hooks/usePWAInstall";
import { useT } from "@/i18n/react";

type AriaNotifyDocument = Document & {
  ariaNotify?: (message: string, options?: { priority?: "normal" | "high" }) => void;
};

/**
 * Non-intrusive persistent update prompt (`popover="manual"`).
 * Waits for any open modal `<dialog>` to close before appearing, never steals focus on show,
 * and restores prior focus when dismissed from inside the toast.
 */
export function PWAUpdatePrompt() {
  const { updateAvailable, promptVisible, updating, applyUpdate, dismissUpdatePrompt } = usePWA();
  const t = useT();
  const [announcementVisible, setAnnouncementVisible] = useState(false);
  const toastRef = useRef<HTMLDivElement | null>(null);
  const laterBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasShownRef = useRef(false);
  const toastId = useId();
  const isOfflineFile = isOfflineFileProtocol();

  const shouldShow = !isOfflineFile && updateAvailable && promptVisible;

  useEffect(() => {
    const el = toastRef.current;
    if (!el || isOfflineFile) return;

    const syncVisibility = () => {
      const hasOpenModal = document.querySelector("dialog:modal") !== null;
      const isOpen = el.matches(":popover-open");

      if (shouldShow && !hasOpenModal) {
        if (!isOpen) {
          previousFocusRef.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          el.showPopover?.();
          wasShownRef.current = true;
          const message = t("offline.update.announcement");
          setAnnouncementVisible(true);
          (document as AriaNotifyDocument).ariaNotify?.(message, { priority: "normal" });
        }
      } else if (isOpen) {
        el.hidePopover?.();
        setAnnouncementVisible(false);
      }
    };

    syncVisibility();

    if (!shouldShow) return;

    const onDialogClose = () => {
      queueMicrotask(syncVisibility);
    };
    document.addEventListener("close", onDialogClose, true);
    return () => {
      document.removeEventListener("close", onDialogClose, true);
    };
  }, [isOfflineFile, shouldShow, t]);

  if (isOfflineFile) {
    return null;
  }

  const handleDismiss = () => {
    const el = toastRef.current;
    const activeEl = document.activeElement;
    const focusInsideToast = el !== null && activeEl instanceof Node && el.contains(activeEl);
    dismissUpdatePrompt();
    if (focusInsideToast && previousFocusRef.current?.isConnected) {
      previousFocusRef.current.focus();
    }
    previousFocusRef.current = null;
  };

  return (
    <div role="region" aria-label={t("offline.update.promptRegionLabel")}>
      <p className="sr-only">{t("offline.update.notificationsLabel")}</p>
      <div aria-live="polite" className="sr-only">
        {announcementVisible ? t("offline.update.announcement") : ""}
      </div>

      <div
        id={toastId}
        ref={toastRef}
        popover="manual"
        aria-label={t("offline.update.toastLabel")}
        className="aha-update-toast"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">{t("offline.update.title")}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
              {t("offline.update.description")}
            </p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-end gap-2">
          <button
            ref={laterBtnRef}
            type="button"
            popoverTarget={toastId}
            popoverTargetAction="hide"
            onClick={handleDismiss}
            className="min-h-8 cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {t("offline.update.later")}
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={applyUpdate}
            className="min-h-8 cursor-pointer rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
          >
            {updating ? t("offline.update.updatingButton") : t("offline.update.updateNow")}
          </button>
        </div>
      </div>
    </div>
  );
}
