import { GameHistoryPanel } from "@/components";
import type { UnreadableHistoryEntry } from "@/lib/gamePersistence";
import { useT } from "@/i18n/react";
import type { LavaFountainHistoryRecord } from "../../engine";

export interface HistoryPanelProps {
  history: LavaFountainHistoryRecord[];
  unreadableHistory: readonly UnreadableHistoryEntry[];
  dailyStreak: number;
  onDeleteHistoryEntry: (id: number) => void;
  onClearHistory: () => Promise<void>;
  onReplaySeed: (record: LavaFountainHistoryRecord) => void;
}

type TopologyNameKey =
  | "game.lavaFountain.topology.name.cross"
  | "game.lavaFountain.topology.name.diagonal"
  | "game.lavaFountain.topology.name.burst";

const TOPOLOGY_NAME_KEY: Record<LavaFountainHistoryRecord["topology"], TopologyNameKey> = {
  cross: "game.lavaFountain.topology.name.cross",
  diagonal: "game.lavaFountain.topology.name.diagonal",
  burst: "game.lavaFountain.topology.name.burst",
};

type ModeKey =
  | "game.lavaFountain.mode.random"
  | "game.lavaFountain.mode.daily"
  | "game.lavaFountain.mode.campaign"
  | "game.lavaFountain.mode.forge";

const MODE_KEY: Record<LavaFountainHistoryRecord["mode"], ModeKey> = {
  random: "game.lavaFountain.mode.random",
  daily: "game.lavaFountain.mode.daily",
  campaign: "game.lavaFountain.mode.campaign",
  forge: "game.lavaFountain.mode.forge",
};

function isReplayable(item: LavaFountainHistoryRecord): boolean {
  return (
    item.mode === "daily" ||
    (item.mode === "campaign" && Boolean(item.campaignId)) ||
    (item.mode === "random" && (item.seed > 0 || Boolean(item.boardHex)))
  );
}

export function HistoryPanel({
  history,
  unreadableHistory,
  dailyStreak,
  onDeleteHistoryEntry,
  onClearHistory,
  onReplaySeed,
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
  const optimalWins = history.filter(
    (item) => item.parMoves !== null && item.moves <= item.parMoves,
  ).length;
  const bestMoves = history.length > 0 ? Math.min(...history.map((item) => item.moves)) : undefined;

  return (
    <GameHistoryPanel
      stats={[
        { label: t("game.lavaFountain.history.played"), value: history.length },
        { label: t("game.lavaFountain.history.optimal"), value: optimalWins, tone: "brand" },
        {
          label: t("game.lavaFountain.history.bestMoves"),
          value:
            bestMoves !== undefined
              ? t("game.lavaFountain.history.bestMovesValue", { moves: bestMoves })
              : "—",
          tone: "warn",
        },
        { label: t("game.lavaFountain.history.dailyStreak"), value: dailyStreak, tone: "warn" },
      ]}
      items={[
        ...history.map((item) => {
          const parText =
            item.parMoves !== null
              ? item.moves <= item.parMoves
                ? t("game.lavaFountain.history.parOptimal")
                : t("game.lavaFountain.history.parLabel", { par: item.parMoves })
              : "";
          const replayable = isReplayable(item);
          const title = `${item.rows}×${item.cols} · ${t(TOPOLOGY_NAME_KEY[item.topology])}${item.wrap ? t("game.lavaFountain.history.wrapSuffix") : ""} · ${t(MODE_KEY[item.mode])}`;
          const subtitle = `${t("game.lavaFountain.history.movesCount", { moves: item.moves })}${parText ? ` (${parText})` : ""} · ${(item.elapsedMs / 1000).toFixed(1)}s`;
          return {
            id: item.id,
            title,
            subtitle,
            actionLabel: replayable
              ? t("game.lavaFountain.history.replay")
              : t("game.lavaFountain.history.unavailable"),
            disabled: !replayable,
          };
        }),
        ...corruptedItems,
      ]}
      emptyMessage={t("game.lavaFountain.history.empty")}
      onSelectItem={(id) => {
        const entry = history.find((item) => item.id === id);
        if (entry && isReplayable(entry)) onReplaySeed(entry);
      }}
      onDeleteItem={onDeleteHistoryEntry}
      onClearAll={() => void onClearHistory()}
    />
  );
}
