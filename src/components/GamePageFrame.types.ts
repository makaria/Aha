import type { ReactNode } from "react";
import type { SharePayload } from "@/hooks/useShare";
import type { SidebarTab } from "./DesktopSidebar";

export interface GamePageTopBarLayout {
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  toggleSidebarTab: (tab: SidebarTab) => void;
}

export interface GamePageFrameProps {
  dataGame: string;
  /** Set to `false` for centered single-column layouts without `DesktopSidebar`, keeping `MobileBottomBar` visible on desktop. */
  desktopSidebar?: boolean;
  storageAvailable: boolean;
  historyCount: number;
  getShareSummary: () => string | SharePayload;
  renderTopBar: (layout: GamePageTopBarLayout) => ReactNode;
  renderSettings: () => ReactNode;
  renderHistory: (closeSheet: () => void) => ReactNode;
  liveAnnouncement: string;
  children: ReactNode;
}
