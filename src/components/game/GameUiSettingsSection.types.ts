import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";

export interface GameUiSettingsSectionProps {
  prefs: GameUiPreferences;
  onUpdatePrefs: (patch: Partial<GameUiPreferences>) => void;
}
