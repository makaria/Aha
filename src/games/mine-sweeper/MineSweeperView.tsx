import { useCallback, useMemo, useState } from "react";
import { GamePageFrame } from "@/components";
import type { SharePayload } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import { useGameCopy } from "@/i18n/gameCopy";
import { useMessage, useT } from "@/i18n/react";
import { cn } from "@/lib";
import "./mine-sweeper.css";
import {
  MineBoard,
  shouldUseCanvas,
  type BoardFocusRequest,
  type MineBoardProps,
} from "./components/board/MineBoard";
import { ActionBar } from "./components/controls/ActionBar";
import {
  CabinetPressingProvider,
  useCabinetPressingDispatch,
} from "./components/controls/CabinetPressingScope";
import { ClassicCabinetHeader } from "./components/controls/ClassicCabinetHeader";
import { GuideDialog } from "./components/dialogs/GuideDialog";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import { SolverMindPanel } from "./components/panels/SolverMindPanel";
import { gameConfig } from "./game.config";
import {
  buildMineSweeperShareUrl,
  buildMineSweeperSummaryText,
  computeBestTimeMs,
  computeDailyStreak,
  computeEfficiencyPct,
  computeThreeBvPerSec,
  formatExactTime,
  formatMineSweeperShareMeta,
  type MineSweeperSearch,
} from "./engine";
import {
  NOOP_URL_ADAPTER,
  useMineSweeperSession,
  type UrlSyncAdapter,
} from "./hooks/useMineSweeperSession";

export interface MineSweeperViewProps {
  urlAdapter?: UrlSyncAdapter<MineSweeperSearch>;
  /** Hide the page H1 when running inside the standalone offline HTML shell. */
  standalone?: boolean;
}

function CabinetMineBoard(props: Omit<MineBoardProps, "onPressingChange">) {
  const setPressing = useCabinetPressingDispatch();
  return <MineBoard {...props} onPressingChange={setPressing} />;
}

