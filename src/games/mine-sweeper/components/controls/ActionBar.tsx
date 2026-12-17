import { Button, GameActionBar } from "@/components";
import { useMessage, useT } from "@/i18n/react";
import { cn } from "@/lib";
import {
  computeEfficiencyPct,
  computeThreeBvPerSec,
  formatActionLabel,
  formatExactTime,
  type InteractionMode,
  type MineSweeperState,
  type SolverHint,
} from "../../engine";

export interface ActionBarProps {
  state: MineSweeperState;
  mode: InteractionMode;
  activeHint: SolverHint | null;
  showReplayAction: boolean;
  isReviewing: boolean;
  showHint?: boolean;
  onChangeMode: (mode: InteractionMode) => void;
  onRequestHint: () => void;
  onRetry: () => void;
}

/**
 * Compact play & result strip directly under the Mine Sweeper cabinet:
 * Reveal/Flag toggle + Hint on the left, live status/stats in the center, Retry on loss.
 */
export function ActionBar({
  state,
  mode,
  activeHint,
  showReplayAction,
  isReviewing,
  showHint = true,
  onChangeMode,
  onRequestHint,
  onRetry,
}: ActionBarProps) {
  const t = useT();
  const isWin = state.status === "win";
  const isLose = state.status === "lose";
  const hintText = useMessage(activeHint?.reason);
  const lossSummaryText = useMessage(state.lossDiagnosis?.summary);
  const lastActionLabel = state.lastAction
    ? formatActionLabel(state.lastAction, state.cols, t)
    : "";

  return (
    <GameActionBar
      left={
        <>
          <div
            role="group"
            aria-label={t("game.mineSweeper.action.modeGroupLabel")}
            className="inline-flex rounded-lg bg-subtle p-0.5"
          >
            <button
              type="button"
              aria-pressed={mode === "reveal"}
              title={t("game.mineSweeper.action.revealTitle")}
              onClick={() => onChangeMode("reveal")}
              className={cn(
                "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                mode === "reveal"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {t("game.mineSweeper.action.reveal")}
            </button>
            <button
              type="button"
              aria-pressed={mode === "flag"}
              title={t("game.mineSweeper.action.flagTitle")}
              onClick={() => onChangeMode("flag")}
              className={cn(
                "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                mode === "flag" ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
              )}
            >
              {t("game.mineSweeper.action.flag")}
            </button>
          </div>

          {showHint && (
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onRequestHint}
              disabled={isWin || isLose}
              aria-keyshortcuts="H"
              title={
                isWin || isLose
                  ? t("game.mineSweeper.action.hintDisabledTitle")
                  : t("game.mineSweeper.action.hintTitle")
              }
            >
              {t("game.mineSweeper.action.hint")}
            </Button>
          )}
        </>
      }
      center={
        <>
          {isWin && (
            <span className="font-semibold text-brand-ink">
              {t("game.mineSweeper.action.clearedStats", {
                time: formatExactTime(state.elapsedMs),
                threeBv: state.threeBv,
                bvps: computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2),
                efficiency: computeEfficiencyPct(state.threeBv, state.clicks),
              })}
            </span>
          )}
          {isLose && (
            <span className="font-medium text-warn-ink">
              {state.lossDiagnosis ? lossSummaryText : t("game.mineSweeper.status.mineDetonated")}
            </span>
          )}
          {!isWin && !isLose && activeHint && (
            <span className="font-medium text-ink">{hintText}</span>
          )}
          {!isWin && !isLose && !activeHint && showReplayAction && (
            <span className="font-medium text-ink">
              {state.lastAction
                ? t(
                    isReviewing
                      ? "game.mineSweeper.action.reviewStepBranch"
                      : "game.mineSweeper.action.reviewStep",
                    {
                      cursor: state.cursor,
                      total: state.moves.length,
                      action: lastActionLabel,
                    },
                  )
                : t("game.mineSweeper.action.replayReady", { total: state.moves.length })}
            </span>
          )}
          {!isWin && !isLose && !activeHint && !showReplayAction && (
            <span className="text-ink-muted">
              {mode === "flag"
                ? t("game.mineSweeper.action.flagModeHint")
                : t("game.mineSweeper.action.revealModeHint")}
            </span>
          )}
        </>
      }
      right={
        isLose ? (
          <Button
            variant="primary"
            className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={onRetry}
          >
            {t("game.mineSweeper.action.retry")}
          </Button>
        ) : undefined
      }
    />
  );
}
