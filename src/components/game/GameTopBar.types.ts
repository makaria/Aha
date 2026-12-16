import type { ReactNode } from "react";
import type { SidebarTab } from "../panels/DesktopSidebar";

export interface GameTopBarProps {
  title: string;
  standalone?: boolean;
  badges?: ReactNode;
  extraActions?: ReactNode;
  showDaily?: boolean;
  isDaily: boolean;
  dailyTitle?: string;
  onStartDaily: () => void;
  newGameTitle?: string;
  onNewGame: () => void;
  guideAriaLabel?: string;
  guideTooltip?: string;
  onOpenGuide: () => void;
  showDesktopSidebarToggles: boolean;
  storageAvailable: boolean;
  historyCount: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  onToggleSidebarTab: (tab: SidebarTab) => void;
}
