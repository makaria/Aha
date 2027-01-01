import { useCallback, useMemo, useState } from "react";
import { Button, GamePageFrame, SheetDialog } from "@/components";
import { useBoardFocusRequest } from "@/hooks/useBoardFocusRequest";
import type { ShareMode } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import { useGameCopy, useMessage, useT } from "@/i18n/react";
import { cn } from "@/lib";
import "./chat-noir.css";
import { shouldUseCanvas } from "./components/board/boardModel";
import { ChatNoirBoardStage } from "./components/board/ChatNoirPlayColumn";
import { ActionBar } from "./components/controls/ActionBar";
import { BoardsDialog } from "./components/dialogs/BoardsDialog";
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
  type SavedCustomBoard,
} from "./engine";
import { useChatNoirSession, type UrlSyncAdapter } from "./hooks/useChatNoirSession";

export interface ChatNoirViewProps {
  urlAdapter?: UrlSyncAdapter<ChatNoirSearch>;
  standalone?: boolean;
}

const DIFFICULTY_BADGE_TONE: Record<Difficulty, string> = {
  easy: "bg-brand-soft text-brand-ink border-brand-line",
  normal: "bg-subtle text-ink-secondary border-line",
  hard: "bg-warn-soft text-warn-ink border-warn-line",
};

function ChatNoirBoardsButton({
  savedBoards,
  storageAvailable,
  onPlaySaved,
  onEditSaved,
  onDeleteSaved,
  onStartFreshForge,
}: {
  savedBoards: readonly SavedCustomBoard[];
  storageAvailable: boolean;
  onPlaySaved: (saved: SavedCustomBoard) => void;
  onEditSaved: (saved: SavedCustomBoard, displayName: string) => void;
  onDeleteSaved: (id: string) => void;
  onStartFreshForge: () => void;
}) {
  const t = useT();
  const [boardsOpen, setBoardsOpen] = useState(false);

  return (
    <>
      <Button
        variant="secondary"
        className="min-h-9 min-w-9 shrink-0 whitespace-nowrap px-2 py-1 text-xs sm:px-2.5 sm:py-1.5"
        onClick={() => setBoardsOpen(true)}
        aria-label={t("game.chatNoir.boards.buttonAria")}
        title={t("game.chatNoir.boards.buttonTitle")}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4 w-4 shrink-0 text-ink-muted sm:h-3.5 sm:w-3.5"
        >
          <path d="M3 4.5A1.5 1.5 0 014.5 3h3A1.5 1.5 0 019 4.5v3A1.5 1.5 0 017.5 9h-3A1.5 1.5 0 013 7.5v-3zm8 0A1.5 1.5 0 0112.5 3h3A1.5 1.5 0 0117 4.5v3A1.5 1.5 0 0115.5 9h-3A1.5 1.5 0 0111 7.5v-3zm-8 8A1.5 1.5 0 014.5 11h3A1.5 1.5 0 019 12.5v3A1.5 1.5 0 017.5 17h-3A1.5 1.5 0 013 15.5v-3zm8 0a1.5 1.5 0 011.5-1.5h3a1.5 1.5 0 011.5 1.5v3a1.5 1.5 0 01-1.5 1.5h-3a1.5 1.5 0 01-1.5-1.5v-3z" />
        </svg>
        <span className={savedBoards.length > 0 ? "inline-flex items-center" : "hidden sm:inline"}>
          <span className="hidden sm:inline">{t("game.chatNoir.boards.button")}</span>
          {savedBoards.length > 0 && (
            <span className="tabular-nums">
              <span className="hidden sm:inline"> </span>({savedBoards.length})
            </span>
          )}
        </span>
      </Button>

      <SheetDialog
        open={boardsOpen}
        title={t("game.chatNoir.boards.dialogTitle")}
        onClose={() => setBoardsOpen(false)}
        size="lg"
        mobileOnly={false}
      >
        <BoardsDialog
          savedBoards={savedBoards}
          storageAvailable={storageAvailable}
          onPlaySaved={(saved) => {
            onPlaySaved(saved);
            setBoardsOpen(false);
          }}
          onEditSaved={(saved, displayName) => {
            onEditSaved(saved, displayName);
            setBoardsOpen(false);
          }}
          onDeleteSaved={onDeleteSaved}
          onStartFreshForge={() => {
            onStartFreshForge();
            setBoardsOpen(false);
          }}
        />
      </SheetDialog>
    </>
  );
}

