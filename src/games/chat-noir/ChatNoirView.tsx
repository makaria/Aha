import { useCallback, useMemo } from "react";
import { GamePageFrame, ReplayBar } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import "./chat-noir.css";
import { shouldUseCanvas } from "./components/board/boardModel";
import { ChatNoirPlayColumn } from "./components/board/ChatNoirPlayColumn";
import { ActionBar } from "./components/controls/ActionBar";
import { TopBar } from "./components/controls/TopBar";
import { GameOverBanner } from "./components/dialogs/GameOverBanner";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import {
  buildChatNoirShareUrl,
  computeBestMoves,
  computeDailyStreak,
  formatChatNoirShareMeta,
  formatShareSummary,
  type ChatNoirSearch,
} from "./engine";
import {
  NOOP_URL_ADAPTER,
  useChatNoirSession,
  type UrlSyncAdapter,
} from "./hooks/useChatNoirSession";

export interface ChatNoirViewProps {
  urlAdapter?: UrlSyncAdapter<ChatNoirSearch>;
  standalone?: boolean;
}

export function ChatNoirView({
  urlAdapter = NOOP_URL_ADAPTER,
  standalone = false,
}: ChatNoirViewProps) {
  const isMobile = useMediaQuery("(max-width: 640px)");
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");

  const session = useChatNoirSession({
    urlAdapter,
    traceDisabled: false,
  });

  const handleNewGame = useCallback(() => {
    session.startNewGame();
  }, [session.startNewGame]);

  useGameShortcuts({
    z: session.undo,
    u: session.undo,
    r: handleNewGame,
  });

  const { state, config, catDist } = session;
  const shareMeta = useMemo(() => formatChatNoirShareMeta(state), [state]);
  useShareMeta(shareMeta);
  const useCanvas = shouldUseCanvas(state.rows, state.cols, isMobile);

  const getShareText = useCallback(
    (mode: ShareMode) => {
      const href = typeof window !== "undefined" ? window.location.href : "";
      const url = buildChatNoirShareUrl(state, href);
      return mode === "link" ? url : formatShareSummary(state, url);
    },
    [state],
  );
  const getShareSummary = useCallback(() => getShareText("summary"), [getShareText]);

  return (
    <GamePageFrame
      dataGame="chat-noir"
      storageAvailable={session.storageAvailable}
      historyCount={session.history.length}
      getShareSummary={getShareSummary}
      liveAnnouncement={session.announcement}
      renderTopBar={({ sidebarOpen, sidebarTab, toggleSidebarTab }) => (
        <TopBar
          state={state}
          catDist={catDist}
          isDaily={session.isDaily}
          standalone={standalone}
          storageAvailable={session.storageAvailable}
          historyCount={session.history.length}
          sidebarOpen={sidebarOpen}
          sidebarTab={sidebarTab}
          onNewGame={handleNewGame}
          onStartDaily={session.startDaily}
          onToggleSidebarTab={toggleSidebarTab}
        />
      )}
      renderSettings={() => (
        <SettingsPanel
          state={state}
          config={config}
          useCanvas={useCanvas}
          onSelectDifficulty={session.selectDifficulty}
          onSelectGridSize={session.selectGridSize}
          onUpdateConfig={session.updateConfig}
        />
      )}
      renderHistory={(closeSheet) => (
        <HistoryPanel
          state={state}
          bestMoves={computeBestMoves(session.history, state.difficulty, state.rows, state.cols)}
          dailyStreak={computeDailyStreak(session.history)}
          history={session.history}
          onReplayHistory={(entry) => {
            session.loadFromHistory(entry);
            closeSheet();
          }}
          onClearHistory={() => void session.clearHistory()}
        />
      )}
    >
      <ChatNoirPlayColumn
        state={state}
        config={config}
        useCanvas={useCanvas}
        isDark={isDark}
        field={session.field}
        dagCells={session.dagCells}
        thoughtTrace={session.thoughtTrace}
        hintCellIdx={session.hintCellIdx}
        onCellClick={session.playCell}
        actionBar={
          <ActionBar
            cursor={state.cursor}
            totalMoves={state.moves.length}
            status={state.status}
            canHint={state.status === "playing"}
            onUndo={session.undo}
            onHint={session.requestHint}
            getShareText={getShareText}
          />
        }
        replayBar={
          <ReplayBar
            cursor={state.cursor}
            totalMoves={state.moves.length}
            replayKey={`${state.seed}:${state.difficulty}:${state.rows}x${state.cols}`}
            stepIntervalMs={320}
            onSeekStep={session.seek}
          />
        }
        gameOverBanner={
          <GameOverBanner
            state={state}
            onRetry={() => session.startNewGame({ seed: state.seed })}
            onNewGame={handleNewGame}
            getShareSummary={getShareSummary}
          />
        }
      />
    </GamePageFrame>
  );
}
