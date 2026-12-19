import { useCallback, useMemo, useState } from "react";
import { GamePageFrame } from "@/components";
import type { ShareMode } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import { useGameCopy } from "@/i18n/gameCopy";
import { useMessage, useT } from "@/i18n/react";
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
import { gameConfig } from "./game.config";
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
  const t = useT();
  const gameCopy = useGameCopy(gameConfig);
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

  const { state, boardState, config, catDist } = session;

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
  const shareMeta = useMemo(() => formatChatNoirShareMeta(state, t), [state, t]);
  useShareMeta(shareMeta);
  const useCanvas = shouldUseCanvas(boardState.rows, boardState.cols, isMobile);

  const getShareText = useCallback(
    (mode: ShareMode) => {
      const href = typeof window !== "undefined" ? window.location.href : "";
      const url = buildChatNoirShareUrl(state, href);
      return mode === "link" ? url : formatShareSummary(state, url, t);
    },
    [state, t],
  );
  const getShareSummary = useCallback(() => getShareText("summary"), [getShareText]);

  const strategy = AI_STRATEGIES[state.difficulty];
  const difficultyLabel = t(strategy.labelKey);
  const algorithmName = t(strategy.algorithmNameKey);
  const distText = Number.isFinite(catDist) ? String(catDist) : "∞";
  const statusBadge =
    state.status === "win"
      ? {
          text: t("game.chatNoir.status.win", { moves: state.cursor }),
          shortText: t("game.chatNoir.status.winShort", { moves: state.cursor }),
          tone: "bg-brand-soft text-brand-ink border-brand-line",
        }
      : state.status === "lose"
        ? {
            text: t("game.chatNoir.status.lose"),
            shortText: t("game.chatNoir.status.loseShort"),
            tone: "bg-warn-soft text-warn-ink border-warn-line",
          }
        : {
            text: t("game.chatNoir.status.playing", { moves: state.cursor, dist: distText }),
            shortText: t("game.chatNoir.status.playingShort", {
              moves: state.cursor,
              dist: distText,
            }),
            tone: "bg-subtle text-ink-secondary border-line",
          };

  const isWin = state.status === "win";
  const announcementMessage =
    typeof session.announcement === "string" ? null : session.announcement;
  const formattedAnnouncement = useMessage(announcementMessage);
  const liveAnnouncement =
    typeof session.announcement === "string" ? session.announcement : formattedAnnouncement;

  return (
    <GamePageFrame
      dataGame="chat-noir"
      uiPrefs={config}
      seedLabel={`#${state.seed}${session.isDaily ? t("game.chatNoir.status.dailySuffix") : ""}`}
      storageAvailable={session.storageAvailable}
      historyCount={session.history.length}
      getShareSummary={getShareSummary}
      liveAnnouncement={liveAnnouncement}
      topBar={{
        title: gameCopy.title,
        standalone,
        isDaily: session.isDaily,
        dailyTitle: session.isDaily
          ? t("game.chatNoir.topBar.dailyActive")
          : t("game.chatNoir.topBar.dailyIdle"),
        onStartDaily: session.startDaily,
        newGameTitle: t("game.chatNoir.topBar.newGameTitle"),
        onNewGame: handleNewGame,
        badges: (
          <>
            <span
              className={cn(
                "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold",
                DIFFICULTY_BADGE_TONE[state.difficulty],
              )}
              title={t("game.chatNoir.topBar.difficultyTitle", {
                difficulty: difficultyLabel,
                algorithm: algorithmName,
              })}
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
        title: t("game.chatNoir.guide.title"),
        ariaLabel: t("game.chatNoir.guide.ariaLabel"),
        tooltip: t("game.chatNoir.guide.tooltip"),
        render: () => <GuideDialog />,
      }}
      board={
        <ChatNoirBoardStage
          state={boardState}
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
          isGenerating={session.isGenerating}
          generationProgress={session.generationProgress}
          generationKey={session.generationKey}
          catRevealKey={session.generationRevealKey}
          hideCat={session.isGenerating && config.showGenerationAnimation}
        />
      }
      gameOverBanner={{
        visible: state.status !== "playing",
        tone: isWin ? "win" : "lose",
        placement: state.cat.y > state.rows / 2 ? "top" : "bottom",
        dismissKey: `${state.seed}:${state.cursor}:${state.status}`,
        title: isWin
          ? t("game.chatNoir.banner.winTitle", { moves: state.cursor })
          : t("game.chatNoir.banner.loseTitle"),
        subtitle: isWin
          ? t("game.chatNoir.banner.winSubtitle")
          : t("game.chatNoir.banner.loseSubtitle", { moves: state.cursor }),
        announcement: isWin
          ? t("game.chatNoir.announce.bannerWin", { moves: state.cursor })
          : t("game.chatNoir.announce.bannerLose", { moves: state.cursor }),
        getSharePayload: getShareSummary,
        secondaryAction: !isWin
          ? {
              label: t("game.chatNoir.banner.retry"),
              onClick: () => session.startNewGame({ seed: state.seed }),
            }
          : undefined,
        primaryAction: { label: t("app.gameOver.newGame"), onClick: handleNewGame },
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
          onRetry={() => session.startNewGame({ seed: state.seed })}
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
          unreadableHistory={session.unreadableHistory}
          onReplayHistory={(entry) => {
            session.loadFromHistory(entry);
            closeSheet();
          }}
          onDeleteHistoryEntry={(id) => void session.deleteHistoryEntry(id)}
          onClearHistory={() => void session.clearHistory()}
        />
      )}
    />
  );
}
