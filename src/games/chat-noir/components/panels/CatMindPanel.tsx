import { useId } from "react";
import { useMessage, useT } from "@/i18n/react";
import { AI_STRATEGIES, type CatThoughtTrace } from "../../engine";

export type MindPhase = 1 | 2 | 3;

export interface CatMindPanelProps {
  trace: CatThoughtTrace | null;
  phase: MindPhase;
  onPhaseChange: (phase: MindPhase) => void;
}

type MindPhaseKey =
  | "game.chatNoir.mind.phase1"
  | "game.chatNoir.mind.phase2"
  | "game.chatNoir.mind.phase3";

const PHASES: Array<{ id: MindPhase; labelKey: MindPhaseKey }> = [
  { id: 1, labelKey: "game.chatNoir.mind.phase1" },
  { id: 2, labelKey: "game.chatNoir.mind.phase2" },
  { id: 3, labelKey: "game.chatNoir.mind.phase3" },
];

/**
 * Calm, interactive 3-step algorithm walkthrough for the current board state.
 * Users step through one concept at a time (no dizzying hover-flashing).
 */
export function CatMindPanel({ trace, phase, onPhaseChange }: CatMindPanelProps) {
  const t = useT();
  const activeStepMessage = trace
    ? trace.thoughtSteps[Math.min(phase - 1, trace.thoughtSteps.length - 1)]
    : undefined;
  const activeStepText = useMessage(activeStepMessage);
  const baseId = useId();
  if (!trace) return null;

  const strategy = AI_STRATEGIES[trace.difficulty];
  const panelId = `${baseId}-panel`;
  const tabId = (id: MindPhase) => `${baseId}-tab-${id}`;
  const activeTabId = tabId(phase);

  const selectPhase = (next: MindPhase) => {
    onPhaseChange(next);
    requestAnimationFrame(() => document.getElementById(tabId(next))?.focus());
  };

  return (
    <section
      aria-label={t("game.chatNoir.mind.inspectorLabel", {
        algorithm: t(strategy.algorithmNameKey),
      })}
      className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-secondary shadow-xs"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-ink">
          {t("game.chatNoir.mind.title", { algorithm: t(strategy.algorithmNameKey) })}
        </h3>

        <div
          className="flex items-center gap-1 rounded-lg bg-subtle p-0.5"
          role="tablist"
          aria-label={t("game.chatNoir.mind.stepsLabel")}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              selectPhase(((phase % 3) + 1) as MindPhase);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              selectPhase((((phase + 1) % 3) + 1) as MindPhase);
            } else if (e.key === "Home") {
              e.preventDefault();
              selectPhase(1);
            } else if (e.key === "End") {
              e.preventDefault();
              selectPhase(3);
            }
          }}
        >
          {PHASES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={tabId(p.id)}
              aria-selected={phase === p.id}
              aria-controls={panelId}
              tabIndex={phase === p.id ? 0 : -1}
              onClick={() => onPhaseChange(p.id)}
              className={
                phase === p.id
                  ? "cursor-pointer rounded-md bg-surface px-2 py-1 text-[11px] font-semibold text-ink shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  : "cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              }
            >
              {t(p.labelKey)}
            </button>
          ))}
        </div>
      </div>

      <p
        id={panelId}
        role="tabpanel"
        aria-labelledby={activeTabId}
        aria-live="polite"
        className="leading-relaxed text-ink-secondary"
      >
        {activeStepText}
      </p>
    </section>
  );
}
