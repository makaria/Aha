import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import { GameSettingSwitch } from "./GameSettingSwitch";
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
  return (
    <div className="border-t border-line pt-3">
      <div className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
        Interface
      </div>
      <div className="flex flex-col gap-1.5">
        {UI_TOGGLE_OPTIONS.map((opt) => (
          <GameSettingSwitch
            key={opt.key}
            label={opt.label}
            description={opt.description}
            checked={prefs[opt.key]}
            onChange={(next) => onUpdatePrefs({ [opt.key]: next })}
          />
        ))}
      </div>
    </div>
  );
}
