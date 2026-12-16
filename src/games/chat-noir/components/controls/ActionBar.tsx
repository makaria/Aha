import { Button, GameActionBar } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import type { GameStatus } from "../../engine";
import { ShareMenu } from "./ShareMenu";

export interface ActionBarProps {
  cursor: number;
  totalMoves: number;
  status: GameStatus;
  canHint: boolean;
  showHint?: boolean;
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
  showHint = true,
  onUndo,
  onHint,
  getShareText,
}: ActionBarProps) {
  const isReviewing = status === "playing" && cursor < totalMoves;

  return (
    <GameActionBar
      left={
        <>
          <Button
            variant="secondary"
            className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={onUndo}
            disabled={cursor === 0}
            title={cursor === 0 ? "Nothing to undo yet" : "Undo last wall (Shortcut: U or Z)"}
            aria-keyshortcuts="U Z"
          >
            Undo
          </Button>
          {showHint && (
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onHint}
              disabled={!canHint}
              title={
                canHint
                  ? "Highlight a recommended wall to block Neko (Shortcut: H)"
                  : "Hint unavailable once the game is over"
              }
              aria-keyshortcuts="H"
            >
              Hint
            </Button>
          )}
        </>
      }
      center={
        isReviewing ? (
          <span className="hidden sm:inline">
            Reviewing step {cursor}/{totalMoves} · Tap any hex to branch
          </span>
        ) : null
      }
      right={
        <div className="hidden lg:flex">
          <ShareMenu getShareText={getShareText} />
        </div>
      }
    />
  );
}
