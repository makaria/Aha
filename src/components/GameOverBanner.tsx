import { useState } from "react";
import { useShare } from "@/hooks/useShare";
import { cn } from "@/lib";
import { Button } from "./Button";
import type { GameOverBannerProps } from "./GameOverBanner.types";

/**
 * Shared non-centered floating game-over banner anchored at `top-3` or `bottom-3`
 * over the board stage, with dismiss, native Web Share, and primary/secondary CTAs.
 */
export function GameOverBanner({
  visible,
  tone,
  placement = "bottom",
  dismissKey,
  title,
  subtitle,
  getSharePayload,
  secondaryAction,
  primaryAction,
}: GameOverBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const shareState = useShare<"summary">(getSharePayload, { preferNativeShare: true });

  if (!visible) {
    if (dismissedKey !== null) setDismissedKey(null);
    return null;
  }

  if (dismissedKey === dismissKey) return null;

  const isWin = tone === "win";

  return (
    <div
      role="status"
      className={cn(
        "absolute inset-x-3 z-20 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2.5 rounded-2xl border py-3 pr-10 pl-4 text-xs shadow-lg backdrop-blur-md",
        placement === "top" ? "top-3" : "bottom-3",
        isWin
          ? "border-brand-line bg-brand-soft/95 text-ink"
          : "border-warn-line bg-warn-soft/95 text-warn-ink",
      )}
    >
      <button
        type="button"
        onClick={() => setDismissedKey(dismissKey)}
        aria-label="Dismiss banner"
        className="absolute top-1.5 right-1.5 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-xs opacity-60 hover:bg-black/5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-7 sm:min-w-7"
      >
        ✕
      </button>

      <div className="pr-2">
        <div className={cn("text-sm font-bold", isWin && "text-brand-ink")}>{title}</div>
        <p className="text-[11px] opacity-85">{subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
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
            <span className="invisible col-start-1 row-start-1">Copied!</span>
            <span className="col-start-1 row-start-1">
              {shareState.copiedMode === "summary" ? "Copied!" : "Share"}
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
  );
}
