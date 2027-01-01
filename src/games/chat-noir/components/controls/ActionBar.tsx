import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, GameActionBar } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { announce } from "@/lib/announcer";
import type { ChatNoirMode, CustomBoardPlayability, ForgeTool, GameStatus } from "../../engine";
import { ShareMenu } from "./ShareMenu";

export interface ActionBarProps {
  mode: ChatNoirMode;
  boardIdentity: string;
  cursor: number;
  totalMoves: number;
  status: GameStatus;
  catDist: number;
  wallCount: number;
  playability: CustomBoardPlayability;
  forgeTool: ForgeTool;
  suggestedSaveName: string;
  canHint: boolean;
  showHint?: boolean;
  isAutoTrapping: boolean;
  isGenerating?: boolean;
  onEnterEdit: () => void;
  onExitEdit: () => void;
  onSelectForgeTool: (tool: ForgeTool) => void;
  onPlayFromForge: () => void;
  onClearForge: () => void;
  onSaveCustomBoard: (name: string) => boolean;
  onUndo: () => void;
  onHint: () => void;
  onAutoTrap: () => void;
  onStopAutoTrap: () => void;
  onRetry: () => void;
  getShareText: (mode: ShareMode) => string;
}

/**
 * Compact move, edit, save, auto-trap, and share strip directly under the Chat Noir board.
 */
