import { cn } from "@/lib";
import type { SolverAnalysis } from "../../engine";

export interface SolverMindPanelProps {
  analysis: SolverAnalysis | null;
}

export function SolverMindPanel({ analysis }: SolverMindPanelProps) {
  if (!analysis || analysis.steps.length === 0) return null;

  return (
    <aside
      aria-label="CSP Solver Mind inspector"
      className="rounded-xl border border-line bg-surface p-3 text-xs shadow-xs"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold text-ink">CSP Solver Mind · 3-Stage Deduction</h3>
        <span className="font-mono text-[11px] text-ink-muted">
          {analysis.safeCells.size} safe · {analysis.mineCells.size} mine
          {analysis.interiorProbability !== null
            ? ` · interior ${Math.round(analysis.interiorProbability * 100)}%`
            : ""}
        </span>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {analysis.steps.map((step) => {
          const found = step.safeCells.length + step.mineCells.length;
          return (
            <div
              key={step.stage}
              className={cn(
                "rounded-lg border px-2.5 py-2",
                found > 0 ? "border-brand-line bg-brand-soft/50" : "border-line bg-subtle/70",
              )}
            >
              <div className="flex items-center justify-between gap-1 font-semibold text-ink">
                <span>
                  {step.stage}. {step.title}
                </span>
                {found > 0 && (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 font-mono text-[10px] text-white">
                    +{found}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-ink-secondary">{step.detail}</p>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
