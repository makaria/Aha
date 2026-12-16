import { useId } from "react";
import type { GameStatus, SolverResult, TotemBoardConfig } from "../../engine";
import type { HintOverlayMode } from "../../hooks/useLavaFountainSession";

export interface TotemMindPanelProps {
  config: TotemBoardConfig;
  status: GameStatus;
  solverResult: SolverResult | null;
  solving: boolean;
  hintMode: HintOverlayMode;
  onSelectHintMode: (mode: HintOverlayMode) => void;
}

export function TotemMindPanel({
  config,
  status,
  solverResult,
  solving,
  hintMode,
  onSelectHintMode,
}: TotemMindPanelProps) {
  const total = config.rows * config.cols;
  const disabledReasonId = useId();

  return (
    <aside
      aria-label="Totem Mind GF(2) Inspector"
      className="w-full rounded-2xl border border-line bg-surface p-4 text-xs shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Totem Mind · GF(2) Inspector</h2>
          <p className="text-ink-muted">
            Linear algebra over &#x1D53D;&#x2082; ({config.rows}×{config.cols} = {total} variables)
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={status === "won"}
            aria-pressed={hintMode === "optimal"}
            aria-describedby={status === "won" ? disabledReasonId : undefined}
            onClick={() => onSelectHintMode(hintMode === "optimal" ? "off" : "optimal")}
            className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 ${
              hintMode === "optimal"
                ? "bg-brand text-white"
                : "border border-line bg-subtle text-ink-secondary hover:text-ink"
            }`}
          >
            Optimal GF(2)
          </button>
          {status === "won" && (
            <span id={disabledReasonId} className="sr-only">
              Unavailable because the puzzle is already solved.
            </span>
          )}
        </div>
      </div>

      {solving ? (
        <p role="status" className="mt-3 text-ink-muted">
          Solving over GF(2)...
        </p>
      ) : solverResult ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">Status</div>
            <div className="mt-0.5 font-semibold text-ink">
              {solverResult.solvable ? "Solvable" : "Unsolvable"}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">Optimal Remaining</div>
            <div className="mt-0.5 font-mono font-semibold text-brand-ink">
              {solverResult.solvable ? `${solverResult.optimalMoves} moves` : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">Matrix Rank</div>
            <div className="mt-0.5 font-mono font-semibold text-ink">
              {solverResult.rank} / {total}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">Nullity (Quiet Basis)</div>
            <div className="mt-0.5 font-mono font-semibold text-ink">
              {solverResult.solvable
                ? `${solverResult.nullity} (${1 << Math.min(solverResult.nullity, 16)}${solverResult.nullity > 16 ? "+" : ""} solutions)`
                : `${solverResult.nullity} (0 solutions)`}
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
