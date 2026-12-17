import { useMessage, useT } from "@/i18n/react";
import { cn } from "@/lib";
import type { SolverAnalysis, SolverStep } from "../../engine";

export interface SolverMindPanelProps {
  analysis: SolverAnalysis | null;
}

function SolverStepCard({ step }: { step: SolverStep }) {
  const t = useT();
  const detail = useMessage(step.detail);
  const found = step.safeCells.length + step.mineCells.length;
  return (
    <div
      className={cn(
        "rounded-lg border px-2.5 py-2",
        found > 0 ? "border-brand-line bg-brand-soft/50" : "border-line bg-subtle/70",
      )}
    >
      <div className="flex items-center justify-between gap-1 font-semibold text-ink">
        <span>
          {step.stage}. {t(step.titleKey)}
        </span>
        {found > 0 && (
          <span className="rounded-full bg-brand px-1.5 py-0.5 font-mono text-[10px] text-white">
            +{found}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] leading-snug text-ink-secondary">{detail}</p>
    </div>
  );
}

export function SolverMindPanel({ analysis }: SolverMindPanelProps) {
  const t = useT();
  if (!analysis || analysis.steps.length === 0) return null;

  return (
    <aside
      aria-label={t("game.mineSweeper.solver.panel.ariaLabel")}
      className="rounded-xl border border-line bg-surface p-3 text-xs shadow-xs"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold text-ink">{t("game.mineSweeper.solver.panel.title")}</h3>
        <span className="font-mono text-[11px] text-ink-muted">
          {t("game.mineSweeper.solver.panel.summary", {
            safe: analysis.safeCells.size,
            mine: analysis.mineCells.size,
          })}
          {analysis.interiorProbability !== null
            ? t("game.mineSweeper.solver.panel.interiorSuffix", {
                pct: Math.round(analysis.interiorProbability * 100),
              })
            : ""}
        </span>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {analysis.steps.map((step) => (
          <SolverStepCard key={step.stage} step={step} />
        ))}
      </div>
    </aside>
  );
}
