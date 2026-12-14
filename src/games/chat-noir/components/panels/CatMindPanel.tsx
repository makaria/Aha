import { AI_STRATEGIES, type CatThoughtTrace } from "../../engine";

export type MindPhase = 1 | 2 | 3;

export interface CatMindPanelProps {
  trace: CatThoughtTrace | null;
  phase: MindPhase;
  onPhaseChange: (phase: MindPhase) => void;
}

const PHASES: Array<{ id: MindPhase; label: string }> = [
  { id: 1, label: "1. Reverse BFS" },
  { id: 2, label: "2. Score Neighbors" },
  { id: 3, label: "3. Pick Move" },
];

/**
 * Calm, interactive 3-step algorithm walkthrough for the current board state.
 * Users step through one concept at a time (no dizzying hover-flashing).
 */
export function CatMindPanel({ trace, phase, onPhaseChange }: CatMindPanelProps) {
  if (!trace) return null;

  const strategy = AI_STRATEGIES[trace.difficulty];
  const activeStepText =
    trace.thoughtSteps[Math.min(phase - 1, trace.thoughtSteps.length - 1)] ?? "";

  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-secondary shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-ink">Cat&apos;s Mind · {strategy.algorithmName}</span>

        <div
          className="flex items-center gap-1 rounded-lg bg-subtle p-0.5"
          role="tablist"
          aria-label="Cat's Mind reasoning steps"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              onPhaseChange(((phase % 3) + 1) as MindPhase);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              onPhaseChange((((phase + 1) % 3) + 1) as MindPhase);
            }
          }}
        >
          {PHASES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={phase === p.id}
              onClick={() => onPhaseChange(p.id)}
              className={
                phase === p.id
                  ? "cursor-pointer rounded-md bg-surface px-2 py-1 text-[11px] font-semibold text-ink shadow-2xs"
                  : "cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
              }
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <p className="leading-relaxed text-ink-secondary">{activeStepText}</p>
    </div>
  );
}
