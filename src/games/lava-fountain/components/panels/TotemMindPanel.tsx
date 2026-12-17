import { useId } from "react";
import { useT } from "@/i18n/react";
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
  const t = useT();
  const total = config.rows * config.cols;
  const disabledReasonId = useId();

  return (
    <aside
      aria-label={t("game.lavaFountain.mind.ariaLabel")}
      className="w-full rounded-2xl border border-line bg-surface p-4 text-xs shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t("game.lavaFountain.mind.title")}</h2>
          <p className="text-ink-muted">
            {t("game.lavaFountain.mind.subtitle", {
              rows: config.rows,
              cols: config.cols,
              total,
            })}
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
            {t("game.lavaFountain.mind.optimalToggle")}
          </button>
          {status === "won" && (
            <span id={disabledReasonId} className="sr-only">
              {t("game.lavaFountain.mind.unavailableSolved")}
            </span>
          )}
        </div>
      </div>

      {solving ? (
        <p role="status" className="mt-3 text-ink-muted">
          {t("game.lavaFountain.mind.solving")}
        </p>
      ) : solverResult ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">{t("game.lavaFountain.mind.status")}</div>
            <div className="mt-0.5 font-semibold text-ink">
              {solverResult.solvable
                ? t("game.lavaFountain.mind.solvable")
                : t("game.lavaFountain.mind.unsolvable")}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">
              {t("game.lavaFountain.mind.optimalRemaining")}
            </div>
            <div className="mt-0.5 font-mono font-semibold text-brand-ink">
              {solverResult.solvable
                ? t("game.lavaFountain.mind.optimalMoves", { moves: solverResult.optimalMoves })
                : "—"}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">
              {t("game.lavaFountain.mind.matrixRank")}
            </div>
            <div className="mt-0.5 font-mono font-semibold text-ink">
              {solverResult.rank} / {total}
            </div>
          </div>
          <div className="rounded-xl bg-subtle px-3 py-2">
            <div className="text-[11px] text-ink-muted">{t("game.lavaFountain.mind.nullity")}</div>
            <div className="mt-0.5 font-mono font-semibold text-ink">
              {solverResult.solvable
                ? `${solverResult.nullity} (${1 << Math.min(solverResult.nullity, 16)}${solverResult.nullity > 16 ? "+" : ""} ${t("game.lavaFountain.mind.solutions")})`
                : `${solverResult.nullity} (${t("game.lavaFountain.mind.zeroSolutions")})`}
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
