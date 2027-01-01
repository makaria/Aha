import { useState, type ReactNode } from "react";
import { useShare, type SharePayload } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { Button } from "../primitives/Button";

export interface GameOverBannerAction {
  label: string;
  onClick: () => void;
}

export interface GameOverBannerProps {
  visible: boolean;
  tone: "win" | "lose";
  placement?: "top" | "bottom";
  dismissKey: string;
  title: ReactNode;
  subtitle: ReactNode;
  /** Plain-text win/loss sentence for the persistent live region. */
  announcement?: string;
  getSharePayload: () => string | SharePayload;
  secondaryAction?: GameOverBannerAction;
  extraActions?: GameOverBannerAction[];
  primaryAction: GameOverBannerAction;
}

/**
 * Shared non-centered floating game-over banner anchored at `top-3` or `bottom-3`
 * over the board stage, owning the persistent live region, status text, dismiss button,
 * native Web Share, and primary/secondary CTAs.
 */
export function GameOverBanner({
  visible,
  tone,
  placement = "bottom",
  dismissKey,
  title,
  subtitle,
  announcement,
  getSharePayload,
  secondaryAction,
  extraActions,
  primaryAction,
}: GameOverBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const shareState = useShare<"summary">(getSharePayload, { preferNativeShare: true });
  const t = useT();

  if (!visible && dismissedKey !== null) {
    setDismissedKey(null);
  }

  const isWin = tone === "win";
  const showBanner = visible && dismissedKey !== dismissKey;

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {showBanner ? (announcement ?? "") : ""}
      </div>
      {showBanner && (
        <div
          data-game-over-banner=""
          className={cn(
            "absolute inset-x-3 z-20 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2.5 rounded-2xl border py-3 pr-10 pl-4 text-xs shadow-lg backdrop-blur-md",
            placement === "top" ? "top-3" : "bottom-3",
            isWin
              ? "border-brand-line bg-brand-soft/95 text-ink"
              : "border-warn-line bg-warn-soft/95 text-warn-ink",
          )}
        >
          <div className="pr-2">
            <div className={cn("text-sm font-bold", isWin && "text-brand-ink")}>{title}</div>
            <p className="text-[11px]">{subtitle}</p>
          </div>
          <div
            role="group"
            aria-label={t("app.gameOver.actionsLabel")}
            data-game-over-actions=""
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => setDismissedKey(dismissKey)}
              aria-label={t("app.gameOver.dismissLabel")}
              className="absolute top-1.5 right-1.5 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-xs opacity-80 hover:bg-black/5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-7 sm:min-w-7"
            >
              ✕
            </button>

            {extraActions?.map((action) => (
              <Button
                key={action.label}
                variant="secondary"
                className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
                onClick={action.onClick}
              >
                {action.label}
              </Button>
            ))}
            {secondaryAction && (
              <Button
                variant="secondary"
                className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
                onClick={secondaryAction.onClick}
              >
                {secondaryAction.label}
              </Button>
            )}
            <Button
              variant="secondary"
              className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
              onClick={() => void shareState.share("summary")}
            >
              <span className="inline-grid items-center justify-items-center">
                <span className="invisible col-start-1 row-start-1">{t("app.share.copied")}</span>
                <span className="col-start-1 row-start-1">
                  {shareState.copiedMode === "summary"
                    ? t("app.share.copied")
                    : t("app.share.share")}
                </span>
              </span>
            </Button>
            <Button
              variant="primary"
              className="min-h-9 px-3 py-1.5 text-xs sm:min-h-0"
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
