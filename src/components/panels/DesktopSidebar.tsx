import type { ReactNode } from "react";
import { cn } from "@/lib";

export type SidebarTab = "settings" | "history";

export interface DesktopSidebarProps {
  id?: string;
  open: boolean;
  tab: SidebarTab;
  onClose: () => void;
  storageAvailable: boolean;
  historyCount: number;
  settingsContent: ReactNode;
  historyContent: ReactNode;
  className?: string;
}

export function DesktopSidebar({
  id,
  open,
  tab,
  onClose,
  storageAvailable,
  historyCount,
  settingsContent,
  historyContent,
  className,
}: DesktopSidebarProps) {
  if (!open) return null;

  const activeTab: SidebarTab = !storageAvailable && tab === "history" ? "settings" : tab;

  return (
    <aside
      id={id}
      aria-label={activeTab === "history" ? "Play History" : "Settings"}
      className={cn(
        "hidden w-80 shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface p-3.5 shadow-xs lg:flex",
        className,
      )}
    >
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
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
          className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-md px-1.5 py-1 text-xs text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          ✕
        </button>
      </div>

      <div
        key={activeTab}
        data-sidebar-scroll=""
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-1.5 [scrollbar-gutter:stable]"
      >
        {activeTab === "settings" ? settingsContent : historyContent}
      </div>
    </aside>
  );
}
