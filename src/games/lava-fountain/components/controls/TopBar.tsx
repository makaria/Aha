import type { ReactNode } from "react";
import { Button, type SidebarTab } from "@/components";
import { cn } from "@/lib";
import { findCampaignLevel, type LavaFountainState } from "../../engine";

export interface TopBarProps {
  state: LavaFountainState;
  litCount: number;
  standalone?: boolean;
  storageAvailable: boolean;
  historyCount: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  boardsTrigger: ReactNode;
  guideTrigger: ReactNode;
  onNewGame: () => void;
  onStartDaily: () => void;
  onToggleSidebarTab: (tab: SidebarTab) => void;
}

const TOPOLOGY_SHORT: Record<LavaFountainState["config"]["topology"], string> = {
  cross: "Cross",
  diagonal: "Diag",
  burst: "3×3",
};

/**
 * Consistent Aha! session header matching Chat Noir & Mine Sweeper:
 * Left: H1 (hidden on mobile & standalone/PWA) + config pill + status pill + seed.
 * Right: Daily + New + Guide (?) + Desktop collapsible Settings/History panel toggles.
 */
export function TopBar({
  state,
  litCount,
  standalone = false,
  storageAvailable,
  historyCount,
  sidebarOpen,
  sidebarTab,
  boardsTrigger,
  guideTrigger,
  onNewGame,
  onStartDaily,
  onToggleSidebarTab,
}: TopBarProps) {
  const isDaily = state.mode === "daily";
  const activeLevel = state.campaignId ? findCampaignLevel(state.campaignId) : undefined;
  const configLabel = activeLevel
    ? activeLevel.name
    : `${state.config.rows}×${state.config.cols} · ${TOPOLOGY_SHORT[state.config.topology]}${state.config.wrap ? " · Wrap" : ""}`;

  const statusTone =
    state.status === "won" && state.mode !== "forge"
      ? "bg-brand-soft text-brand-ink border-brand-line"
      : state.mode === "forge"
        ? "bg-warn-soft text-warn-ink border-warn-line"
        : "bg-subtle text-ink-secondary border-line";

  const statusText =
    state.mode === "forge"
      ? `Forge · ${litCount} lit`
      : state.status === "won"
        ? `Calmed in ${state.moves.length}m`
        : `Fire: ${litCount} · Moves: ${state.moves.length}${state.parMoves !== null ? ` / ${state.parMoves}` : ""}`;

  const statusShort =
    state.mode === "forge"
      ? `Forge`
      : state.status === "won"
        ? `Win · ${state.moves.length}m`
        : `${litCount} Fire · ${state.moves.length}m`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
        {!standalone && (
          <h1 className="hidden text-2xl font-bold tracking-tight text-ink sm:block [@media(display-mode:standalone)]:hidden">
            Lava Fountain
          </h1>
        )}
        <span className="inline-flex shrink-0 items-center rounded-full border border-brand-line bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink">
          {configLabel}
        </span>
        <span
          className={cn(
            "inline-flex items-center truncate rounded-full border px-2 py-0.5 text-xs font-semibold sm:px-2.5",
            statusTone,
          )}
        >
          <span className="sm:hidden">{statusShort}</span>
          <span className="hidden sm:inline">{statusText}</span>
        </span>
        {state.seed > 0 && (
          <span className="hidden font-mono text-xs text-ink-muted xl:inline">
            #{state.seed}
            {isDaily ? " · Daily" : ""}
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {boardsTrigger}
          <Button
            variant="secondary"
            aria-pressed={isDaily}
            title={
              isDaily
                ? "Playing today's Daily Trial (click to restart)"
                : "Play today's shared Daily Trial"
            }
            className={cn(
              "min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5",
              isDaily && "border-warn-line bg-warn-soft text-warn-ink",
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
            className="min-h-9 px-3 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5"
            onClick={onNewGame}
            title="Start a fresh random board (Shortcut: N)"
          >
            New Game
          </Button>
          {guideTrigger}
        </div>

        {/* Desktop collapsible panel toggles */}
        <div className="hidden items-center gap-1 border-l border-line pl-2 lg:flex">
          <Button
            variant="ghost"
            className={cn(
              "px-2.5 py-1.5 text-xs",
              sidebarOpen && sidebarTab === "settings" && "bg-subtle text-ink",
            )}
            onClick={() => onToggleSidebarTab("settings")}
          >
            Settings
          </Button>
          {storageAvailable && (
            <Button
              variant="ghost"
              className={cn(
                "px-2.5 py-1.5 text-xs",
                sidebarOpen && sidebarTab === "history" && "bg-subtle text-ink",
              )}
              onClick={() => onToggleSidebarTab("history")}
            >
              History{historyCount > 0 ? ` (${historyCount})` : ""}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
