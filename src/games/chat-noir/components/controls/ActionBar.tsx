import { Button } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import type { GameStatus } from "../../engine";
import { ShareMenu } from "./ShareMenu";

export interface ActionBarProps {
  cursor: number;
  totalMoves: number;
  status: GameStatus;
  canHint: boolean;
  onUndo: () => void;
  onHint: () => void;
  getShareText: (mode: ShareMode) => string;
}

/**
 * Compact move & share strip directly under the Chat Noir board:
 * Undo & Hint on the left, review status in the center, and desktop Share menu on the right.
 */
export function ActionBar({
  cursor,
  totalMoves,
  status,
  canHint,
  onUndo,
  onHint,
  getShareText,
}: ActionBarProps) {
  const isReviewing = status === "playing" && cursor < totalMoves;

  return (
    <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-secondary shadow-xs">
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          variant="secondary"
          className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
          onClick={onUndo}
          disabled={cursor === 0}
        >
          Undo
        </Button>
        <Button
          variant="secondary"
          className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
          onClick={onHint}
          disabled={!canHint}
          title="Highlight a recommended wall to block Neko"
        >
          Hint
        </Button>
      </div>

      <div className="hidden min-w-0 flex-1 truncate px-2 text-left text-[11px] text-ink-muted sm:block">
        {isReviewing ? `Reviewing step ${cursor}/${totalMoves} · Tap any hex to branch` : null}
      </div>

      <div className="hidden shrink-0 items-center lg:flex">
        <ShareMenu getShareText={getShareText} />
      </div>
    </div>
  );
}
