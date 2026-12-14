import type { ReactNode } from "react";
import { cn } from "@/lib";

export type SidebarTab = "settings" | "history";

export interface DesktopSidebarProps {
  open: boolean;
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onClose: () => void;
  storageAvailable: boolean;
  historyCount: number;
  settingsContent: ReactNode;
  historyContent: ReactNode;
}

export function DesktopSidebar({
  open,
  tab,
  onTabChange,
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
        <div className="flex flex-1 rounded-lg bg-subtle p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => onTabChange("settings")}
            className={cn(
              "flex-1 cursor-pointer rounded-md px-2.5 py-1 transition-colors",
              activeTab === "settings"
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-muted hover:text-ink",
            )}
          >
            Settings
          </button>
          {storageAvailable && (
            <button
              type="button"
              onClick={() => onTabChange("history")}
              className={cn(
                "flex-1 cursor-pointer rounded-md px-2.5 py-1 transition-colors",
                activeTab === "history"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              History{historyCount > 0 ? ` (${historyCount})` : ""}
            </button>
          )}
        </div>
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
