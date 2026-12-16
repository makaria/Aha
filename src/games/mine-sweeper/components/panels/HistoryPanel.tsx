import { GameHistoryPanel } from "@/components";
import { formatExactTime, type MineSweeperHistoryEntry, type MineSweeperState } from "../../engine";

export interface HistoryPanelProps {
  state: MineSweeperState;
  bestTimeMs: number | undefined;
  dailyStreak: number;
  history: MineSweeperHistoryEntry[];
  onReplayHistory: (entry: MineSweeperHistoryEntry) => void;
  onClearHistory: () => void;
}

export function HistoryPanel({
  state,
  bestTimeMs,
  dailyStreak,
  history,
  onReplayHistory,
  onClearHistory,
}: HistoryPanelProps) {
  const wins = history.filter((e) => e.outcome === "win").length;

  return (
    <GameHistoryPanel
      stats={[
        { label: "Played", value: history.length },
        { label: "Cleared", value: wins, tone: "brand" },
        {
          label: `Best (${state.cols}×${state.rows})`,
          value: bestTimeMs !== undefined ? formatExactTime(bestTimeMs) : "—",
          tone: "warn",
        },
        { label: "Daily streak", value: dailyStreak, tone: "warn" },
      ]}
      items={history.map((entry) => ({
        id: entry.id,
        title: `${entry.outcome === "win" ? "Cleared" : "Detonated"} · ${formatExactTime(entry.elapsedMs)}${entry.threeBv > 0 ? ` · 3BV ${entry.threeBv}` : ""}`,
        subtitle: `#${entry.seed} · ${entry.cols}×${entry.rows}${entry.noGuess ? " · No-Guess" : ""}`,
        actionLabel: entry.moves && entry.moves.length > 0 ? "Replay" : "Retry",
      }))}
      emptyMessage="Finish a board to save its seed, replay, time, and 3BV here."
      onSelectItem={(id) => {
        const entry = history.find((e) => e.id === id);
        if (entry) onReplayHistory(entry);
      }}
      onClearAll={onClearHistory}
    />
  );
}
