import { useCallback, useState } from "react";
import { useGamePageLayout } from "@/hooks/useGamePageLayout";
import { useShare } from "@/hooks/useShare";
import { cn } from "@/lib";
import { DesktopSidebar } from "./DesktopSidebar";
import { GameOverBanner } from "./GameOverBanner";
import type { GamePageFrameProps } from "./GamePageFrame.types";
import { GameTopBar } from "./GameTopBar";
import { MobileBottomBar } from "./MobileBottomBar";
import { ReplayBar } from "./ReplayBar";
import { SheetDialog } from "./SheetDialog";

/**
 * Shared game-page skeleton owning TopBar, uniform play column (board stage, GameOverBanner,
 * ActionBar, ReplayBar, optional Inspector), collapsible DesktopSidebar, MobileBottomBar,
 * and Settings / Play History / Guide dialogs so all games share identical geometry.
 */
export function GamePageFrame({
  dataGame,
  desktopSidebar = true,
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
    useGamePageLayout({ desktopSidebar });
  const [guideOpen, setGuideOpen] = useState(false);
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });
  const closeSheet = useCallback(() => setActiveSheet(null), [setActiveSheet]);

  const effectiveSidebarTab =
    !storageAvailable && sidebarTab === "history" ? "settings" : sidebarTab;

  return (
    <section data-game={dataGame} className="flex flex-1 flex-col gap-2.5 sm:gap-3">
      <GameTopBar
        {...topBar}
        guideAriaLabel={guide.ariaLabel}
        guideTooltip={guide.tooltip}
        onOpenGuide={() => setGuideOpen(true)}
        showDesktopSidebarToggles={desktopSidebar}
        storageAvailable={storageAvailable}
        historyCount={historyCount}
        sidebarOpen={sidebarOpen}
        sidebarTab={effectiveSidebarTab}
        onToggleSidebarTab={toggleSidebarTab}
      />

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-3",
          desktopSidebar && "lg:flex-row lg:items-start lg:gap-4",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="relative flex w-full flex-col items-center">
            {board}
            {gameOverBanner && <GameOverBanner {...gameOverBanner} />}
          </div>

          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
            {actionBar}

            <ReplayBar {...replay} />

            {inspector}
          </div>
        </div>

        {desktopSidebar && (
          <DesktopSidebar
            open={sidebarOpen}
            tab={effectiveSidebarTab}
            onClose={() => setSidebarOpen(false)}
            storageAvailable={storageAvailable}
            historyCount={historyCount}
            settingsContent={
              sidebarOpen && effectiveSidebarTab === "settings" ? renderSettings() : null
            }
            historyContent={
              sidebarOpen && effectiveSidebarTab === "history" ? renderHistory(closeSheet) : null
            }
          />
        )}
      </div>

      <MobileBottomBar
        alwaysVisible={!desktopSidebar}
        className="mx-auto w-full max-w-3xl"
        activeSheet={activeSheet}
        storageAvailable={storageAvailable}
        historyCount={historyCount}
        copied={Boolean(shareState.copiedMode)}
        onShare={() => void shareState.share("summary")}
        onOpenHistory={() => setActiveSheet("history")}
        onOpenSettings={() => setActiveSheet("settings")}
      />

      <SheetDialog
        open={guideOpen}
        title={guide.title}
        onClose={() => setGuideOpen(false)}
        size="lg"
        mobileOnly={false}
      >
        {guideOpen ? guide.render() : null}
      </SheetDialog>

      <SheetDialog
        open={activeSheet === "settings"}
        title="Settings"
        onClose={closeSheet}
        mobileOnly={false}
      >
        {activeSheet === "settings" ? renderSettings() : null}
      </SheetDialog>

      {storageAvailable && (
        <SheetDialog
          open={activeSheet === "history"}
          title="Play History"
          onClose={closeSheet}
          mobileOnly={false}
        >
          {activeSheet === "history" ? renderHistory(closeSheet) : null}
        </SheetDialog>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
    </section>
  );
}
