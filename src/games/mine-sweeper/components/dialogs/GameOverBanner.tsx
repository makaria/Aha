import { useState } from "react";
import { Button } from "@/components";
import { useShare, type SharePayload } from "@/hooks/useShare";
import { cn } from "@/lib";
import {
  computeEfficiencyPct,
  computeThreeBvPerSec,
  formatExactTime,
  type MineSweeperState,
} from "../../engine";

interface GameOverBannerProps {
  state: MineSweeperState;
  onRetry: () => void;
  onNewGame: () => void;
  getSharePayload: () => SharePayload;
}

export function GameOverBanner({
  state,
  onRetry,
  onNewGame,
  getSharePayload,
}: GameOverBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const shareState = useShare<"summary">(getSharePayload, { preferNativeShare: true });
  const bannerKey = `${state.seed}:${state.rows}x${state.cols}:${state.minesCount}:${state.cursor}:${state.status}`;

  if (state.status !== "win" && state.status !== "lose") {
    if (dismissedKey !== null) setDismissedKey(null);
    return null;
  }

  if (dismissedKey === bannerKey) return null;

  const isWin = state.status === "win";
  const placeAtTop =
    !isWin &&
    state.explodedIdx >= 0 &&
    Math.floor(state.explodedIdx / state.cols) >= state.rows / 2;

  return (
    <div
      role="status"
      className={cn(
        "absolute inset-x-3 z-20 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2.5 rounded-2xl border py-3 pr-10 pl-4 text-xs shadow-lg backdrop-blur-md",
        placeAtTop ? "top-3" : "bottom-3",
        isWin
          ? "border-brand-line bg-brand-soft/95 text-ink"
          : "border-warn-line bg-warn-soft/95 text-warn-ink",
      )}
    >
      <button
        type="button"
        onClick={() => setDismissedKey(bannerKey)}
        aria-label="Dismiss banner"
        className="absolute top-1.5 right-1.5 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-xs opacity-60 hover:bg-black/5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-7 sm:min-w-7"
      >
        ✕
      </button>

      <div className="pr-2">
        <div className={cn("text-sm font-bold", isWin && "text-brand-ink")}>
          {isWin ? `Board Cleared in ${formatExactTime(state.elapsedMs)}!` : "Boom! Mine detonated"}
        </div>
        <p className="text-[11px] opacity-85">
          {isWin
            ? `3BV ${state.threeBv} · ${computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2)}/s · ${computeEfficiencyPct(state.threeBv, state.clicks)}% efficiency`
            : (state.lossDiagnosis?.summary ?? "Hit a mine — retry the same board or start fresh.")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!isWin && (
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
            onClick={onRetry}
          >
            Retry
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
          onClick={onNewGame}
        >
          New Game
        </Button>
      </div>
    </div>
  );
}
