import { useId } from "react";
import { cn } from "@/lib";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import type { GameUiSettingsSectionProps } from "./GameUiSettingsSection.types";

interface UiToggleOption {
  key: keyof GameUiPreferences;
  label: string;
  description: string;
}

const UI_TOGGLE_OPTIONS: readonly UiToggleOption[] = [
  {
    key: "showDailyButton",
    label: "Daily Button",
    description: "Show the Daily Challenge button in the top bar.",
  },
  {
    key: "showActionBar",
    label: "Action Bar",
    description: "Show the controls strip directly under the board.",
  },
  {
    key: "showHintButton",
    label: "Hint Button",
    description: "Show the Hint button inside the action bar.",
  },
  {
    key: "showReplayBar",
    label: "Replay Bar",
    description: "Show the step-by-step replay scrubber below the board.",
  },
  {
    key: "showGameOverBanner",
    label: "Game Over Banner",
    description: "Show the floating win/loss banner over the board.",
  },
  {
    key: "keyboardShortcuts",
    label: "Keyboard Shortcuts",
    description: "Enable single-key shortcuts (R, H, F, N, U) outside text fields.",
  },
];

/**
 * Shared per-game Interface visibility toggles for hiding optional shell controls.
 */
export function GameUiSettingsSection({ prefs, onUpdatePrefs }: GameUiSettingsSectionProps) {
  const baseId = useId();
  return (
    <div className="border-t border-line pt-3">
      <div className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
        Interface
      </div>
      <div className="flex flex-col gap-1.5">
        {UI_TOGGLE_OPTIONS.map((opt) => {
          const enabled = prefs[opt.key];
          const labelId = `${baseId}-label-${opt.key}`;
          const descId = `${baseId}-desc-${opt.key}`;
          return (
            <button
              key={opt.key}
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-labelledby={labelId}
              aria-describedby={descId}
              onClick={() => onUpdatePrefs({ [opt.key]: !enabled })}
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                enabled
                  ? "border-brand-line bg-brand-soft/60"
                  : "border-line bg-surface hover:bg-subtle",
              )}
            >
              <div className="min-w-0">
                <div id={labelId} className="text-xs font-semibold text-ink">
                  {opt.label}
                </div>
                <div id={descId} className="text-[11px] leading-snug text-ink-muted">
                  {opt.description}
                </div>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                  enabled ? "bg-brand" : "bg-line-strong",
                )}
              >
                <span
                  className={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
                    enabled ? "translate-x-4.5" : "translate-x-0.5",
                  )}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
