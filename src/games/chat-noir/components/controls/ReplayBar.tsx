import { Button, ReplayBar as SharedReplayBar } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { ShareMenu } from "./ShareMenu";

export interface ReplayBarProps {
  cursor: number;
  totalMoves: number;
  replayKey: string;
  canHint: boolean;
  onUndo: () => void;
  onHint: () => void;
  onSeekStep: (step: number) => void;
  getShareText: (mode: ShareMode) => string;
}

/**
 * Unified move & timeline bar directly under the board:
 * Undo (and optional Hint) on the left, Replay scrubber in the center, and desktop Share menu on the right.
 */
export function ReplayBar({
  cursor,
  totalMoves,
  replayKey,
  canHint,
  onUndo,
  onHint,
  onSeekStep,
  getShareText,
}: ReplayBarProps) {
  return (
    <SharedReplayBar
      cursor={cursor}
      totalMoves={totalMoves}
      replayKey={replayKey}
      stepIntervalMs={320}
      accentClassName="accent-emerald-600"
      counterMinWidthClassName="min-w-[34px]"
      onSeekStep={onSeekStep}
      className="flex-wrap justify-between gap-2 sm:flex-nowrap"
      leftSlot={
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={onUndo}
            disabled={cursor === 0}
          >
            Undo
          </Button>
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={onHint}
            disabled={!canHint}
            title="Highlight a recommended wall to block Neko"
          >
            Hint
          </Button>
        </div>
      }
      rightSlot={
        <div className="hidden shrink-0 items-center lg:flex">
          <span className="mr-1.5 h-4 w-px bg-line" aria-hidden="true" />
          <ShareMenu getShareText={getShareText} />
        </div>
      }
    />
  );
}
