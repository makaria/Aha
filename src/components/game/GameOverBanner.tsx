import { useState } from "react";
import { cn } from "@/lib";
import { GameOverActions } from "./GameOverActions";
import type { GameOverBannerProps } from "./GameOverBanner.types";
import { GameOverStatus } from "./GameOverStatus";

/**
 * Shared non-centered floating game-over banner anchored at `top-3` or `bottom-3`
 * over the board stage. Composes `GameOverStatus` (text + persistent live region) and
 * `GameOverActions` (dismiss, native Web Share, primary/secondary CTAs).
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
  primaryAction,
}: GameOverBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (!visible && dismissedKey !== null) {
    setDismissedKey(null);
  }

  const isWin = tone === "win";
  const showBanner = visible && dismissedKey !== dismissKey;

  return (
    <>
      <GameOverStatus tone={tone} announcement={announcement} visible={showBanner} liveOnly />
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
          <GameOverStatus tone={tone} title={title} subtitle={subtitle} visible />
          <GameOverActions
            onDismiss={() => setDismissedKey(dismissKey)}
            getSharePayload={getSharePayload}
            secondaryAction={secondaryAction}
            primaryAction={primaryAction}
          />
        </div>
      )}
    </>
  );
}
