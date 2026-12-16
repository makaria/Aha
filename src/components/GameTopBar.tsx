import { cn } from "@/lib";
import { Button } from "./Button";
import { DesktopSidebarToggles } from "./DesktopSidebarToggles";
import type { GameTopBarProps } from "./GameTopBar.types";

/**
 * Shared game header:
 * Left: H1 (hidden on mobile & standalone/PWA) + config/status badges + seed label.
 * Right: optional extra actions + Daily + New Game + Guide (?) + Desktop sidebar toggles.
 */
export function GameTopBar({
  title,
  standalone = false,
  badges,
  seedLabel,
  extraActions,
  isDaily,
  dailyTitle = "Play today's shared Daily board",
  onStartDaily,
  newGameTitle = "Start a new random board",
  onNewGame,
  guideAriaLabel = "How to play and guide",
  guideTooltip = "Rules & Guide",
  onOpenGuide,
  showDesktopSidebarToggles,
  storageAvailable,
  historyCount,
  sidebarOpen,
  sidebarTab,
  onToggleSidebarTab,
}: GameTopBarProps) {
  return (
    <div
      data-game-slot="top-bar"
      className="flex w-full flex-wrap items-center justify-between gap-2"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
        {!standalone && (
          <h1 className="hidden text-2xl font-bold tracking-tight text-ink sm:block [@media(display-mode:standalone)]:hidden">
            {title}
          </h1>
        )}
        {badges}
        {seedLabel && (
          <span className="hidden font-mono text-xs text-ink-muted xl:inline">{seedLabel}</span>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {extraActions}
          <Button
            variant="secondary"
            aria-pressed={isDaily}
            title={dailyTitle}
            className={cn(
              "min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5",
              isDaily && "border-warn-line bg-warn-soft text-warn-ink hover:opacity-90",
            )}
            onClick={onStartDaily}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={cn("h-3.5 w-3.5", isDaily ? "text-warn-ink" : "text-ink-muted")}
            >
              <path
                fillRule="evenodd"
                d="M5.75 2a.75.75 0 01.75.75V4h7V2.75a.75.75 0 011.5 0V4h.25A2.75 2.75 0 0118 6.75v8.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25v-8.5A2.75 2.75 0 014.75 4H5V2.75A.75.75 0 015.75 2zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75z"
                clipRule="evenodd"
              />
            </svg>
            <span>Daily</span>
          </Button>
          <Button
            variant="primary"
            title={newGameTitle}
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5"
            onClick={onNewGame}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="hidden h-3.5 w-3.5 sm:block"
            >
              <path
                fillRule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0V5.36l-.31-.31A7 7 0 003.239 8.188a.75.75 0 101.448.389A5.5 5.5 0 0113.89 6.11l.311.31h-2.432a.75.75 0 000 1.5h4.243a.75.75 0 00.53-.219z"
                clipRule="evenodd"
              />
            </svg>
            <span>New Game</span>
          </Button>
          <Button
            variant="ghost"
            className="min-h-9 min-w-9 px-2 py-1 text-xs font-bold text-ink-secondary sm:min-h-0 sm:min-w-0 sm:py-1.5"
            onClick={onOpenGuide}
            aria-label={guideAriaLabel}
            title={guideTooltip}
          >
            ?
          </Button>
        </div>

        {showDesktopSidebarToggles && (
          <DesktopSidebarToggles
            storageAvailable={storageAvailable}
            historyCount={historyCount}
            sidebarOpen={sidebarOpen}
            sidebarTab={sidebarTab}
            onToggleSidebarTab={onToggleSidebarTab}
          />
        )}
      </div>
    </div>
  );
}
