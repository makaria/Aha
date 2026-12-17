import { Button, GameActionBar } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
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
  onRetry: () => void;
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
  onRetry,
  getShareText,
}: ActionBarProps) {
  const t = useT();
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
            title={
              cursor === 0
                ? t("game.chatNoir.action.undoEmptyTitle")
                : t("game.chatNoir.action.undoTitle")
            }
            aria-keyshortcuts="U Z"
          >
            {t("game.chatNoir.action.undo")}
          </Button>
          {showHint && (
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onHint}
              disabled={!canHint}
              title={
                canHint
                  ? t("game.chatNoir.action.hintTitle")
                  : t("game.chatNoir.action.hintDisabledTitle")
              }
              aria-keyshortcuts="H"
            >
              {t("game.chatNoir.action.hint")}
            </Button>
          )}
          {totalMoves > 0 && (
            <Button
              variant="primary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onRetry}
              title={t("game.chatNoir.action.retryTitle")}
            >
              {t("game.chatNoir.action.retry")}
            </Button>
          )}
        </>
      }
      center={
        isReviewing ? (
          <span className="hidden sm:inline">
            {t("game.chatNoir.action.reviewing", { cursor, total: totalMoves })}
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
