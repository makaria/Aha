import { useEffect, useState } from "react";
import type { SidebarTab } from "@/components";
import { useMediaQuery } from "@/hooks/useMediaQuery";

export type GamePageSheet = "settings" | "history";

/**
 * Shared page-frame state for games that use a settings/history sidebar and a mobile sheet: the
 * sheet, the desktop sidebar open/tab, the `lg` hand-off from modal sheet to sidebar, and the
 * toggle behaviour. Each game view keeps its own game-specific dialogs and slots.
 */
export function useGamePageLayout(
  options: { desktopSidebar?: boolean; storageAvailable?: boolean } = {},
) {
  const desktopSidebar = options.desktopSidebar ?? true;
  const storageAvailable = options.storageAvailable ?? true;
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [activeSheet, setActiveSheet] = useState<GamePageSheet | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("settings");

  const effectiveSidebarTab: SidebarTab =
    !storageAvailable && sidebarTab === "history" ? "settings" : sidebarTab;

  // Close the mobile modal sheet cleanly when resizing across `lg` so `<dialog>` isn't hidden while modal.
  useEffect(() => {
    if (desktopSidebar && isDesktop && activeSheet !== null) {
      setSidebarTab(activeSheet);
      setSidebarOpen(true);
      setActiveSheet(null);
    }
  }, [desktopSidebar, isDesktop, activeSheet]);

  const toggleSidebarTab = (tab: SidebarTab) => {
    if (sidebarOpen && effectiveSidebarTab === tab) {
      setSidebarOpen(false);
    } else {
      setSidebarTab(tab);
      setSidebarOpen(true);
    }
  };

  return {
    activeSheet,
    setActiveSheet,
    sidebarOpen,
    setSidebarOpen,
    sidebarTab: effectiveSidebarTab,
    setSidebarTab,
    toggleSidebarTab,
  };
}
