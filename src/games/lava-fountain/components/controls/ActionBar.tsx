import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components";
import { useShare } from "@/hooks/useShare";
import { cn } from "@/lib";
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
  onEnterEdit: () => void;
  onExitEdit: () => void;
  onPlayFromForge: () => void;
  onSaveForgedBoard: (name: string) => void;
  onReset: () => void;
  onUndo: () => void;
  onRedo: () => void;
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
  onEnterEdit,
  onExitEdit,
  onPlayFromForge,
  onSaveForgedBoard,
  onReset,
  onUndo,
  onRedo,
  onCycleOptimalHint,
  getShareSummary,
}: ActionBarProps) {
  const isForge = state.mode === "forge";
  const [saveOpen, setSaveOpen] = useState(false);
  const [boardName, setBoardName] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimerRef = useRef<number | null>(null);
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });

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
      ? `Hint ${(hintSolutionIndex % optimalCount) + 1}/${optimalCount}`
      : "Hint";
  const canSaveForge = !solving && Boolean(solverResult?.solvable) && litCount > 0;
  const canSavePlay =
    state.status === "won" ? state.initialBoard.some((cell) => cell === 1) : litCount > 0;
  const canSave = isForge ? canSaveForge : canSavePlay;

  const openSaveForm = () => {
    setBoardName(suggestedSaveName);
    setSaveOpen(true);
    setJustSaved(false);
  };

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSaveForgedBoard(boardName);
    setSaveOpen(false);
    setJustSaved(true);
    if (justSavedTimerRef.current !== null) {
      window.clearTimeout(justSavedTimerRef.current);
    }
    justSavedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      justSavedTimerRef.current = null;
    }, 1800);
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Play/Forge controls & Undo/Redo/Retry */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Board mode"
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
              Play
            </button>
            <button
              type="button"
              aria-pressed={isForge}
              title="Forge current board"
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
              Forge
            </button>
          </div>

          {isForge ? (
            <>
              <Button
                variant="primary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={!canSaveForge}
                onClick={onPlayFromForge}
              >
                Play Board
              </Button>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={!canSaveForge}
                onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
              >
                {justSaved ? "Saved!" : "Save"}
              </Button>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={onReset}
              >
                Clear All
              </Button>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  solving
                    ? "border-line bg-subtle text-ink-muted"
                    : solverResult?.solvable
                      ? "border-brand-line bg-brand-soft text-brand-ink"
                      : "border-warn-line bg-warn-soft text-warn-ink",
                )}
              >
                {solving
                  ? "Checking..."
                  : solverResult?.solvable
                    ? `Solvable (${solverResult.optimalMoves}m)`
                    : "Unsolvable"}
              </span>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={state.cursor === 0 || state.status === "won"}
                onClick={onUndo}
                title="Undo last move (Shortcut: Z)"
              >
                Undo
              </Button>
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={state.cursor >= state.moves.length}
                onClick={onRedo}
                title="Redo move (Shortcut: Y)"
              >
                Redo
              </Button>
              {state.moves.length > 0 && (
                <Button
                  variant="secondary"
                  className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                  onClick={onReset}
                  title="Restart same puzzle (Shortcut: R)"
                >
                  Retry
                </Button>
              )}
            </>
          )}
        </div>

        {/* Right: Hints, Save (Play mode) & Share */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!isForge && (
            <>
              {state.status !== "won" && (
                <Button
                  variant={hintMode === "optimal" ? "primary" : "secondary"}
                  className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                  onClick={onCycleOptimalHint}
                  title="Cycle optimal GF(2) solutions (Shortcut: H)"
                >
                  {optimalLabel}
                </Button>
              )}
              <Button
                variant="secondary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                disabled={!canSavePlay}
                onClick={() => (saveOpen ? setSaveOpen(false) : openSaveForm())}
                title="Save current board to Forged Boards"
              >
                {justSaved ? "Saved!" : "Save"}
              </Button>
            </>
          )}

          <div className="hidden lg:block">
            <Button
              variant="ghost"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={() => void shareState.share("summary")}
            >
              <span className="inline-grid items-center justify-items-center">
                <span className="invisible col-start-1 row-start-1">Copied!</span>
                <span className="col-start-1 row-start-1">
                  {shareState.copiedMode === "summary" ? "Copied!" : "Share"}
                </span>
              </span>
            </Button>
          </div>
        </div>
      </div>

      {saveOpen && (
        <form
          onSubmit={handleSaveSubmit}
          className="flex flex-wrap items-center gap-2 border-t border-line pt-2"
        >
          <input
            type="text"
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
            placeholder="Board name..."
            aria-label="Forged board name"
            maxLength={48}
            className="min-w-0 flex-1 rounded-lg border border-line bg-subtle px-2.5 py-1 text-xs text-ink focus:border-brand focus:outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!canSave}
            className="h-7 px-2.5 py-0 text-xs"
          >
            Save Board
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-7 px-2 py-0 text-xs"
            onClick={() => setSaveOpen(false)}
          >
            Cancel
          </Button>
        </form>
      )}
    </div>
  );
}
