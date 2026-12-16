import { Button } from "./Button";
import type { DesktopSidebarTogglesProps } from "./DesktopSidebarToggles.types";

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
  const historyActive = sidebarOpen && sidebarTab === "history";
  const settingsActive = sidebarOpen && sidebarTab === "settings";

  return (
    <div className="hidden items-center gap-1.5 border-l border-line pl-2 lg:flex">
      {storageAvailable && (
        <Button
          variant="secondary"
          active={historyActive}
          aria-pressed={historyActive}
          className="px-2.5 py-1.5 text-xs"
          onClick={() => onToggleSidebarTab("history")}
        >
          History{historyCount > 0 ? ` (${historyCount})` : ""}
        </Button>
      )}
      <Button
        variant="secondary"
        active={settingsActive}
        aria-pressed={settingsActive}
        className="px-2.5 py-1.5 text-xs"
        onClick={() => onToggleSidebarTab("settings")}
      >
        Settings
      </Button>
    </div>
  );
}
