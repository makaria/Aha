import { GameHistoryPanel } from "@/components";
import type { UnreadableHistoryEntry } from "@/lib/gamePersistence";
import { useT } from "@/i18n/react";
import type { ChatNoirHistoryEntry, ChatNoirState, Difficulty } from "../../engine";

export interface HistoryPanelProps {
  state: ChatNoirState;
  bestMoves: number | undefined;
  dailyStreak: number;
  unreadableHistory: readonly UnreadableHistoryEntry[];
  history: ChatNoirHistoryEntry[];
  onReplayHistory: (entry: ChatNoirHistoryEntry) => void;
  onDeleteHistoryEntry: (id: number) => void;
  onClearHistory: () => void;
}

type DifficultyRawKey =
  | "game.chatNoir.difficulty.easy"
  | "game.chatNoir.difficulty.normal"
  | "game.chatNoir.difficulty.hard";

const DIFFICULTY_KEY: Record<Difficulty, DifficultyRawKey> = {
  easy: "game.chatNoir.difficulty.easy",
  normal: "game.chatNoir.difficulty.normal",
  hard: "game.chatNoir.difficulty.hard",
};

export function HistoryPanel({
  state,
  bestMoves,
  dailyStreak,
  history,
  onReplayHistory,
  onDeleteHistoryEntry,
  onClearHistory,
  unreadableHistory,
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
        { label: t("game.chatNoir.history.played"), value: history.length },
        { label: t("game.chatNoir.history.trapped"), value: wins, tone: "brand" },
        {
          label: t("game.chatNoir.history.best", { grid: `${state.rows}×${state.cols}` }),
          value: bestMoves !== undefined ? `${bestMoves}m` : "—",
          tone: "warn",
        },
        { label: t("game.chatNoir.history.dailyStreak"), value: dailyStreak, tone: "warn" },
      ]}
      items={[
        ...history.map((entry) => ({
          id: entry.id,
          title:
            entry.outcome === "win"
              ? t("game.chatNoir.history.itemWin", { moves: entry.movesCount })
              : t("game.chatNoir.history.itemLose", { moves: entry.movesCount }),
          subtitle: t("game.chatNoir.history.itemSubtitle", {
            seed: entry.seed,
            difficulty: t(DIFFICULTY_KEY[entry.difficulty]),
            grid: `${entry.rows}×${entry.cols}`,
          }),
          actionLabel: t("game.chatNoir.history.replay"),
        })),
        ...corruptedItems,
      ]}
      emptyMessage={t("game.chatNoir.history.empty")}
      onSelectItem={(id) => {
        const entry = history.find((e) => e.id === id);
        if (entry) onReplayHistory(entry);
      }}
      onDeleteItem={onDeleteHistoryEntry}
      onClearAll={onClearHistory}
    />
  );
}
