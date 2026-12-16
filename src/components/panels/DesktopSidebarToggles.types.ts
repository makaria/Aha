import type { SidebarTab } from "./DesktopSidebar";

export interface DesktopSidebarTogglesProps {
  storageAvailable: boolean;
  historyCount: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  onToggleSidebarTab: (tab: SidebarTab) => void;
}