export function ChatNoirView({ urlAdapter, standalone = false }: ChatNoirViewProps) {
  const t = useT();
  const gameCopy = useGameCopy(gameConfig);
  const isMobile = useMediaQuery("(max-width: 640px)");
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");
  const [mindPhase, setMindPhase] = useState<MindPhase>(1);
  const { focusRequest, requestFocus } = useBoardFocusRequest();

  const session = useChatNoirSession({
    urlAdapter,
    traceDisabled: false,
  });

  const handleNewGame = useCallback(() => {
    session.startNewGame();
  }, [session.startNewGame]);

  const { state, boardState, config, catDist } = session;
  const isForge = state.mode === "forge";
  const showEditControls = config.showEditMode || isForge;
  const effectiveShowHint = config.showActionBar && config.showHintButton;

  useGameShortcuts(
    {
      z: () => {
        if (!isForge && !session.isAutoTrapping) session.undo();
      },
      u: () => {
        if (!isForge && !session.isAutoTrapping) session.undo();
      },
      r: handleNewGame,
      d: session.describeBoard,
      j: () => requestFocus(state.cat.y * state.cols + state.cat.x),
      k: () => {
        if (isForge || session.isAutoTrapping) return;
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
  const statusBadge = isForge
    ? {
        text: t("game.chatNoir.status.editing", { walls: session.wallCount }),
        shortText: t("game.chatNoir.status.editingShort"),
        tone: "bg-warn-soft text-warn-ink border-warn-line",
      }
    : session.isAutoTrapping
      ? {
          text: t("game.chatNoir.status.autoTrapping", { moves: state.cursor }),
          shortText: t("game.chatNoir.status.autoTrappingShort", { moves: state.cursor }),
          tone: "bg-brand-soft text-brand-ink border-brand-line",
        }
      : state.status === "win"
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
  const liveAnnouncement = useMessage(session.announcement);

  return (
    <GamePageFrame
      dataGame="chat-noir"
      uiPrefs={{
        ...config,
        showActionBar: config.showActionBar || isForge || session.isAutoTrapping,
      }}
      seedLabel={
        state.seed > 0
          ? `#${state.seed}${session.isDaily ? t("game.chatNoir.status.dailySuffix") : ""}`
          : t("game.chatNoir.status.customBoard")
      }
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
        extraActions: showEditControls ? (
          <ChatNoirBoardsButton
            savedBoards={session.savedCustomBoards}
            storageAvailable={session.storageAvailable}
            onPlaySaved={session.playSavedBoard}
            onEditSaved={session.editSavedBoard}
            onDeleteSaved={session.deleteSavedCustomBoard}
            onStartFreshForge={session.startFreshForge}
          />
        ) : undefined,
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
          hintCellIdx={effectiveShowHint && !isForge ? session.hintCellIdx : null}
          onCellClick={session.playCell}
          focusRequest={focusRequest}
          isGenerating={session.isGenerating}
          generationProgress={session.generationProgress}
          generationKey={session.generationKey}
          catRevealKey={session.generationRevealKey}
          hideCat={session.isGenerating && config.showGenerationAnimation}
          forgeTool={session.forgeTool}
          isAutoTrapping={session.isAutoTrapping}
        />
      }
      gameOverBanner={{
        visible: !isForge && state.status !== "playing",
        tone: isWin ? "win" : "lose",
        placement: state.cat.y > state.rows / 2 ? "top" : "bottom",
        dismissKey: `${state.seed}:${state.cursor}:${state.status}`,
        title: isWin
          ? t("game.chatNoir.banner.winTitle", { moves: state.cursor })
          : t("game.chatNoir.banner.loseTitle"),
        subtitle: isWin
          ? session.autoTrapUsed
            ? t("game.chatNoir.banner.autoTrapWinSubtitle")
            : t("game.chatNoir.banner.winSubtitle")
          : session.autoTrapFailedFromStart
            ? t("game.chatNoir.banner.autoTrapLoseSubtitle")
            : t("game.chatNoir.banner.loseSubtitle", { moves: state.cursor }),
        announcement: isWin
          ? t("game.chatNoir.announce.bannerWin", { moves: state.cursor })
          : t("game.chatNoir.announce.bannerLose", { moves: state.cursor }),
        getSharePayload: getShareSummary,
        extraActions:
          config.showAutoTrap && !isWin && !session.autoTrapFailedFromStart
            ? [{ label: t("game.chatNoir.banner.autoTrap"), onClick: session.startAutoTrap }]
            : undefined,
        secondaryAction:
          !isWin || session.autoTrapUsed
            ? {
                label: t("game.chatNoir.banner.retry"),
                onClick: () => session.startNewGame({ seed: state.seed }),
              }
            : undefined,
        primaryAction: { label: t("app.gameOver.newGame"), onClick: handleNewGame },
      }}
      actionBar={
        <ActionBar
          mode={state.mode}
          boardIdentity={`${state.mode}:${state.seed}:${state.rows}x${state.cols}`}
          cursor={state.cursor}
          totalMoves={state.moves.length}
          status={state.status}
          catDist={catDist}
          wallCount={session.wallCount}
          playability={session.playability}
          forgeTool={session.forgeTool}
          suggestedSaveName={session.suggestedSaveName}
          canHint={state.status === "playing"}
          showHint={effectiveShowHint}
          showEdit={showEditControls}
          isAutoTrapping={session.isAutoTrapping}
          onEnterEdit={session.enterForge}
          onExitEdit={session.exitForgeToPlay}
          onSelectForgeTool={session.setForgeTool}
          onPlayFromForge={session.playFromForgeBoard}
          onClearForge={session.clearForge}
          onSaveCustomBoard={session.saveCurrentCustomBoard}
          onUndo={session.undo}
          onHint={session.requestHint}
          onStopAutoTrap={() => session.stopAutoTrap(true)}
          onRetry={() => session.startNewGame({ seed: state.seed })}
          getShareText={getShareText}
        />
      }
      replay={{
        cursor: isForge ? 0 : state.cursor,
        totalMoves: isForge ? 0 : state.moves.length,
        replayKey: `${state.mode}:${state.seed}:${state.difficulty}:${state.rows}x${state.cols}`,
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
