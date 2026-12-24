import { useT } from "@/i18n/react";
import { Button } from "../primitives/Button";
import type { SidebarTab } from "./DesktopSidebar";

export interface DesktopSidebarTogglesProps {
  storageAvailable: boolean;
  historyCount: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  onToggleSidebarTab: (tab: SidebarTab) => void;
}

/**
 * Always-visible desktop TopBar toggles for the collapsible History / Settings sidebar
 * so opening or closing the panel never shifts TopBar controls.
 */
export function DesktopSidebarToggles({
  storageAvailable,
  historyCount,
  sidebarOpen,
  sidebarTab,
  onToggleSidebarTab,
}: DesktopSidebarTogglesProps) {
  const t = useT();
  const historyActive = sidebarOpen && sidebarTab === "history";
  const settingsActive = sidebarOpen && sidebarTab === "settings";

  return (
    <div className="hidden items-center gap-1.5 border-l border-line pl-2 lg:flex">
      {storageAvailable && (
        <Button
          variant="secondary"
          active={historyActive}
          aria-pressed={historyActive}
          aria-controls="game-desktop-sidebar game-history-dialog"
          data-sidebar-toggle="history"
          className="px-2.5 py-1.5 text-xs"
          onClick={() => onToggleSidebarTab("history")}
        >
          {historyCount > 0
            ? t("app.history.tabWithCount", { count: historyCount })
            : t("app.history.tab")}
        </Button>
      )}
      <Button
        variant="secondary"
        active={settingsActive}
        aria-pressed={settingsActive}
        aria-controls="game-desktop-sidebar game-settings-dialog"
        data-sidebar-toggle="settings"
        className="px-2.5 py-1.5 text-xs"
        onClick={() => onToggleSidebarTab("settings")}
      >
        {t("app.settings.label")}
      </Button>
    </div>
  );
}
