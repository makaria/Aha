import { useCallback } from "react";
import { useShare } from "@/hooks/useShare";
import { useGamePageLayout } from "@/hooks/useGamePageLayout";
import { DesktopSidebar } from "./DesktopSidebar";
import type { GamePageFrameProps } from "./GamePageFrame.types";
import { MobileBottomBar } from "./MobileBottomBar";
import { SheetDialog } from "./SheetDialog";

/**
 * Shared game-page frame owning sidebar/sheet layout and mobile share feedback
 * so toggling panels or copying a summary never re-renders the lifted board column (`children`).
 */
export function GamePageFrame({
  dataGame,
  desktopSidebar = true,
  storageAvailable,
  historyCount,
  getShareSummary,
  renderTopBar,
  renderSettings,
  renderHistory,
  liveAnnouncement,
  children,
}: GamePageFrameProps) {
  const { activeSheet, setActiveSheet, sidebarOpen, setSidebarOpen, sidebarTab, toggleSidebarTab } =
    useGamePageLayout({ desktopSidebar });
  const shareState = useShare<"summary">(getShareSummary, { preferNativeShare: true });
  const closeSheet = useCallback(() => setActiveSheet(null), [setActiveSheet]);

  const effectiveSidebarTab =
    !storageAvailable && sidebarTab === "history" ? "settings" : sidebarTab;

  return (
    <section data-game={dataGame} className="flex flex-1 flex-col gap-2.5 sm:gap-3">
      {renderTopBar({ sidebarOpen, sidebarTab: effectiveSidebarTab, toggleSidebarTab })}

      {desktopSidebar ? (
        <div className="flex flex-1 flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
          {children}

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
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col items-center gap-3">{children}</div>
      )}

      <MobileBottomBar
        alwaysVisible={!desktopSidebar}
        className={!desktopSidebar ? "w-full lg:mx-auto lg:max-w-2xl" : undefined}
        activeSheet={activeSheet}
        storageAvailable={storageAvailable}
        historyCount={historyCount}
        copied={Boolean(shareState.copiedMode)}
        onShare={() => void shareState.share("summary")}
        onOpenHistory={() => setActiveSheet("history")}
        onOpenSettings={() => setActiveSheet("settings")}
      />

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
