import { GameHistoryPanel } from "@/components";
import type { LavaFountainHistoryRecord } from "../../engine";

export interface HistoryPanelProps {
  history: LavaFountainHistoryRecord[];
  dailyStreak: number;
  onClearHistory: () => Promise<void>;
  onReplaySeed: (record: LavaFountainHistoryRecord) => void;
}

function isReplayable(item: LavaFountainHistoryRecord): boolean {
  return (
    item.mode === "daily" ||
    (item.mode === "campaign" && Boolean(item.campaignId)) ||
    (item.mode === "random" && (item.seed > 0 || Boolean(item.boardHex)))
  );
}

export function HistoryPanel({
  history,
  dailyStreak,
  onClearHistory,
  onReplaySeed,
}: HistoryPanelProps) {
  const optimalWins = history.filter(
    (item) => item.parMoves !== null && item.moves <= item.parMoves,
  ).length;
  const bestMoves = history.length > 0 ? Math.min(...history.map((item) => item.moves)) : undefined;

  return (
    <GameHistoryPanel
      stats={[
        { label: "Played", value: history.length },
        { label: "Optimal", value: optimalWins, tone: "brand" },
        {
          label: "Best moves",
          value: bestMoves !== undefined ? `${bestMoves}m` : "—",
          tone: "warn",
        },
        { label: "Daily streak", value: dailyStreak, tone: "warn" },
      ]}
      items={history.map((item) => {
        const parText =
          item.parMoves !== null
            ? item.moves <= item.parMoves
              ? "Optimal!"
              : `Par ${item.parMoves}`
            : "";
        const replayable = isReplayable(item);
        return {
          id: item.id,
          title: `${item.rows}×${item.cols} · ${item.topology}${item.wrap ? " (wrap)" : ""} · ${item.mode}`,
          subtitle: `${item.moves} moves${parText ? ` (${parText})` : ""} · ${(item.elapsedMs / 1000).toFixed(1)}s`,
          actionLabel: replayable ? "Replay" : "Unavailable",
          disabled: !replayable,
        };
      })}
      emptyMessage="Extinguish all Fire Totems to record your first Shamanic victory."
      onSelectItem={(id) => {
        const entry = history.find((item) => item.id === id);
        if (entry && isReplayable(entry)) onReplaySeed(entry);
      }}
      onClearAll={() => void onClearHistory()}
    />
  );
}