export function MineSweeperView({
  urlAdapter = NOOP_URL_ADAPTER,
  standalone = false,
}: MineSweeperViewProps) {
  const t = useT();
  const gameCopy = useGameCopy(gameConfig);
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");

  const session = useMineSweeperSession({ urlAdapter });

  const handleNewGame = useCallback(() => {
    session.startNewGame();
  }, [session.startNewGame]);

  const handleToggleMode = useCallback(() => {
    session.setMode((m) => (m === "reveal" ? "flag" : "reveal"));
  }, [session.setMode]);

  const { state, config } = session;
  const effectiveHint = config.showHintButton ? session.activeHint : null;

  const [focusRequest, setFocusRequest] = useState<BoardFocusRequest | null>(null);
  const requestFocus = useCallback((idx: number) => {
    setFocusRequest((prev) => ({ idx, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  useGameShortcuts(
    {
      r: handleNewGame,
      h: () => {
        if (config.showHintButton) session.requestHint();
      },
      f: handleToggleMode,
      d: session.describeBoard,
      j: () => {
        const hint = session.requestHint();
        if (hint) requestFocus(hint.cellIdx);
      },
    },
    { enabled: config.keyboardShortcuts !== false },
  );

  const shareMeta = useMemo(() => formatMineSweeperShareMeta(state, t), [state, t]);
  useShareMeta(shareMeta);
  const announcementMessage =
    typeof session.announcement === "string" ? null : session.announcement;
  const formattedAnnouncement = useMessage(announcementMessage);
  const liveAnnouncement =
    typeof session.announcement === "string" ? session.announcement : formattedAnnouncement;
  const lossSummary = useMessage(state.lossDiagnosis?.summary);
  const minesLeft = state.minesCount - state.flaggedCount;
  const isWin = state.status === "win";
  const isLose = state.status === "lose";
  const timerKey = `${state.seed}:${state.rows}:${state.cols}:${state.minesCount}:${state.firstClickIdx}:${state.status}:${session.isReviewing}`;

  const getSharePayload = useCallback((): SharePayload => {
    const href = typeof window !== "undefined" ? window.location.href : "";
    const url = buildMineSweeperShareUrl(state, href);
    return {
      title: shareMeta.title,
      text: buildMineSweeperSummaryText(state, t),
      url,
    };
  }, [state, shareMeta.title, t]);

  const placeAtTop =
    isLose &&
    state.explodedIdx >= 0 &&
    Math.floor(state.explodedIdx / state.cols) >= state.rows / 2;

  return (
    <GamePageFrame
      dataGame="mine-sweeper"
      desktopSidebar={false}
      uiPrefs={config}
      seedLabel={`#${state.seed}${session.isDaily ? t("game.mineSweeper.status.dailySuffix") : ""}`}
      storageAvailable={session.storageAvailable}
      historyCount={session.history.length}
      getShareSummary={getSharePayload}
      liveAnnouncement={liveAnnouncement}
      topBar={{
        title: gameCopy.title,
        standalone,
        isDaily: session.isDaily,
        dailyTitle: t("game.mineSweeper.topBar.dailyTitle"),
        onStartDaily: session.startDaily,
        newGameTitle: t("game.mineSweeper.topBar.newGameTitle"),
        onNewGame: handleNewGame,
        badges: state.noGuess ? (
          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-brand-line bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink sm:px-2.5">
            {t("game.mineSweeper.badge.noGuess")}
          </span>
        ) : undefined,
      }}
      guide={{
        title: t("game.mineSweeper.guide.title"),
        ariaLabel: t("game.mineSweeper.guide.ariaLabel"),
        tooltip: t("game.mineSweeper.guide.tooltip"),
        render: () => <GuideDialog />,
      }}
      board={
        <CabinetPressingProvider>
          <div
            className={cn(
              "ms-cabinet mx-auto flex max-w-full flex-col p-2 shadow-md md:-mx-2 md:max-w-[calc(100%+1rem)] lg:mx-auto lg:max-w-full lg:p-3",
              shouldUseCanvas(state.rows, state.cols) ? "w-full max-w-2xl" : "w-fit",
            )}
          >
            <ClassicCabinetHeader
              minesLeft={minesLeft}
              elapsedMs={state.elapsedMs}
              getCurrentElapsedMs={session.getCurrentElapsedMs}
              timerKey={timerKey}
              status={state.status}
              paused={session.isReviewing}
              onReset={handleNewGame}
            />

            <CabinetMineBoard
              state={state}
              mode={session.mode}
              isDark={isDark}
              analysis={session.analysis}
              activeHint={effectiveHint}
              showProbabilities={config.showProbabilities}
              showDeduced={config.showDeduced}
              showReplayAction={session.showReplayAction}
              onReveal={session.reveal}
              onFlag={session.flag}
              onChord={session.chord}
              focusRequest={focusRequest}
            />
          </div>
        </CabinetPressingProvider>
      }
      gameOverBanner={{
        visible: isWin || isLose,
        tone: isWin ? "win" : "lose",
        placement: placeAtTop ? "top" : "bottom",
        dismissKey: `${state.seed}:${state.rows}x${state.cols}:${state.minesCount}:${state.cursor}:${state.status}`,
        title: isWin
          ? t("game.mineSweeper.banner.winTitle", {
              time: formatExactTime(state.elapsedMs),
            })
          : t("game.mineSweeper.banner.loseTitle"),
        subtitle: isWin
          ? t("game.mineSweeper.banner.winSubtitle", {
              threeBv: state.threeBv,
              bvps: computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2),
              efficiency: computeEfficiencyPct(state.threeBv, state.clicks),
            })
          : state.lossDiagnosis
            ? lossSummary
            : t("game.mineSweeper.banner.loseSubtitle"),
        announcement: isWin
          ? t("game.mineSweeper.announce.win", {
              seconds: (state.elapsedMs / 1000).toFixed(2),
            })
          : `${t("game.mineSweeper.banner.loseTitle")}. ${
              state.lossDiagnosis ? lossSummary : t("game.mineSweeper.announce.hitMine")
            }`,
        getSharePayload,
        secondaryAction: !isWin
          ? { label: t("game.mineSweeper.action.retry"), onClick: session.retry }
          : undefined,
        primaryAction: { label: t("app.gameOver.newGame"), onClick: handleNewGame },
      }}
      actionBar={
        <ActionBar
          state={state}
          mode={session.mode}
          activeHint={effectiveHint}
          showReplayAction={session.showReplayAction}
          isReviewing={session.isReviewing}
          showHint={config.showHintButton}
          onChangeMode={session.setMode}
          onRequestHint={session.requestHint}
          onRetry={session.retry}
        />
      }
      replay={{
        cursor: state.cursor,
        totalMoves: state.moves.length,
        replayKey: `${state.seed}:${state.rows}x${state.cols}:${state.minesCount}:${state.noGuess}:${state.moves[0] ?? -1}`,
        onSeekStep: session.seek,
      }}
      inspector={
        config.showSolverMind ? <SolverMindPanel analysis={session.analysis} /> : undefined
      }
      renderSettings={() => (
        <SettingsPanel
          state={state}
          config={config}
          onSelectPreset={session.selectPreset}
          onSelectCustomBoard={session.selectCustomBoard}
          onToggleNoGuess={session.toggleNoGuess}
          onUpdateConfig={session.updateConfig}
        />
      )}
      renderHistory={(closeSheet) => (
        <HistoryPanel
          state={state}
          bestTimeMs={computeBestTimeMs(
            session.history,
            state.preset,
            state.rows,
            state.cols,
            state.minesCount,
          )}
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
