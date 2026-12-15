import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Button, MobileBottomBar, SheetDialog } from "@/components";
import { useShare, type SharePayload } from "@/hooks/useShare";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useShareMeta } from "@/hooks/useShareMeta";
import { cn } from "@/lib";
import "./mine-sweeper.css";
import { MineBoard, shouldUseCanvas, type MineBoardProps } from "./components/board/MineBoard";
import {
  CabinetPressingProvider,
  useCabinetPressingDispatch,
} from "./components/controls/CabinetPressingScope";
import { ClassicCabinetHeader } from "./components/controls/ClassicCabinetHeader";
import { MineSweeperReplayBar } from "./components/controls/MineSweeperReplayBar";
import { GuideDialog } from "./components/dialogs/GuideDialog";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import { SolverMindPanel } from "./components/panels/SolverMindPanel";
import {
  buildMineSweeperShareUrl,
  buildMineSweeperSummaryText,
  computeBestTimeMs,
  computeDailyStreak,
  computeEfficiencyPct,
  computeThreeBvPerSec,
  formatActionLabel,
  formatExactTime,
  formatMineSweeperShareMeta,
  PRESETS,
  type MineSweeperSearch,
} from "./engine";
import {
  NOOP_URL_ADAPTER,
  useMineSweeperSession,
  type UrlSyncAdapter,
} from "./hooks/useMineSweeperSession";

type ActiveSheet = "settings" | "history" | null;

export interface MineSweeperViewProps {
  urlAdapter?: UrlSyncAdapter<MineSweeperSearch>;
  /** Hide the page H1 when running inside the standalone offline HTML shell. */
  standalone?: boolean;
}

function MineSweeperGuideButton() {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        className="min-h-9 min-w-9 px-2 py-1 text-xs font-bold text-ink-secondary sm:min-h-0 sm:min-w-0 sm:py-1.5"
        onClick={() => setGuideOpen(true)}
        aria-label="How to play and solver guide"
        title="Rules, Chording & CSP Solver Guide"
      >
        ?
      </Button>
      <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}

function CabinetMineBoard(props: Omit<MineBoardProps, "onPressingChange">) {
  const setPressing = useCabinetPressingDispatch();
  return <MineBoard {...props} onPressingChange={setPressing} />;
}

