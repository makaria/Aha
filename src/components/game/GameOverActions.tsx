import { useShare } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
import { Button } from "../primitives/Button";
import type { GameOverActionsProps } from "./GameOverActions.types";

/**
 * Interactive controls for the game-over banner (dismiss, Retry, Share, primary CTA),
 * kept separate from the status presentation and wrapped in a labelled group.
 */
export function GameOverActions({
  onDismiss,
  getSharePayload,
  secondaryAction,
  primaryAction,
}: GameOverActionsProps) {
  const shareState = useShare<"summary">(getSharePayload, { preferNativeShare: true });
  const t = useT();

  return (
    <div
      role="group"
      aria-label={t("app.gameOver.actionsLabel")}
      data-game-over-actions=""
      className="flex flex-wrap items-center gap-1.5"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("app.gameOver.dismissLabel")}
        className="absolute top-1.5 right-1.5 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-xs opacity-80 hover:bg-black/5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-7 sm:min-w-7"
      >
        ✕
      </button>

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
            {shareState.copiedMode === "summary" ? t("app.share.copied") : t("app.share.share")}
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
  );
}
