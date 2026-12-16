import type { ReactNode } from "react";
import type { SharePayload } from "@/hooks/useShare";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import type { GameOverBannerProps } from "./GameOverBanner.types";
import type { GameTopBarProps } from "./GameTopBar.types";
import type { ReplayBarProps } from "./ReplayBar.types";

export interface GamePageGuideConfig {
  title: string;
  ariaLabel?: string;
  tooltip?: string;
  render: () => ReactNode;
}

export type GamePageTopBarConfig = Omit<
  GameTopBarProps,
  | "showDesktopSidebarToggles"
  | "storageAvailable"
  | "historyCount"
  | "sidebarOpen"
  | "sidebarTab"
  | "onToggleSidebarTab"
  | "onOpenGuide"
  | "guideAriaLabel"
  | "guideTooltip"
>;

export interface GamePageFrameProps {
  dataGame: string;
  /** Set to `false` for centered single-column layouts without `DesktopSidebar`, keeping `MobileBottomBar` visible on desktop. */
  desktopSidebar?: boolean;
  uiPrefs?: Partial<GameUiPreferences>;
  seedLabel?: string;
  storageAvailable: boolean;
  historyCount: number;
  getShareSummary: () => string | SharePayload;
  topBar: GamePageTopBarConfig;
  guide: GamePageGuideConfig;
  board: ReactNode;
  gameOverBanner?: GameOverBannerProps;
  actionBar: ReactNode;
  replay: ReplayBarProps;
  inspector?: ReactNode;
  renderSettings: () => ReactNode;
  renderHistory: (closeSheet: () => void) => ReactNode;
  liveAnnouncement: string;
}
