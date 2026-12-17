import { GameHistoryPanel } from "@/components";
import type { UnreadableHistoryEntry } from "@/lib/gamePersistence";
import { useT } from "@/i18n/react";
import { formatExactTime, type MineSweeperHistoryEntry, type MineSweeperState } from "../../engine";

export interface HistoryPanelProps {
  state: MineSweeperState;
  bestTimeMs: number | undefined;
  dailyStreak: number;
  history: MineSweeperHistoryEntry[];
  unreadableHistory: readonly UnreadableHistoryEntry[];
  onReplayHistory: (entry: MineSweeperHistoryEntry) => void;
  onDeleteHistoryEntry: (id: number) => void;
  onClearHistory: () => void;
}

export function HistoryPanel({
  state,
  bestTimeMs,
  dailyStreak,
  history,
  unreadableHistory,
  onReplayHistory,
  onDeleteHistoryEntry,
  onClearHistory,
}: HistoryPanelProps) {
  const t = useT();
  const corruptedItems = unreadableHistory.map((entry) => ({
    id: entry.id,
    title: t("app.history.corruptedEntry"),
    subtitle: t("app.history.corruptedSubtitle"),
    actionLabel: "",
    disabled: true,
    hideActionLabel: true,
  }));
  const wins = history.filter((e) => e.outcome === "win").length;

  return (
    <GameHistoryPanel
      stats={[
        { label: t("game.mineSweeper.history.played"), value: history.length },
        { label: t("game.mineSweeper.history.cleared"), value: wins, tone: "brand" },
        {
          label: t("game.mineSweeper.history.best", { grid: `${state.cols}×${state.rows}` }),
          value: bestTimeMs !== undefined ? formatExactTime(bestTimeMs) : "—",
          tone: "warn",
        },
        { label: t("game.mineSweeper.history.daily"), value: dailyStreak, tone: "warn" },
      ]}
      items={[
        ...history.map((entry) => {
          const time = formatExactTime(entry.elapsedMs);
          const hasBv = entry.threeBv > 0;
          const grid = `${entry.cols}×${entry.rows}`;
          const title =
            entry.outcome === "win"
              ? hasBv
                ? t("game.mineSweeper.history.itemWinBv", { time, threeBv: entry.threeBv })
                : t("game.mineSweeper.history.itemWin", { time })
              : hasBv
                ? t("game.mineSweeper.history.itemLoseBv", { time, threeBv: entry.threeBv })
                : t("game.mineSweeper.history.itemLose", { time });
          return {
            id: entry.id,
            title,
            subtitle: entry.noGuess
              ? t("game.mineSweeper.history.subtitleNoGuess", { seed: entry.seed, grid })
              : t("game.mineSweeper.history.subtitle", { seed: entry.seed, grid }),
            actionLabel:
              entry.moves && entry.moves.length > 0
                ? t("game.mineSweeper.history.replay")
                : t("game.mineSweeper.history.retry"),
          };
        }),
        ...corruptedItems,
      ]}
      emptyMessage={t("game.mineSweeper.history.empty")}
      onSelectItem={(id) => {
        const entry = history.find((e) => e.id === id);
        if (entry) onReplayHistory(entry);
      }}
      onDeleteItem={onDeleteHistoryEntry}
      onClearAll={onClearHistory}
    />
  );
}