function MineSweeperDock({
  storageAvailable,
  historyCount,
  getSharePayload,
  renderSettings,
  renderHistory,
}: {
  storageAvailable: boolean;
  historyCount: number;
  getSharePayload: () => SharePayload;
  renderSettings: () => ReactNode;
  renderHistory: (closeSheet: () => void) => ReactNode;
}) {
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const shareState = useShare<"summary">(getSharePayload, { preferNativeShare: true });
  const closeSheet = useCallback(() => setActiveSheet(null), []);

  return (
    <>
      <MobileBottomBar
        alwaysVisible
        className="w-full max-w-2xl"
        storageAvailable={storageAvailable}
        historyCount={historyCount}
        copied={Boolean(shareState.copiedMode)}
        onShare={() => void shareState.share("summary")}
        onOpenHistory={() => setActiveSheet("history")}
        onOpenSettings={() => setActiveSheet("settings")}
      />

      <SheetDialog
        open={activeSheet === "settings"}
        title="Settings"
        onClose={closeSheet}
        mobileOnly={false}
      >
        {activeSheet === "settings" ? renderSettings() : null}
      </SheetDialog>

      {storageAvailable && (
        <SheetDialog
          open={activeSheet === "history"}
          title="Play History"
          onClose={closeSheet}
          mobileOnly={false}
        >
          {activeSheet === "history" ? renderHistory(closeSheet) : null}
        </SheetDialog>
      )}
    </>
  );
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

  useGameShortcuts({
    r: handleNewGame,
    h: session.requestHint,
    f: handleToggleMode,
  });

  const { state, config } = session;
  const shareMeta = useMemo(() => formatMineSweeperShareMeta(state), [state]);
  useShareMeta(shareMeta);
  const minesLeft = state.minesCount - state.flaggedCount;
  const isWin = state.status === "win";
  const isLose = state.status === "lose";
  const presetLabel =
    state.preset === "custom" ? `${state.cols}×${state.rows}` : PRESETS[state.preset].label;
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

  return (
    <section data-game="mine-sweeper" className="flex flex-1 flex-col items-center gap-3">
      {/* Clean top header matching Aha! games (H1 hidden in standalone/PWA app mode) */}
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {!standalone && (
            <h1 className="hidden text-2xl font-bold tracking-tight text-ink sm:block [@media(display-mode:standalone)]:hidden">
              Mine Sweeper
            </h1>
          )}
          <span className="inline-flex shrink-0 items-center rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink-secondary shadow-xs">
            {presetLabel}
          </span>
          {state.noGuess && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-brand-line bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-ink">
              No-Guess
            </span>
          )}
          <span className="hidden font-mono text-xs text-ink-muted md:inline">
            #{state.seed}
            {session.isDaily ? " · Daily" : ""}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="secondary"
            aria-pressed={session.isDaily}
            title="Play today's shared Daily board"
            className={cn(
              "min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5",
              session.isDaily && "border-warn-line bg-warn-soft text-warn-ink",
            )}
            onClick={session.startDaily}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              className={cn("h-3.5 w-3.5", session.isDaily ? "text-warn-ink" : "text-ink-muted")}
            >
              <path
                fillRule="evenodd"
                d="M5.75 2a.75.75 0 01.75.75V4h7V2.75a.75.75 0 011.5 0V4h.25A2.75 2.75 0 0118 6.75v8.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25v-8.5A2.75 2.75 0 014.75 4H5V2.75A.75.75 0 015.75 2zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75z"
                clipRule="evenodd"
              />
            </svg>
            <span>Daily</span>
          </Button>
          <MineSweeperGuideButton />
        </div>
      </div>

      {/* Centerpiece & controls flex-1 wrapper so bottom dock stays anchored to viewport bottom */}
      <div className="flex w-full flex-1 flex-col items-center gap-3">
        {/* Centerpiece: Iconic Classic Minesweeper Cabinet */}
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
              activeHint={session.activeHint}
              showProbabilities={config.showProbabilities}
              showDeduced={config.showDeduced}
              showReplayAction={session.showReplayAction}
              onReveal={session.reveal}
              onFlag={session.flag}
              onChord={session.chord}
            />
          </div>
        </CabinetPressingProvider>

        {/* Compact Play & Result Strip directly below cabinet */}
        <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-secondary shadow-xs sm:flex-nowrap">
          <div className="order-1 flex shrink-0 items-center gap-1.5">
            <div
              role="group"
              aria-label="Tap action mode"
              className="inline-flex rounded-lg bg-subtle p-0.5"
            >
              <button
                type="button"
                aria-pressed={session.mode === "reveal"}
                title="Tap a tile to uncover it (Shortcut: F to switch)"
                onClick={() => session.setMode("reveal")}
                className={cn(
                  "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                  session.mode === "reveal"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                Reveal
              </button>
              <button
                type="button"
                aria-pressed={session.mode === "flag"}
                title="Tap a tile to place or remove a mine flag (Shortcut: F to switch)"
                onClick={() => session.setMode("flag")}
                className={cn(
                  "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                  session.mode === "flag"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                Flag
              </button>
            </div>

            <Button
              variant="secondary"
              className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
              onClick={session.requestHint}
              disabled={isWin || isLose}
              title="Highlight a logically deduced move (Shortcut: H)"
            >
              Hint
            </Button>
          </div>

          <div className="order-3 w-full min-w-0 text-center text-[11px] leading-snug sm:order-2 sm:w-auto sm:flex-1 sm:px-2 sm:text-left">
            {isWin && (
              <span className="font-semibold text-brand-ink">
                Cleared in {formatExactTime(state.elapsedMs)} · 3BV {state.threeBv} ·{" "}
                {computeThreeBvPerSec(state.threeBv, state.elapsedMs).toFixed(2)}/s ·{" "}
                {computeEfficiencyPct(state.threeBv, state.clicks)}% eff
              </span>
            )}
            {isLose && (
              <span className="font-medium text-warn-ink">
                {state.lossDiagnosis?.summary ?? "Mine detonated."}
              </span>
            )}
            {!isWin && !isLose && session.activeHint && (
              <span className="font-medium text-ink">{session.activeHint.reason}</span>
            )}
            {!isWin && !isLose && !session.activeHint && session.showReplayAction && (
              <span className="font-medium text-ink">
                {state.lastAction
                  ? `Step ${state.cursor}/${state.moves.length} · ${formatActionLabel(state.lastAction, state.cols)}${session.isReviewing ? " · Tap any tile to branch" : ""}`
                  : `Replay ready (0/${state.moves.length}) · Press Play or step forward`}
              </span>
            )}
            {!isWin && !isLose && !session.activeHint && !session.showReplayAction && (
              <span className="text-ink-muted">
                {session.mode === "flag"
                  ? "Flag mode: tap any covered tile to place or remove a flag (F to switch)"
                  : "Reveal mode: tap to uncover · Right-click or long-press to flag · Click number to chord"}
              </span>
            )}
          </div>

          {isLose && (
            <div className="order-2 flex shrink-0 items-center sm:order-3">
              <Button
                variant="primary"
                className="min-h-8 px-2.5 py-1 text-xs sm:min-h-0"
                onClick={session.retry}
              >
                Retry
              </Button>
            </div>
          )}
        </div>

        <MineSweeperReplayBar
          cursor={state.cursor}
          totalMoves={state.moves.length}
          replayKey={`${state.seed}:${state.rows}x${state.cols}:${state.minesCount}:${state.noGuess}:${state.moves[0] ?? -1}`}
          onSeekStep={session.seek}
        />

        {/* Optional 3-Stage Solver Mind trace */}
        {config.showSolverMind && (
          <div className="w-full max-w-2xl">
            <SolverMindPanel analysis={session.analysis} />
          </div>
        )}
      </div>

      {/* Reused Share / History / Settings dock themed to Mine Sweeper */}
      <MineSweeperDock
        storageAvailable={session.storageAvailable}
        historyCount={session.history.length}
        getSharePayload={getSharePayload}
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

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {session.announcement}
      </div>
    </section>
  );
}
