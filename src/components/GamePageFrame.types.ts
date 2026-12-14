import type { ReactNode } from "react";
import type { SidebarTab } from "./DesktopSidebar";

export interface GamePageTopBarLayout {
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  toggleSidebarTab: (tab: SidebarTab) => void;
}

export interface GamePageFrameProps {
  dataGame: string;
  storageAvailable: boolean;
  historyCount: number;
  getShareSummary: () => string;
  renderTopBar: (layout: GamePageTopBarLayout) => ReactNode;
  renderSettings: () => ReactNode;
  renderHistory: (closeSheet: () => void) => ReactNode;
  liveAnnouncement: string;
  children: ReactNode;
}