export function ActionBar({
  mode,
  boardIdentity,
  cursor,
  totalMoves,
  status,
  catDist,
  wallCount,
  playability,
  forgeTool,
  suggestedSaveName,
  canHint,
  showHint = true,
  isAutoTrapping,
  isGenerating = false,
  onEnterEdit,
  onExitEdit,
  onSelectForgeTool,
  onPlayFromForge,
  onClearForge,
  onSaveCustomBoard,
  onUndo,
  onHint,
  onAutoTrap,
  onStopAutoTrap,
  onRetry,
  getShareText,
}: ActionBarProps) {
  const t = useT();
  const isForge = mode === "forge";
  const isReviewing = !isForge && status === "playing" && cursor < totalMoves;

  const [saveOpen, setSaveOpen] = useState(false);
  const [boardName, setBoardName] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimerRef = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (saveOpen) nameInputRef.current?.focus();
  }, [saveOpen]);

  const [prevIdentity, setPrevIdentity] = useState(boardIdentity);
  if (boardIdentity !== prevIdentity) {
    setPrevIdentity(boardIdentity);
    if (saveOpen) setSaveOpen(false);
  }

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current);
      }
    };
  }, []);

  const disabledReason =
    playability.reason === "cat-on-border"
      ? t("game.chatNoir.action.catOnBorder")
      : t("game.chatNoir.action.catTrapped");

  const openSaveForm = () => {
    setBoardName("");
    setSaveOpen(true);
    setJustSaved(false);
  };

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!playability.playable) return;
    if (!onSaveCustomBoard(boardName)) return;
    setSaveOpen(false);
    setJustSaved(true);
    announce(t("game.chatNoir.announce.boardSaved"));
    if (justSavedTimerRef.current !== null) {
      window.clearTimeout(justSavedTimerRef.current);
    }
    justSavedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      justSavedTimerRef.current = null;
    }, 1800);
  };

  return (
    <GameActionBar
      left={
        <>
          <div
            role="group"
            aria-label={t("game.chatNoir.action.modeGroupLabel")}
            className="inline-flex rounded-lg bg-subtle p-0.5"
          >
            <button
              type="button"
              aria-pressed={!isForge}
              onClick={() => {
                if (isForge) {
                  setSaveOpen(false);
                  onExitEdit();
                }
              }}
              className={cn(
                "min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                !isForge ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
              )}
            >
              {t("game.chatNoir.action.play")}
            </button>
            <button
              type="button"
              aria-pressed={isForge}
              title={t("game.chatNoir.action.editTitle")}
              onClick={() => {
                if (!isForge) {
                  setSaveOpen(false);
                  onEnterEdit();
                }
              }}
              className={cn(
                "min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                isForge ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink",
              )}
            >
              {t("game.chatNoir.action.edit")}
            </button>
          </div>

          {!isForge && (
            <>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={onUndo}
                disabled={cursor === 0 || isAutoTrapping}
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
                <>
                  <Button
                    variant="secondary"
                    className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                    onClick={onHint}
                    disabled={!canHint || isAutoTrapping}
                    title={
                      canHint
                        ? t("game.chatNoir.action.hintTitle")
                        : t("game.chatNoir.action.hintDisabledTitle")
                    }
                    aria-keyshortcuts="H"
                  >
                    {t("game.chatNoir.action.hint")}
                  </Button>
                  {isAutoTrapping ? (
                    <Button
                      variant="primary"
                      aria-pressed="true"
                      className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                      onClick={onStopAutoTrap}
                      title={t("game.chatNoir.action.stopAutoTrapTitle")}
                    >
                      {t("game.chatNoir.action.stopAutoTrap")}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                      onClick={onAutoTrap}
                      disabled={status === "win" || isGenerating}
                      title={t("game.chatNoir.action.autoTrapTitle")}
                    >
                      {t("game.chatNoir.action.autoTrap")}
                    </Button>
                  )}
                </>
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
          )}
        </>
      }
      center={
        isForge ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 sm:justify-start sm:border-t-0 sm:border-l sm:border-line sm:pt-0 sm:pl-2.5">
            <div className="flex items-center gap-1.5">
              <div
                role="group"
                aria-label={t("game.chatNoir.action.toolGroupLabel")}
                className="inline-flex rounded-lg bg-subtle p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={forgeTool === "wall"}
                  onClick={() => onSelectForgeTool("wall")}
                  className={cn(
                    "min-h-8 cursor-pointer rounded-md px-2 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                    forgeTool === "wall"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  {t("game.chatNoir.action.toolWalls")}
                </button>
                <button
                  type="button"
                  aria-pressed={forgeTool === "cat"}
                  onClick={() => onSelectForgeTool("cat")}
                  className={cn(
                    "min-h-8 cursor-pointer rounded-md px-2 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                    forgeTool === "cat"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink",
                  )}
                >
                  {t("game.chatNoir.action.toolCat")}
                </button>
              </div>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={wallCount === 0}
                onClick={onClearForge}
              >
                {t("game.chatNoir.action.clear")}
              </Button>
            </div>
            <span
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                playability.playable
                  ? "border-brand-line bg-brand-soft text-brand-ink"
                  : "border-warn-line bg-warn-soft text-warn-ink",
              )}
            >
              {playability.playable
                ? t("game.chatNoir.action.ready", { walls: wallCount, dist: catDist })
                : disabledReason}
            </span>
          </div>
        ) : isReviewing ? (
          <span className="hidden sm:inline">
            {t("game.chatNoir.action.reviewing", { cursor, total: totalMoves })}
          </span>
        ) : null
      }
      right={
        isForge ? (
          <>
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={!playability.playable}
              title={!playability.playable ? disabledReason : undefined}
              onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
            >
              {justSaved ? t("game.chatNoir.action.saved") : t("game.chatNoir.action.save")}
            </Button>
            <Button
              variant="primary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={!playability.playable}
              title={!playability.playable ? disabledReason : undefined}
              onClick={onPlayFromForge}
            >
              {t("game.chatNoir.action.playBoard")}
            </Button>
            <div className="hidden lg:flex">
              <ShareMenu getShareText={getShareText} />
            </div>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={isAutoTrapping}
              onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
              title={t("game.chatNoir.action.saveTitle")}
            >
              {justSaved ? t("game.chatNoir.action.saved") : t("game.chatNoir.action.save")}
            </Button>
            <div className="hidden lg:flex">
              <ShareMenu getShareText={getShareText} />
            </div>
          </>
        )
      }
      footer={
        saveOpen ? (
          <form
            onSubmit={handleSaveSubmit}
            className="flex flex-wrap items-center gap-2 border-t border-line pt-2"
          >
            <input
              ref={nameInputRef}
              type="text"
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
              placeholder={suggestedSaveName}
              aria-label={t("game.chatNoir.action.boardNameLabel")}
              maxLength={48}
              className="min-w-0 flex-1 rounded-lg border border-line bg-subtle px-2.5 py-1 text-xs text-ink focus:border-brand focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!playability.playable}
              className="h-7 px-2.5 py-0 text-xs"
            >
              {t("game.chatNoir.action.saveBoard")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-7 px-2 py-0 text-xs"
              onClick={() => setSaveOpen(false)}
            >
              {t("game.chatNoir.action.cancel")}
            </Button>
          </form>
        ) : undefined
      }
    />
  );
}
