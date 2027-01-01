import { useCallback, useRef, useState, type ReactNode } from "react";
import { useGamePageLayout } from "@/hooks/useGamePageLayout";
import { useShare, type SharePayload } from "@/hooks/useShare";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import type { GameUiPreferences } from "@/lib/gameUiPrefs.types";
import { DesktopSidebar } from "../panels/DesktopSidebar";
import { DesktopSidebarToggles } from "../panels/DesktopSidebarToggles";
import { GameOverBanner, type GameOverBannerProps } from "./GameOverBanner";
import { GameTopBar, type GameTopBarProps } from "./GameTopBar";
import { MobileBottomBar } from "../panels/MobileBottomBar";
import { ReplayBar, type ReplayBarProps } from "./ReplayBar";
import { SheetDialog } from "../shell/SheetDialog";

export interface GamePageGuideConfig {
  title: string;
  ariaLabel?: string;
  tooltip?: string;
  render: () => ReactNode;
}

export type GamePageTopBarConfig = Omit<
  GameTopBarProps,
  "trailing" | "onOpenGuide" | "guideAriaLabel" | "guideTooltip"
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

/**
 * Shared game-page skeleton owning TopBar, uniform play column (board stage, GameOverBanner,
 * ActionBar, ReplayBar, optional Inspector), collapsible DesktopSidebar, MobileBottomBar,
 * and Settings / Play History / Guide dialogs so all games share identical geometry.
 */
export function GamePageFrame({
  dataGame,
  desktopSidebar = true,
  uiPrefs,
  seedLabel,
  storageAvailable,
  historyCount,
  getShareSummary,
  topBar,
  guide,
  board,
  gameOverBanner,
  actionBar,
  replay,
  inspector,
  renderSettings,
  renderHistory,
  liveAnnouncement,
}: GamePageFrameProps) {
  const { activeSheet, setActiveSheet, sidebarOpen, setSidebarOpen, sidebarTab, toggleSidebarTab } =
    useGamePageLayout({ desktopSidebar, storageAvailable });
  const [guideOpen, setGuideOpen] = useState(false);
  const t = useT();
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });
  const closeSheet = useCallback(() => setActiveSheet(null), [setActiveSheet]);
  const closeDesktopSidebar = useCallback(() => {
    const tab = sidebarTabRef.current;
    setSidebarOpen(false);
    window.requestAnimationFrame(() => {
      const selector =
        tab === "history" ? '[data-sidebar-toggle="history"]' : '[data-sidebar-toggle="settings"]';
      document.querySelector<HTMLElement>(selector)?.focus();
    });
  }, [setSidebarOpen]);
  const sidebarTabRef = useRef(sidebarTab);
  sidebarTabRef.current = sidebarTab;

  const showDaily = topBar.showDaily ?? uiPrefs?.showDailyButton ?? false;
  const showActionBar = uiPrefs?.showActionBar ?? true;
  const showReplayBar = uiPrefs?.showReplayBar ?? false;
  const showGameOverBanner = uiPrefs?.showGameOverBanner ?? true;
  const hasUnderBoardBars =
    (showActionBar && Boolean(actionBar)) || showReplayBar || Boolean(inspector);

  const renderSettingsContent = () => (
    <>
      {renderSettings()}
      {seedLabel && (
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink-muted">
          <span>{t("app.settings.currentBoard")}</span>
          <span className="font-mono font-medium text-ink-secondary">{seedLabel}</span>
        </div>
      )}
    </>
  );

  return (
    <section data-game={dataGame} className="flex flex-1 flex-col gap-2.5 sm:gap-3">
      <GameTopBar
        {...topBar}
        showDaily={showDaily}
        guideAriaLabel={guide.ariaLabel}
        guideTooltip={guide.tooltip}
        onOpenGuide={() => setGuideOpen(true)}
        trailing={
          desktopSidebar ? (
            <DesktopSidebarToggles
              storageAvailable={storageAvailable}
              historyCount={historyCount}
              sidebarOpen={sidebarOpen}
              sidebarTab={sidebarTab}
              onToggleSidebarTab={toggleSidebarTab}
            />
          ) : undefined
        }
      />

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-2",
          desktopSidebar &&
            sidebarOpen &&
            "lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:content-start lg:items-start lg:gap-x-4 lg:gap-y-2",
        )}
      >
        <div
          data-game-slot="board-stage"
          className="relative flex w-full flex-col items-center lg:col-start-1 lg:row-start-1"
        >
          {board}
          {showGameOverBanner && gameOverBanner && <GameOverBanner {...gameOverBanner} />}
        </div>

        {hasUnderBoardBars && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 lg:col-start-1 lg:row-start-2">
            {showActionBar && actionBar}

            {showReplayBar && <ReplayBar {...replay} />}

            {inspector}
          </div>
        )}

        {desktopSidebar && sidebarOpen && (
          <div className="hidden lg:relative lg:col-start-2 lg:row-start-1 lg:block lg:h-full lg:w-80 lg:self-stretch">
            <DesktopSidebar
              id="game-desktop-sidebar"
              className="lg:absolute lg:inset-0"
              open={sidebarOpen}
              tab={sidebarTab}
              onClose={closeDesktopSidebar}
              historyCount={historyCount}
              settingsContent={sidebarTab === "settings" ? renderSettingsContent() : null}
              historyContent={sidebarTab === "history" ? renderHistory(closeSheet) : null}
            />
          </div>
        )}
      </div>

      <MobileBottomBar
        alwaysVisible={!desktopSidebar}
        className="mx-auto w-full max-w-3xl"
        activeSheet={activeSheet}
        settingsControlsId="game-settings-dialog"
        historyControlsId="game-history-dialog"
        storageAvailable={storageAvailable}
        historyCount={historyCount}
        copied={Boolean(shareState.copiedMode)}
        onShare={() => void shareState.share("summary")}
        onOpenHistory={() => setActiveSheet("history")}
        onOpenSettings={() => setActiveSheet("settings")}
      />

      <SheetDialog
        open={guideOpen}
        id="game-guide-dialog"
        title={guide.title}
        onClose={() => setGuideOpen(false)}
        size="lg"
        mobileOnly={false}
      >
        {guideOpen ? guide.render() : null}
      </SheetDialog>

      <SheetDialog
        open={activeSheet === "settings"}
        id="game-settings-dialog"
        title={t("app.settings.label")}
        onClose={closeSheet}
        mobileOnly={false}
      >
        {activeSheet === "settings" ? renderSettingsContent() : null}
      </SheetDialog>

      {storageAvailable && (
        <SheetDialog
          open={activeSheet === "history"}
          id="game-history-dialog"
          title={t("app.history.title")}
          onClose={closeSheet}
          mobileOnly={false}
        >
          {activeSheet === "history" ? renderHistory(closeSheet) : null}
        </SheetDialog>
      )}

      <div
        data-live-announcement="game"
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {liveAnnouncement}
      </div>
    </section>
  );
}
