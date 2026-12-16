import { GameHistoryPanel } from "@/components";
import type { ChatNoirHistoryEntry, ChatNoirState } from "../../engine";

export interface HistoryPanelProps {
  state: ChatNoirState;
  bestMoves: number | undefined;
  dailyStreak: number;
  history: ChatNoirHistoryEntry[];
  onReplayHistory: (entry: ChatNoirHistoryEntry) => void;
  onClearHistory: () => void;
}

export function HistoryPanel({
  state,
  bestMoves,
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
        { label: "Trapped", value: wins, tone: "brand" },
        {
          label: `Best (${state.rows}×${state.cols})`,
          value: bestMoves !== undefined ? `${bestMoves}m` : "—",
          tone: "warn",
        },
        { label: "Daily streak", value: dailyStreak, tone: "warn" },
      ]}
      items={history.map((entry) => ({
        id: entry.id,
        title: `${entry.outcome === "win" ? "Trapped" : "Escaped"} · ${entry.movesCount} moves`,
        subtitle: `#${entry.seed} · ${entry.difficulty} · ${entry.rows}×${entry.cols}`,
        actionLabel: "Replay",
      }))}
      emptyMessage="Finish a game to save it here for replay."
      onSelectItem={(id) => {
        const entry = history.find((e) => e.id === id);
        if (entry) onReplayHistory(entry);
      }}
      onClearAll={onClearHistory}
    />
  );
}
