import { useCallback, useMemo, useState } from "react";
import { GamePageFrame } from "@/components";
import type { SharePayload } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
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
import {
  buildMineSweeperShareUrl,
  buildMineSweeperSummaryText,
  buildMineWinAnnouncement,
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

  const shareMeta = useMemo(() => formatMineSweeperShareMeta(state), [state]);
  useShareMeta(shareMeta);
  const minesLeft = state.minesCount - state.flaggedCount;
  const isWin = state.status === "win";
  const isLose = state.status === "lose";
  const timerKey = `${state.seed}:${state.rows}:${state.cols}:${state.minesCount}:${state.firstClickIdx}:${state.status}:${session.isReviewing}`;

  const getSharePayload = useCallback((): SharePayload => {
    const href = typeof window !== "undefined" ? window.location.href : "";
    const url = buildMineSweeperShareUrl(state, href);
    return {
      title: shareMeta.title,
      text: buildMineSweeperSummaryText(state),
      url,
    };
  }, [state, shareMeta.title]);

  const placeAtTop =
    isLose &&
    state.explodedIdx >= 0 &&
    Math.floor(state.explodedIdx / state.cols) >= state.rows / 2;

  return (
    <GamePageFrame
      dataGame="mine-sweeper"
      desktopSidebar={false}
      uiPrefs={config}
      seedLabel={`#${state.seed}${session.isDaily ? " · Daily" : ""}`}
      storageAvailable={session.storageAvailable}
      historyCount={session.history.length}
      getShareSummary={getSharePayload}
      liveAnnouncement={session.announcement}
      topBar={{
        title: "Mine Sweeper",
        standalone,
        isDaily: session.isDaily,
        dailyTitle: "Play today's shared Daily board",
        onStartDaily: session.startDaily,
        newGameTitle: "Start a new random board (Shortcut: R)",
        onNewGame: handleNewGame,
        badges: state.noGuess ? (
          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-brand-line bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink sm:px-2.5">
            No-Guess
          </span>
        ) : undefined,
      }}
      guide={{
        title: "Mine Sweeper Guide & CSP Solver",
        ariaLabel: "How to play and solver guide",
        tooltip: "Rules, Chording & CSP Solver Guide",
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
          ? `Board Cleared in ${formatExactTime(state.elapsedMs)}!`
          : "Boom! Mine detonated",
        subtitle: isWin
          ? `3BV ${state.threeBv} · ${computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2)}/s · ${computeEfficiencyPct(state.threeBv, state.clicks)}% efficiency`
          : (state.lossDiagnosis?.summary ?? "Hit a mine — retry the same board or start fresh."),
        announcement: isWin
          ? buildMineWinAnnouncement(state)
          : `Boom! Mine detonated. ${state.lossDiagnosis?.summary ?? "Hit a mine."}`,
        getSharePayload,
        secondaryAction: !isWin ? { label: "Retry", onClick: session.retry } : undefined,
        primaryAction: { label: "New Game", onClick: handleNewGame },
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
