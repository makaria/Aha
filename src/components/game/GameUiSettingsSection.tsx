import { useT } from "@/i18n/react";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import { GameSettingSwitch } from "./GameSettingSwitch";

export interface GameUiSettingsSectionProps {
  prefs: GameUiPreferences;
  onUpdatePrefs: (patch: Partial<GameUiPreferences>) => void;
}

type UiCopyKey =
  | "app.settings.ui.daily.label"
  | "app.settings.ui.daily.description"
  | "app.settings.ui.actionBar.label"
  | "app.settings.ui.actionBar.description"
  | "app.settings.ui.hintButton.label"
  | "app.settings.ui.hintButton.description"
  | "app.settings.ui.replayBar.label"
  | "app.settings.ui.replayBar.description"
  | "app.settings.ui.gameOverBanner.label"
  | "app.settings.ui.gameOverBanner.description"
  | "app.settings.ui.keyboardShortcuts.label"
  | "app.settings.ui.keyboardShortcuts.description";

interface UiToggleOption {
  key: keyof GameUiPreferences;
  labelKey: UiCopyKey;
  descriptionKey: UiCopyKey;
}

const UI_TOGGLE_OPTIONS: readonly UiToggleOption[] = [
  {
    key: "showDailyButton",
    labelKey: "app.settings.ui.daily.label",
    descriptionKey: "app.settings.ui.daily.description",
  },
  {
    key: "showActionBar",
    labelKey: "app.settings.ui.actionBar.label",
    descriptionKey: "app.settings.ui.actionBar.description",
  },
  {
    key: "showHintButton",
    labelKey: "app.settings.ui.hintButton.label",
    descriptionKey: "app.settings.ui.hintButton.description",
  },
  {
    key: "showReplayBar",
    labelKey: "app.settings.ui.replayBar.label",
    descriptionKey: "app.settings.ui.replayBar.description",
  },
  {
    key: "showGameOverBanner",
    labelKey: "app.settings.ui.gameOverBanner.label",
    descriptionKey: "app.settings.ui.gameOverBanner.description",
  },
  {
    key: "keyboardShortcuts",
    labelKey: "app.settings.ui.keyboardShortcuts.label",
    descriptionKey: "app.settings.ui.keyboardShortcuts.description",
  },
];

/**
 * Shared per-game Interface visibility toggles for hiding optional shell controls.
 */
export function GameUiSettingsSection({ prefs, onUpdatePrefs }: GameUiSettingsSectionProps) {
  const t = useT();
  return (
    <div className="border-t border-line pt-3">
      <div className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
        {t("app.settings.ui.heading")}
      </div>
      <div className="flex flex-col gap-1.5">
        {UI_TOGGLE_OPTIONS.map((opt) => (
          <GameSettingSwitch
            key={opt.key}
            label={t(opt.labelKey)}
            description={t(opt.descriptionKey)}
            checked={prefs[opt.key]}
            onChange={(next) =>
              onUpdatePrefs(
                opt.key === "showHintButton" && next
                  ? { showHintButton: true, showActionBar: true }
                  : { [opt.key]: next },
              )
            }
          />
        ))}
      </div>
    </div>
  );
}
