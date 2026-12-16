import type { ReactNode } from "react";

export type SidebarTab = "settings" | "history";

export interface DesktopSidebarProps {
  open: boolean;
  tab: SidebarTab;
  onClose: () => void;
  storageAvailable: boolean;
  historyCount: number;
  settingsContent: ReactNode;
  historyContent: ReactNode;
}

export function DesktopSidebar({
  open,
  tab,
  onClose,
  storageAvailable,
  historyCount,
  settingsContent,
  historyContent,
}: DesktopSidebarProps) {
  if (!open) return null;

  const activeTab: SidebarTab = !storageAvailable && tab === "history" ? "settings" : tab;

  return (
    <aside className="hidden w-80 shrink-0 flex-col rounded-2xl border border-line bg-surface p-3.5 shadow-xs lg:flex">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">
          {activeTab === "history"
            ? `Play History${historyCount > 0 ? ` (${historyCount})` : ""}`
            : "Settings"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse sidebar"
          title="Collapse panel"
          className="cursor-pointer rounded-md px-1.5 py-1 text-xs text-ink-muted hover:bg-subtle hover:text-ink"
        >
          ✕
        </button>
      </div>

      {activeTab === "settings" ? settingsContent : historyContent}
    </aside>
  );
}
