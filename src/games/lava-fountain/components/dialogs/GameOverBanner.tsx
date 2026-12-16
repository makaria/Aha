import { useState } from "react";
import { Button } from "@/components";
import { useShare } from "@/hooks/useShare";
import { CAMPAIGN_LEVELS, findCampaignLevel, type LavaFountainState } from "../../engine";

export interface GameOverBannerProps {
  state: LavaFountainState;
  onNewGame: () => void;
  onNextTrial: (levelId: string) => void;
  getShareSummary: () => string;
}

export function GameOverBanner({
  state,
  onNewGame,
  onNextTrial,
  getShareSummary,
}: GameOverBannerProps) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });
  const bannerKey = `${state.mode}:${state.seed}:${state.campaignId ?? ""}:${state.finishedAt ?? 0}`;

  if (state.status !== "won" || state.mode === "forge" || dismissedKey === bannerKey) return null;

  const activeLevel = state.campaignId ? findCampaignLevel(state.campaignId) : undefined;
  const nextCampaignLevel = activeLevel
    ? CAMPAIGN_LEVELS[
        (CAMPAIGN_LEVELS.findIndex((l) => l.id === activeLevel.id) + 1) % CAMPAIGN_LEVELS.length
      ]
    : undefined;
  const isOptimal = state.parMoves !== null && state.cursor <= state.parMoves;

  return (
    <div
      role="status"
      className="absolute inset-x-3 bottom-3 z-20 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand-line bg-brand-soft/95 py-3 pr-10 pl-4 text-xs text-ink shadow-lg backdrop-blur-md"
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
        <div className="text-sm font-bold text-brand-ink">
          Totems Calmed! {isOptimal ? "Optimal Par!" : ""}
        </div>
        <p className="text-[11px] opacity-85">
          Solved in <strong>{state.cursor}</strong> moves
          {state.parMoves !== null ? ` (Par ${state.parMoves})` : ""} ·{" "}
          {(state.elapsedMs / 1000).toFixed(1)}s
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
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
        {state.mode === "campaign" && nextCampaignLevel ? (
          <Button
            variant="primary"
            className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
            onClick={() => onNextTrial(nextCampaignLevel.id)}
          >
            Next Trial
          </Button>
        ) : (
          <Button
            variant="primary"
            className="min-h-9 px-2.5 py-1.5 text-xs sm:min-h-0"
            onClick={onNewGame}
          >
            New Game
          </Button>
        )}
      </div>
    </div>
  );
}
