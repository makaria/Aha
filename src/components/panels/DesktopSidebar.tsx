import type { ReactNode } from "react";
import { useT } from "@/i18n/react";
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
  const t = useT();
  if (!open) return null;

  const activeTab: SidebarTab = !storageAvailable && tab === "history" ? "settings" : tab;
  const historyTitle =
    historyCount > 0
      ? t("app.history.titleWithCount", { count: historyCount })
      : t("app.history.title");

  return (
    <aside
      id={id}
      aria-label={activeTab === "history" ? historyTitle : t("app.settings.label")}
      className={cn(
        "hidden w-80 shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface p-0 shadow-xs lg:flex",
        className,
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3.5">
        <h2 className="text-base font-bold text-ink">
          {activeTab === "history" ? historyTitle : t("app.settings.label")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("app.sidebar.collapseLabel")}
          title={t("app.sidebar.collapseTitle")}
          className="inline-flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-sm text-ink-secondary hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          ✕
        </button>
      </div>

      <div
        key={activeTab}
        data-sidebar-scroll=""
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pt-4 pr-2.5 pb-4 pl-4 [scrollbar-gutter:stable]"
      >
        {activeTab === "settings" ? settingsContent : historyContent}
      </div>
    </aside>
  );
}
