import { useT } from "@/i18n/react";
import { cn } from "@/lib";

export interface MobileBottomBarProps {
  storageAvailable: boolean;
  historyCount: number;
  copied: boolean;
  activeSheet?: "settings" | "history" | null;
  settingsControlsId?: string;
  historyControlsId?: string;
  onShare: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  /** Keep visible on desktop too (used by centered-cabinet layouts without a right sidebar). */
  alwaysVisible?: boolean;
  className?: string;
}

export function MobileBottomBar({
  storageAvailable,
  historyCount,
  copied,
  activeSheet = null,
  settingsControlsId,
  historyControlsId,
  onShare,
  onOpenHistory,
  onOpenSettings,
  alwaysVisible = false,
  className,
}: MobileBottomBarProps) {
  const t = useT();
  const historyActive = activeSheet === "history";
  const settingsActive = activeSheet === "settings";

  return (
    <div
      data-game-slot="bottom-bar"
      className={cn(
        "flex items-center justify-around gap-1 rounded-2xl border border-line bg-surface px-2 py-1.5 shadow-xs",
        !alwaysVisible && "lg:hidden",
        className,
      )}
    >
      <button
        type="button"
        onClick={onShare}
        className="flex min-h-11 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium text-ink-secondary active:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4 w-4 text-ink-muted"
        >
          <path d="M13 4.5a2.5 2.5 0 11.702 1.737L6.97 9.604a2.518 2.518 0 010 .792l6.733 3.367a2.5 2.5 0 11-.671 1.341l-6.733-3.367a2.5 2.5 0 110-3.475l6.733-3.366A2.52 2.52 0 0113 4.5z" />
        </svg>
        <span>{copied ? t("app.share.copied") : t("app.share.share")}</span>
      </button>

      {storageAvailable && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={historyActive}
          aria-controls={historyControlsId}
          onClick={onOpenHistory}
          className={cn(
            "flex min-h-11 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
            historyActive ? "bg-brand-soft text-brand-ink" : "text-ink-secondary active:bg-subtle",
          )}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={cn("h-4 w-4", historyActive ? "text-brand-ink" : "text-ink-muted")}
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 000-1.5h-3.25V5z"
              clipRule="evenodd"
            />
          </svg>
          <span>
            {historyCount > 0
              ? t("app.history.tabWithCount", { count: historyCount })
              : t("app.history.tab")}
          </span>
        </button>
      )}

      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={settingsActive}
        aria-controls={settingsControlsId}
        onClick={onOpenSettings}
        className={cn(
          "flex min-h-11 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          settingsActive ? "bg-brand-soft text-brand-ink" : "text-ink-secondary active:bg-subtle",
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className={cn("h-4 w-4", settingsActive ? "text-brand-ink" : "text-ink-muted")}
        >
          <path
            fillRule="evenodd"
            d="M7.84 1.804A1 1 0 018.82 1h2.36a1 1 0 01.98.804l.331 1.652a6.993 6.993 0 011.929 1.115l1.598-.54a1 1 0 011.186.447l1.18 2.044a1 1 0 01-.205 1.251l-1.267 1.113a7.047 7.047 0 010 2.228l1.267 1.113a1 1 0 01.206 1.25l-1.18 2.045a1 1 0 01-1.187.447l-1.598-.54a6.993 6.993 0 01-1.929 1.115l-.33 1.652a1 1 0 01-.98.804H8.82a1 1 0 01-.98-.804l-.331-1.652a6.993 6.993 0 01-1.929-1.115l-1.598.54a1 1 0 01-1.186-.447l-1.18-2.044a1 1 0 01.205-1.251l1.267-1.114a7.05 7.05 0 010-2.227L1.821 7.773a1 1 0 01-.206-1.25l1.18-2.045a1 1 0 011.187-.447l1.598.54A6.993 6.993 0 017.51 3.456l.33-1.652zM10 13a3 3 0 100-6 3 3 0 000 6z"
            clipRule="evenodd"
          />
        </svg>
        <span>{t("app.settings.label")}</span>
      </button>
    </div>
  );
}
