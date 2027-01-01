import type { ReactNode } from "react";
import { useT } from "@/i18n/react";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import { GameSettingSwitch } from "./GameSettingSwitch";

export interface GameUiSettingsSectionProps {
  prefs: GameUiPreferences;
  onUpdatePrefs: (patch: Partial<GameUiPreferences>) => void;
  /** Optional game-specific toggles gated behind `showGameOverBanner`. */
  gameOverChildren?: ReactNode;
  /** Optional game-specific Interface toggles rendered inside the same switch list. */
  children?: ReactNode;
}

/**
 * Shared per-game Interface visibility toggles for hiding optional shell controls.
 */
export function GameUiSettingsSection({
  prefs,
  onUpdatePrefs,
  gameOverChildren,
  children,
}: GameUiSettingsSectionProps) {
  const t = useT();
  return (
    <div className="border-t border-line pt-3">
      <div className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
        {t("app.settings.ui.heading")}
      </div>
      <div className="flex flex-col gap-1.5">
        <GameSettingSwitch
          label={t("app.settings.ui.daily.label")}
          description={t("app.settings.ui.daily.description")}
          checked={prefs.showDailyButton}
          onChange={(next) => onUpdatePrefs({ showDailyButton: next })}
        />
        <GameSettingSwitch
          label={t("app.settings.ui.actionBar.label")}
          description={t("app.settings.ui.actionBar.description")}
          checked={prefs.showActionBar}
          onChange={(next) => onUpdatePrefs({ showActionBar: next })}
        />
        {prefs.showActionBar && (
          <div className="ml-3 flex flex-col gap-1.5 border-l border-line pl-2.5">
            <GameSettingSwitch
              label={t("app.settings.ui.hintButton.label")}
              description={t("app.settings.ui.hintButton.description")}
              checked={prefs.showHintButton}
              onChange={(next) => onUpdatePrefs({ showHintButton: next })}
            />
          </div>
        )}
        <GameSettingSwitch
          label={t("app.settings.ui.replayBar.label")}
          description={t("app.settings.ui.replayBar.description")}
          checked={prefs.showReplayBar}
          onChange={(next) => onUpdatePrefs({ showReplayBar: next })}
        />
        <GameSettingSwitch
          label={t("app.settings.ui.gameOverBanner.label")}
          description={t("app.settings.ui.gameOverBanner.description")}
          checked={prefs.showGameOverBanner}
          onChange={(next) => onUpdatePrefs({ showGameOverBanner: next })}
        />
        {prefs.showGameOverBanner && gameOverChildren && (
          <div className="ml-3 flex flex-col gap-1.5 border-l border-line pl-2.5">
            {gameOverChildren}
          </div>
        )}
        <GameSettingSwitch
          label={t("app.settings.ui.keyboardShortcuts.label")}
          description={t("app.settings.ui.keyboardShortcuts.description")}
          checked={prefs.keyboardShortcuts}
          onChange={(next) => onUpdatePrefs({ keyboardShortcuts: next })}
        />
        {children}
      </div>
    </div>
  );
}
