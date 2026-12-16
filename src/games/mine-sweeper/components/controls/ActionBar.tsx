import { Button, GameActionBar } from "@/components";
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
  const isWin = state.status === "win";
  const isLose = state.status === "lose";

  return (
    <GameActionBar
      left={
        <>
          <div
            role="group"
            aria-label="Tap action mode"
            className="inline-flex rounded-lg bg-subtle p-0.5"
          >
            <button
              type="button"
              aria-pressed={mode === "reveal"}
              title="Tap a tile to uncover it (Shortcut: F to switch)"
              onClick={() => onChangeMode("reveal")}
              className={cn(
                "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                mode === "reveal"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              Reveal
            </button>
            <button
              type="button"
              aria-pressed={mode === "flag"}
              title="Tap a tile to place or remove a mine flag (Shortcut: F to switch)"
              onClick={() => onChangeMode("flag")}
              className={cn(
                "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                mode === "flag" ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
              )}
            >
              Flag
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
                  ? "Hint unavailable after the game ends"
                  : "Highlight a logically deduced move (Shortcut: H)"
              }
            >
              Hint
            </Button>
          )}
        </>
      }
      center={
        <>
          {isWin && (
            <span className="font-semibold text-brand-ink">
              Cleared in {formatExactTime(state.elapsedMs)} · 3BV {state.threeBv} ·{" "}
              {computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2)}/s ·{" "}
              {computeEfficiencyPct(state.threeBv, state.clicks)}% eff
            </span>
          )}
          {isLose && (
            <span className="font-medium text-warn-ink">
              {state.lossDiagnosis?.summary ?? "Mine detonated."}
            </span>
          )}
          {!isWin && !isLose && activeHint && (
            <span className="font-medium text-ink">{activeHint.reason}</span>
          )}
          {!isWin && !isLose && !activeHint && showReplayAction && (
            <span className="font-medium text-ink">
              {state.lastAction
                ? `Step ${state.cursor}/${state.moves.length} · ${formatActionLabel(state.lastAction, state.cols)}${isReviewing ? " · Tap any tile to branch" : ""}`
                : `Replay ready (0/${state.moves.length}) · Press Play or step forward`}
            </span>
          )}
          {!isWin && !isLose && !activeHint && !showReplayAction && (
            <span className="text-ink-muted">
              {mode === "flag"
                ? "Flag mode: tap any covered tile to place or remove a flag (F to switch)"
                : "Reveal mode: tap to uncover · Right-click or long-press to flag · Click number to chord"}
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
            Retry
          </Button>
        ) : undefined
      }
    />
  );
}
