import { useCallback, useMemo, useState } from "react";
import { GamePageFrame } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import { cn } from "@/lib";
import "./chat-noir.css";
import { shouldUseCanvas } from "./components/board/boardModel";
import { ChatNoirBoardStage } from "./components/board/ChatNoirPlayColumn";
import type { ChatNoirFocusRequest } from "./components/board/HexBoard";
import { ActionBar } from "./components/controls/ActionBar";
import { GuideDialog } from "./components/dialogs/GuideDialog";
import { CatMindPanel, type MindPhase } from "./components/panels/CatMindPanel";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import {
  AI_STRATEGIES,
  buildChatNoirShareUrl,
  computeBestMoves,
  computeDailyStreak,
  formatChatNoirShareMeta,
  formatShareSummary,
  type ChatNoirSearch,
  type Difficulty,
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

const DIFFICULTY_BADGE_TONE: Record<Difficulty, string> = {
  easy: "bg-brand-soft text-brand-ink border-brand-line",
  normal: "bg-subtle text-ink-secondary border-line",
  hard: "bg-warn-soft text-warn-ink border-warn-line",
};

export function ChatNoirView({
  urlAdapter = NOOP_URL_ADAPTER,
  standalone = false,
}: ChatNoirViewProps) {
  const isMobile = useMediaQuery("(max-width: 640px)");
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");
  const [mindPhase, setMindPhase] = useState<MindPhase>(1);
  const [focusRequest, setFocusRequest] = useState<ChatNoirFocusRequest | null>(null);
  const requestFocus = useCallback((idx: number) => {
    setFocusRequest((prev) => ({ idx, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const session = useChatNoirSession({
    urlAdapter,
    traceDisabled: false,
  });

  const handleNewGame = useCallback(() => {
    session.startNewGame();
  }, [session.startNewGame]);

  const { state, config, catDist } = session;

  useGameShortcuts(
    {
      z: session.undo,
      u: session.undo,
      r: handleNewGame,
      d: session.describeBoard,
      j: () => requestFocus(state.cat.y * state.cols + state.cat.x),
      k: () => {
        const hint = session.requestHint();
        if (hint !== null) requestFocus(hint);
      },
    },
    { enabled: config.keyboardShortcuts !== false },
  );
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

  const difficultyLabel = AI_STRATEGIES[state.difficulty].label;
  const distText = Number.isFinite(catDist) ? String(catDist) : "∞";
  const statusBadge =
    state.status === "win"
      ? {
          text: `Trapped in ${state.cursor}m`,
          shortText: `Win · ${state.cursor}m`,
          tone: "bg-brand-soft text-brand-ink border-brand-line",
        }
      : state.status === "lose"
        ? {
            text: "Neko escaped!",
            shortText: "Escaped",
            tone: "bg-warn-soft text-warn-ink border-warn-line",
          }
        : {
            text: `Moves: ${state.cursor} · Dist: ${distText}`,
            shortText: `${state.cursor}m · d=${distText}`,
            tone: "bg-subtle text-ink-secondary border-line",
          };

  const isWin = state.status === "win";

  return (
    <GamePageFrame
      dataGame="chat-noir"
      uiPrefs={config}
      seedLabel={`#${state.seed}${session.isDaily ? " · Daily" : ""}`}
      storageAvailable={session.storageAvailable}
      historyCount={session.history.length}
      getShareSummary={getShareSummary}
      liveAnnouncement={session.announcement}
      topBar={{
        title: "Chat Noir",
        standalone,
        isDaily: session.isDaily,
        dailyTitle: session.isDaily
          ? "Playing today's Daily Challenge (click to restart)"
          : "Play today's shared Daily Challenge",
        onStartDaily: session.startDaily,
        newGameTitle: "Start a new random board (Shortcut: R)",
        onNewGame: handleNewGame,
        badges: (
          <>
            <span
              className={cn(
                "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold",
                DIFFICULTY_BADGE_TONE[state.difficulty],
              )}
              title={`Difficulty: ${difficultyLabel} (${AI_STRATEGIES[state.difficulty].algorithmName})`}
            >
              {difficultyLabel}
            </span>
            <span
              className={cn(
                "inline-flex min-w-0 items-center truncate rounded-full border px-2 py-0.5 text-xs font-semibold sm:px-2.5",
                statusBadge.tone,
              )}
            >
              <span className="md:hidden">{statusBadge.shortText}</span>
              <span className="hidden md:inline">{statusBadge.text}</span>
            </span>
          </>
        ),
      }}
      guide={{
        title: "How to Play & Algorithms",
        ariaLabel: "How to play and algorithm guide",
        tooltip: "Strategy & Algorithm Guide",
        render: () => <GuideDialog />,
      }}
      board={
        <ChatNoirBoardStage
          state={state}
          config={config}
          useCanvas={useCanvas}
          isDark={isDark}
          field={session.field}
          dagCells={session.dagCells}
          thoughtTrace={useCanvas ? null : session.thoughtTrace}
          mindPhase={mindPhase}
          hintCellIdx={config.showHintButton ? session.hintCellIdx : null}
          onCellClick={session.playCell}
          focusRequest={focusRequest}
        />
      }
      gameOverBanner={{
        visible: state.status !== "playing",
        tone: isWin ? "win" : "lose",
        placement: state.cat.y > state.rows / 2 ? "top" : "bottom",
        dismissKey: `${state.seed}:${state.cursor}:${state.status}`,
        title: isWin
          ? `Poor Neko! Trapped in ${state.cursor} moves`
          : "Neko escaped! Free at last!",
        subtitle: isWin
          ? "Every escape route on the board is sealed."
          : `Neko bounded off the edge after ${state.cursor} moves.`,
        announcement: isWin
          ? `Poor Neko! Trapped in ${state.cursor} moves.`
          : `Neko escaped after ${state.cursor} moves.`,
        getSharePayload: getShareSummary,
        secondaryAction: !isWin
          ? { label: "Retry", onClick: () => session.startNewGame({ seed: state.seed }) }
          : undefined,
        primaryAction: { label: "New Game", onClick: handleNewGame },
      }}
      actionBar={
        <ActionBar
          cursor={state.cursor}
          totalMoves={state.moves.length}
          status={state.status}
          canHint={state.status === "playing"}
          showHint={config.showHintButton}
          onUndo={session.undo}
          onHint={session.requestHint}
          getShareText={getShareText}
        />
      }
      replay={{
        cursor: state.cursor,
        totalMoves: state.moves.length,
        replayKey: `${state.seed}:${state.difficulty}:${state.rows}x${state.cols}`,
        stepIntervalMs: 320,
        onSeekStep: session.seek,
      }}
      inspector={
        !useCanvas ? (
          <CatMindPanel
            trace={session.thoughtTrace}
            phase={mindPhase}
            onPhaseChange={setMindPhase}
          />
        ) : undefined
      }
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
    />
  );
}
