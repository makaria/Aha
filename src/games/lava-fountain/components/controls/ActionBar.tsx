import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, GameActionBar } from "@/components";
import { useShare } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { announce } from "@/lib/announcer";
import type { LavaFountainState, SolverResult } from "../../engine";
import type { HintOverlayMode } from "../../hooks/useLavaFountainSession";

export interface ActionBarProps {
  state: LavaFountainState;
  litCount: number;
  hintMode: HintOverlayMode;
  hintSolutionIndex: number;
  solverResult: SolverResult | null;
  solving: boolean;
  suggestedSaveName: string;
  showHint?: boolean;
  onEnterEdit: () => void;
  onExitEdit: () => void;
  onPlayFromForge: () => void;
  onSaveForgedBoard: (name: string) => void;
  onReset: () => void;
  onCycleOptimalHint: () => void;
  getShareSummary: () => string;
}

export function ActionBar({
  state,
  litCount,
  hintMode,
  hintSolutionIndex,
  solverResult,
  solving,
  suggestedSaveName,
  showHint = true,
  onEnterEdit,
  onExitEdit,
  onPlayFromForge,
  onSaveForgedBoard,
  onReset,
  onCycleOptimalHint,
  getShareSummary,
}: ActionBarProps) {
  const t = useT();
  const isForge = state.mode === "forge";
  const [saveOpen, setSaveOpen] = useState(false);
  const [boardName, setBoardName] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimerRef = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });

  useEffect(() => {
    if (saveOpen) nameInputRef.current?.focus();
  }, [saveOpen]);

  const boardIdentity = `${state.mode}:${state.seed}:${state.campaignId ?? ""}:${state.dailyDate ?? ""}`;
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

  const optimalCount = solverResult?.optimalSolutions.length ?? 0;
  const optimalLabel =
    hintMode === "optimal" && optimalCount > 0
      ? t("game.lavaFountain.action.hintCounter", {
          index: (hintSolutionIndex % optimalCount) + 1,
          total: optimalCount,
        })
      : t("game.lavaFountain.action.hint");
  const canSaveForge = !solving && Boolean(solverResult?.solvable) && litCount > 0;
  const canSavePlay =
    state.status === "won" ? state.initialBoard.some((cell) => cell === 1) : litCount > 0;
  const canSave = isForge ? canSaveForge : canSavePlay;
  const forgeDisabledReason = solving
    ? t("game.lavaFountain.action.waitSolvability")
    : !solverResult?.solvable
      ? t("game.lavaFountain.action.unsolvableReason")
      : t("game.lavaFountain.action.addFireReason");
  const playSaveDisabledReason = t("game.lavaFountain.action.nothingToSave");

  const openSaveForm = () => {
    // Keep the localized suggestion out of the field so an untouched form saves an unnamed board
    // whose default name is derived from the active locale at display time.
    setBoardName("");
    setSaveOpen(true);
    setJustSaved(false);
  };

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSaveForgedBoard(boardName);
    setSaveOpen(false);
    setJustSaved(true);
    announce(t("game.lavaFountain.announce.boardSaved"));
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
            aria-label={t("game.lavaFountain.action.modeGroupLabel")}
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
              {t("game.lavaFountain.action.play")}
            </button>
            <button
              type="button"
              aria-pressed={isForge}
              title={t("game.lavaFountain.action.forgeTitle")}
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
              {t("game.lavaFountain.action.forge")}
            </button>
          </div>

          {!isForge && state.moves.length > 0 && (
            <Button
              variant="primary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onReset}
              title={t("game.lavaFountain.action.retryTitle")}
              aria-keyshortcuts="R"
            >
              {t("game.lavaFountain.action.retry")}
            </Button>
          )}
        </>
      }
      center={
        isForge ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 sm:justify-start sm:border-t-0 sm:border-l sm:border-line sm:pt-0 sm:pl-2.5">
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={onReset}
            >
              {t("game.lavaFountain.action.clearAll")}
            </Button>
            <span
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                solving
                  ? "border-line bg-subtle text-ink-muted"
                  : solverResult?.solvable
                    ? "border-brand-line bg-brand-soft text-brand-ink"
                    : "border-warn-line bg-warn-soft text-warn-ink",
              )}
            >
              {solving
                ? t("game.lavaFountain.action.checking")
                : solverResult?.solvable
                  ? t("game.lavaFountain.action.solvable", {
                      moves: solverResult.optimalMoves,
                    })
                  : t("game.lavaFountain.action.unsolvable")}
            </span>
          </div>
        ) : undefined
      }
      right={
        isForge ? (
          <>
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={!canSaveForge}
              title={!canSaveForge ? forgeDisabledReason : undefined}
              onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
            >
              {justSaved ? t("game.lavaFountain.action.saved") : t("game.lavaFountain.action.save")}
            </Button>
            <Button
              variant="primary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={!canSaveForge}
              title={!canSaveForge ? forgeDisabledReason : undefined}
              onClick={onPlayFromForge}
            >
              {t("game.lavaFountain.action.playBoard")}
            </Button>
            <div className="hidden lg:block">
              <Button
                variant="ghost"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={() => void shareState.share("summary")}
              >
                <span className="inline-grid items-center justify-items-center">
                  <span className="invisible col-start-1 row-start-1">{t("app.share.copied")}</span>
                  <span className="col-start-1 row-start-1">
                    {shareState.copiedMode === "summary"
                      ? t("app.share.copied")
                      : t("app.share.share")}
                  </span>
                </span>
              </Button>
            </div>
          </>
        ) : (
          <>
            {showHint && state.status !== "won" && (
              <Button
                variant={hintMode === "optimal" ? "primary" : "secondary"}
                aria-pressed={hintMode === "optimal"}
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={onCycleOptimalHint}
                title={t("game.lavaFountain.action.hintTitle")}
                aria-keyshortcuts="H"
              >
                {optimalLabel}
              </Button>
            )}
            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              disabled={!canSavePlay}
              onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
              title={canSavePlay ? t("game.lavaFountain.action.saveTitle") : playSaveDisabledReason}
            >
              {justSaved ? t("game.lavaFountain.action.saved") : t("game.lavaFountain.action.save")}
            </Button>

            <div className="hidden lg:block">
              <Button
                variant="ghost"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={() => void shareState.share("summary")}
              >
                <span className="inline-grid items-center justify-items-center">
                  <span className="invisible col-start-1 row-start-1">{t("app.share.copied")}</span>
                  <span className="col-start-1 row-start-1">
                    {shareState.copiedMode === "summary"
                      ? t("app.share.copied")
                      : t("app.share.share")}
                  </span>
                </span>
              </Button>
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
              aria-label={t("game.lavaFountain.action.boardNameLabel")}
              maxLength={48}
              className="min-w-0 flex-1 rounded-lg border border-line bg-subtle px-2.5 py-1 text-xs text-ink focus:border-brand focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!canSave}
              className="h-7 px-2.5 py-0 text-xs"
            >
              {t("game.lavaFountain.action.saveBoard")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-7 px-2 py-0 text-xs"
              onClick={() => setSaveOpen(false)}
            >
              {t("game.lavaFountain.action.cancel")}
            </Button>
          </form>
        ) : undefined
      }
    />
  );
}
