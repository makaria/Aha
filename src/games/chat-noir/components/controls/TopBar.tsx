import { useState } from "react";
import { Button, type SidebarTab } from "@/components";
import { cn } from "@/lib";
import { AI_STRATEGIES, type ChatNoirState, type Difficulty } from "../../engine";
import { GuideDialog } from "../dialogs/GuideDialog";

interface StatusBadge {
  text: string;
  shortText: string;
  tone: string;
}

const DIFFICULTY_BADGE_TONE: Record<Difficulty, string> = {
  easy: "bg-brand-soft text-brand-ink border-brand-line",
  normal: "bg-subtle text-ink-secondary border-line",
  hard: "bg-warn-soft text-warn-ink border-warn-line",
};

function getStatusBadge(state: ChatNoirState, catDist: number): StatusBadge {
  if (state.status === "win") {
    return {
      text: `Trapped in ${state.cursor}m`,
      shortText: `Win · ${state.cursor}m`,
      tone: "bg-brand-soft text-brand-ink border-brand-line",
    };
  }
  if (state.status === "lose") {
    return {
      text: "Neko escaped!",
      shortText: "Escaped",
      tone: "bg-warn-soft text-warn-ink border-warn-line",
    };
  }
  const distText = Number.isFinite(catDist) ? String(catDist) : "∞";
  return {
    text: `Moves: ${state.cursor} · Dist: ${distText}`,
    shortText: `${state.cursor}m · d=${distText}`,
    tone: "bg-subtle text-ink-secondary border-line",
  };
}

export interface TopBarProps {
  state: ChatNoirState;
  catDist: number;
  isDaily: boolean;
  standalone?: boolean;
  storageAvailable: boolean;
  historyCount: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  onNewGame: () => void;
  onStartDaily: () => void;
  onToggleSidebarTab: (tab: SidebarTab) => void;
}

function ChatNoirGuideButton() {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        className="min-h-9 min-w-9 px-2 py-1 text-xs font-bold text-ink-secondary sm:min-h-0 sm:min-w-0 sm:py-1.5"
        onClick={() => setGuideOpen(true)}
        aria-label="How to play and algorithm guide"
        title="Strategy & Algorithm Guide"
      >
        ?
      </Button>
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}

/**
 * Session header on both mobile & desktop:
 * Left: Title + Status badge.
 * Right: Board lifecycle (Daily + New) + Guide (?), plus Desktop collapsible panel toggles.
 */
export function TopBar({
  state,
  catDist,
  isDaily,
  standalone = false,
  storageAvailable,
  historyCount,
  sidebarOpen,
  sidebarTab,
  onNewGame,
  onStartDaily,
  onToggleSidebarTab,
}: TopBarProps) {
  const statusBadge = getStatusBadge(state, catDist);
  const difficultyLabel = AI_STRATEGIES[state.difficulty].label;

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
        {!standalone && (
          <h1 className="hidden text-2xl font-bold tracking-tight text-ink sm:block [@media(display-mode:standalone)]:hidden">
            Chat Noir
          </h1>
        )}
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold",
            DIFFICULTY_BADGE_TONE[state.difficulty],
          )}
          title={`Difficulty: ${difficultyLabel} (${AI_STRATEGIES[state.difficulty].algorithmName})`}
        >
          {difficultyLabel}
        </span>
        <span
          className={cn(
            "inline-flex items-center truncate rounded-full border px-2 py-0.5 text-xs font-semibold sm:px-2.5",
            statusBadge.tone,
          )}
        >
          <span className="sm:hidden">{statusBadge.shortText}</span>
          <span className="hidden sm:inline">{statusBadge.text}</span>
        </span>
        <span className="hidden font-mono text-xs text-ink-muted xl:inline">
          #{state.seed}
          {isDaily ? " · Daily" : ""}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Board lifecycle: Daily Challenge + New Random Board */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            aria-pressed={isDaily}
            title={
              isDaily
                ? "Playing today's Daily Challenge (click to restart)"
                : "Play today's shared Daily Challenge"
            }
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
            title="Start a new random board (Shortcut: R)"
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5"
            onClick={onNewGame}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
              <path
                fillRule="evenodd"
                d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0V5.36l-.31-.31A7 7 0 003.239 8.188a.75.75 0 101.448.389A5.5 5.5 0 0113.89 6.11l.311.31h-2.432a.75.75 0 000 1.5h4.243a.75.75 0 00.53-.219z"
                clipRule="evenodd"
              />
            </svg>
            <span>New</span>
          </Button>
          <ChatNoirGuideButton />
        </div>

        {/* Desktop sidebar restore buttons (only shown when sidebar is collapsed so tabs aren't duplicated) */}
        {!sidebarOpen && (
          <div className="hidden items-center gap-1.5 lg:flex">
            <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
            {storageAvailable && (
              <Button
                variant="secondary"
                active={sidebarOpen && sidebarTab === "history"}
                className="px-2.5 py-1.5 text-xs"
                onClick={() => onToggleSidebarTab("history")}
                aria-expanded={false}
              >
                History{historyCount > 0 ? ` (${historyCount})` : ""}
              </Button>
            )}
            <Button
              variant="secondary"
              active={sidebarOpen && sidebarTab === "settings"}
              className="px-2.5 py-1.5 text-xs"
              onClick={() => onToggleSidebarTab("settings")}
              aria-expanded={false}
            >
              Settings
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
