import { useCallback, useState } from "react";
import { Button, GamePageFrame, SheetDialog } from "@/components";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import type { UrlSyncAdapter } from "@/hooks/useGameSession";
import { useShareMeta } from "@/hooks/useShareMeta";
import { cn } from "@/lib";
import { TotemBoard } from "./components/board/TotemBoard";
import { ActionBar } from "./components/controls/ActionBar";
import { BoardsDialog } from "./components/dialogs/BoardsDialog";
import { GuideDialog } from "./components/dialogs/GuideDialog";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import { TotemMindPanel } from "./components/panels/TotemMindPanel";
import {
  buildLavaFountainShareUrl,
  CAMPAIGN_LEVELS,
  findCampaignLevel,
  type GameMode,
  type LavaFountainSearchParams,
  type LavaFountainState,
  type SavedForgedBoard,
  type TotemBoardConfig,
} from "./engine";
import { useLavaFountainSession } from "./hooks/useLavaFountainSession";
import "./lava-fountain.css";

export interface LavaFountainViewProps {
  urlAdapter: UrlSyncAdapter<LavaFountainSearchParams>;
  standalone?: boolean;
}

const TOPOLOGY_SHORT: Record<LavaFountainState["config"]["topology"], string> = {
  cross: "Cross",
  diagonal: "Diag",
  burst: "3×3",
};

function LavaFountainBoardsButton({
  activeCampaignId,
  config,
  savedForgedBoards,
  storageAvailable,
  onPlayTrial,
  onEditTrial,
  onPlaySaved,
  onEditSaved,
  onDeleteSaved,
}: {
  activeCampaignId: string | null;
  config: TotemBoardConfig;
  savedForgedBoards: readonly SavedForgedBoard[];
  storageAvailable: boolean;
  onPlayTrial: (mode: GameMode, id: string) => void;
  onEditTrial: (cfg: TotemBoardConfig, board: readonly number[], name?: string) => void;
  onPlaySaved: (saved: SavedForgedBoard) => void;
  onEditSaved: (cfg: TotemBoardConfig, board: readonly number[], name?: string) => void;
  onDeleteSaved: (id: string) => void;
}) {
  const [boardsOpen, setBoardsOpen] = useState(false);

  return (
    <>
      <Button
        variant="secondary"
        className="min-h-9 min-w-9 shrink-0 whitespace-nowrap px-2 py-1 text-xs sm:min-h-0 sm:min-w-0 sm:px-2.5 sm:py-1.5"
        onClick={() => setBoardsOpen(true)}
        aria-label="Open Shaman Trials and Forged Boards"
        title="Browse Shaman Trials & Saved Forged Boards"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4 w-4 shrink-0 text-ink-muted sm:h-3.5 sm:w-3.5"
        >
          <path d="M3 4.5A1.5 1.5 0 014.5 3h3A1.5 1.5 0 019 4.5v3A1.5 1.5 0 017.5 9h-3A1.5 1.5 0 013 7.5v-3zm8 0A1.5 1.5 0 0112.5 3h3A1.5 1.5 0 0117 4.5v3A1.5 1.5 0 0115.5 9h-3A1.5 1.5 0 0111 7.5v-3zm-8 8A1.5 1.5 0 014.5 11h3A1.5 1.5 0 019 12.5v3A1.5 1.5 0 017.5 17h-3A1.5 1.5 0 013 15.5v-3zm8 0a1.5 1.5 0 011.5-1.5h3a1.5 1.5 0 011.5 1.5v3a1.5 1.5 0 01-1.5 1.5h-3a1.5 1.5 0 01-1.5-1.5v-3z" />
        </svg>
        <span
          className={savedForgedBoards.length > 0 ? "inline-flex items-center" : "hidden sm:inline"}
        >
          <span className="hidden sm:inline">Boards</span>
          {savedForgedBoards.length > 0 && (
            <span className="tabular-nums">
              <span className="hidden sm:inline"> </span>({savedForgedBoards.length})
            </span>
          )}
        </span>
      </Button>

      <SheetDialog
        open={boardsOpen}
        title="Trials & Forged Boards"
        onClose={() => setBoardsOpen(false)}
        size="lg"
        mobileOnly={false}
      >
        <BoardsDialog
          initialTab="trials"
          activeCampaignId={activeCampaignId}
          savedForgedBoards={savedForgedBoards}
          storageAvailable={storageAvailable}
          onPlayTrial={(id) => {
            onPlayTrial("campaign", id);
            setBoardsOpen(false);
          }}
          onEditTrial={(level) => {
            onEditTrial(level.config, level.board, `${level.name} (Forged)`);
            setBoardsOpen(false);
          }}
          onPlaySaved={(saved) => {
            onPlaySaved(saved);
            setBoardsOpen(false);
          }}
          onEditSaved={(saved) => {
            onEditSaved(saved.config, saved.board, `${saved.name} (Copy)`);
            setBoardsOpen(false);
          }}
          onDeleteSaved={onDeleteSaved}
          onStartFreshForge={() => {
            onEditTrial(config, Array.from<number>({ length: config.rows * config.cols }).fill(0));
            setBoardsOpen(false);
          }}
        />
      </SheetDialog>
    </>
  );
}

export function LavaFountainView({ urlAdapter, standalone = false }: LavaFountainViewProps) {
  useDocumentTitle("Lava Fountain · Aha!");

  const {
    state,
    prefs,
    history,
    dailyStreak,
    savedForgedBoards,
    suggestedSaveName,
    storageAvailable,
    litCount,
    replayHighlightIdx,
    hintMode,
    setHintMode,
    hintSolutionIndex,
    solverResult,
    solving,
    activeOptimalSolution,
    updatePrefs,
    handleToggleCell,
    handleSeek,
    handleReset,
    startNewRandomGame,
    updateBoardConfig,
    editBoardInForge,
    editCurrentBoard,
    exitForgeToPlay,
    playSavedBoard,
    loadFromHistory,
    saveCurrentForgedBoard,
    deleteSavedForgedBoard,
    startMode,
    handlePlayFromForge,
    cycleOptimalHint,
    clearHistory,
    announcement,
    describeBoard,
  } = useLavaFountainSession({ urlAdapter });

  const getShareSummary = useCallback(() => {
    const href = typeof window !== "undefined" ? window.location.href : "";
    const shareUrl = buildLavaFountainShareUrl(state, href);
    const parPart = state.parMoves !== null ? ` (Par ${state.parMoves})` : "";
    return `Lava Fountain ${state.config.rows}×${state.config.cols} · ${state.cursor} moves${parPart}\n${shareUrl}`.trim();
  }, [state]);

  useShareMeta({
    title: "Lava Fountain · Aha!",
    description: "Quell the Shaman's fiery totems with Water magic in this GF(2) Lights Out trial.",
  });

  const [focusRequest, setFocusRequest] = useState<{ idx: number; nonce: number } | null>(null);
  const requestFocus = useCallback((idx: number) => {
    setFocusRequest((prev) => ({ idx, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  useGameShortcuts(
    {
      d: describeBoard,
      j: () => {
        const solution =
          (hintMode === "optimal" ? activeOptimalSolution : null) ??
          solverResult?.optimalSolution ??
          null;
        if (solution) {
          const target = solution.findIndex((v) => v === 1);
          if (target >= 0) {
            if (hintMode !== "optimal") cycleOptimalHint();
            requestFocus(target);
            return;
          }
        }
        const lit = state.board.findIndex((v) => v === 1);
        if (lit >= 0) requestFocus(lit);
      },
    },
    { enabled: prefs.keyboardShortcuts !== false },
  );

  const isDaily = state.mode === "daily";
  const activeLevel = state.campaignId ? findCampaignLevel(state.campaignId) : undefined;
  const nextCampaignLevel = activeLevel
    ? CAMPAIGN_LEVELS[
        (CAMPAIGN_LEVELS.findIndex((l) => l.id === activeLevel.id) + 1) % CAMPAIGN_LEVELS.length
      ]
    : undefined;
  const isOptimal = state.parMoves !== null && state.cursor <= state.parMoves;

  const configLabel = activeLevel
    ? activeLevel.name
    : `${state.config.rows}×${state.config.cols} · ${TOPOLOGY_SHORT[state.config.topology]}${state.config.wrap ? " · Wrap" : ""}`;
  const statusTone =
    state.status === "won" && state.mode !== "forge"
      ? "bg-brand-soft text-brand-ink border-brand-line"
      : state.mode === "forge"
        ? "bg-warn-soft text-warn-ink border-warn-line"
        : "bg-subtle text-ink-secondary border-line";
  const statusText =
    state.mode === "forge"
      ? `Forge · ${litCount} lit`
      : state.status === "won"
        ? `Calmed in ${state.cursor}m`
        : `Fire: ${litCount} · Moves: ${state.cursor}${state.parMoves !== null ? ` / ${state.parMoves}` : ""}`;
  const statusShort =
    state.mode === "forge"
      ? "Forge"
      : state.status === "won"
        ? `Win · ${state.cursor}m`
        : `${litCount} Fire · ${state.cursor}m`;
  const showStatusBadge = state.mode === "forge" || state.status === "won";

  return (
    <GamePageFrame
      dataGame="lava-fountain"
      uiPrefs={{ ...prefs, showActionBar: prefs.showActionBar || state.mode === "forge" }}
      seedLabel={state.seed > 0 ? `#${state.seed}${isDaily ? " · Daily" : ""}` : undefined}
      storageAvailable={storageAvailable}
      historyCount={history.length}
      getShareSummary={getShareSummary}
      liveAnnouncement={announcement}
      topBar={{
        title: "Lava Fountain",
        standalone,
        isDaily,
        dailyTitle: isDaily
          ? "Playing today's Daily Trial (click to restart)"
          : "Play today's shared Daily Trial",
        onStartDaily: () => startMode("daily"),
        newGameTitle: "Start a fresh random board (Shortcut: N)",
        onNewGame: () => startNewRandomGame(),
        badges: (
          <span className="inline-flex min-w-0 items-center truncate rounded-full border border-brand-line bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink">
            {configLabel}
          </span>
        ),
        extraActions: (
          <LavaFountainBoardsButton
            activeCampaignId={state.campaignId}
            config={state.config}
            savedForgedBoards={savedForgedBoards}
            storageAvailable={storageAvailable}
            onPlayTrial={startMode}
            onEditTrial={editBoardInForge}
            onPlaySaved={playSavedBoard}
            onEditSaved={editBoardInForge}
            onDeleteSaved={deleteSavedForgedBoard}
          />
        ),
      }}
      guide={{
        title: "Lava Fountain Guide",
        ariaLabel: "How to play and rules guide",
        tooltip: "Rules & Guide",
        render: () => <GuideDialog />,
      }}
      board={
        <div className="lf-altar relative mx-auto flex w-full max-w-[548px] flex-col gap-2.5 rounded-2xl p-2.5 sm:p-3.5">
          {/* Integrated Shamanic Shrine Rune Header */}
          <div className="flex items-center justify-between gap-2 px-1 text-xs">
            <div className="lf-rune-counter lf-fire-counter flex items-center gap-2 rounded-lg px-2.5 py-1">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500 shadow-[0_0_8px_#f97316]"
              />
              <span className="font-mono font-bold tracking-wider">
                {String(litCount).padStart(2, "0")}
              </span>
              <span className="text-[10px] tracking-wide uppercase">Fire</span>
            </div>

            {showStatusBadge ? (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold sm:px-2.5",
                  statusTone,
                )}
              >
                <span className="sm:hidden">{statusShort}</span>
                <span className="hidden sm:inline">{statusText}</span>
              </span>
            ) : (
              <div className="lf-shrine-title hidden text-[11px] font-semibold tracking-widest uppercase sm:block">
                Maelstrom Shrine
              </div>
            )}

            <div className="lf-rune-counter lf-water-counter flex items-center gap-1.5 rounded-lg px-2.5 py-1">
              <span className="text-[10px] tracking-wide uppercase">Moves</span>
              <span className="font-mono font-bold tracking-wider">
                {String(state.cursor).padStart(2, "0")}
              </span>
              {state.parMoves !== null && state.mode !== "forge" && (
                <span className="font-mono text-[10px]">/{state.parMoves}</span>
              )}
            </div>
          </div>

          <TotemBoard
            board={state.board}
            clickedParity={state.clickedParity}
            config={state.config}
            status={state.status}
            isForge={state.mode === "forge"}
            hintMode={hintMode}
            activeOptimalSolution={activeOptimalSolution}
            showHoverFootprint={prefs.showHoverFootprint}
            showClickParity={prefs.showClickParity}
            replayHighlightIdx={replayHighlightIdx}
            onToggleCell={handleToggleCell}
            focusRequest={focusRequest}
          />
        </div>
      }
      gameOverBanner={{
        visible: state.status === "won" && state.mode !== "forge",
        tone: "win",
        placement: "bottom",
        dismissKey: `${state.mode}:${state.seed}:${state.campaignId ?? ""}:${state.finishedAt ?? 0}`,
        title: `Totems Calmed! ${isOptimal ? "Optimal Par!" : ""}`,
        subtitle: (
          <>
            Solved in <strong>{state.cursor}</strong> moves
            {state.parMoves !== null ? ` (Par ${state.parMoves})` : ""} ·{" "}
            {(state.elapsedMs / 1000).toFixed(1)}s
          </>
        ),
        announcement:
          state.mode !== "forge"
            ? `All totems calmed in ${state.cursor} moves${isOptimal ? " with optimal par" : ""}!`
            : undefined,
        getSharePayload: getShareSummary,
        primaryAction:
          state.mode === "campaign" && nextCampaignLevel
            ? { label: "Next Trial", onClick: () => startMode("campaign", nextCampaignLevel.id) }
            : { label: "New Game", onClick: () => startNewRandomGame() },
      }}
      actionBar={
        <ActionBar
          state={state}
          litCount={litCount}
          hintMode={hintMode}
          hintSolutionIndex={hintSolutionIndex}
          solverResult={solverResult}
          solving={solving}
          suggestedSaveName={suggestedSaveName}
          showHint={prefs.showHintButton}
          onEnterEdit={editCurrentBoard}
          onExitEdit={exitForgeToPlay}
          onPlayFromForge={handlePlayFromForge}
          onSaveForgedBoard={saveCurrentForgedBoard}
          onReset={handleReset}
          onCycleOptimalHint={cycleOptimalHint}
          getShareSummary={getShareSummary}
        />
      }
      replay={{
        cursor: state.mode === "forge" ? 0 : state.cursor,
        totalMoves: state.mode === "forge" ? 0 : state.moves.length,
        replayKey: `${state.mode}:${state.seed}:${state.dailyDate ?? ""}:${state.campaignId ?? ""}:${state.config.rows}x${state.config.cols}:${state.config.topology}:${state.config.wrap}:${state.moves[0]?.index ?? -1}`,
        onSeekStep: handleSeek,
      }}
      inspector={
        prefs.showTotemMind ? (
          <TotemMindPanel
            config={state.config}
            status={state.status}
            solverResult={solverResult}
            solving={solving}
            hintMode={hintMode}
            onSelectHintMode={setHintMode}
          />
        ) : undefined
      }
      renderSettings={() => (
        <SettingsPanel
          state={state}
          prefs={prefs}
          onSelectPreset={(preset, customRows, customCols) =>
            updateBoardConfig({ preset, customRows, customCols })
          }
          onSelectTopology={(topology, wrap) => updateBoardConfig({ topology, wrap })}
          onTogglePref={updatePrefs}
        />
      )}
      renderHistory={(closeSheet) => (
        <HistoryPanel
          history={history}
          dailyStreak={dailyStreak}
          onClearHistory={clearHistory}
          onReplaySeed={(rec) => {
            loadFromHistory(rec);
            closeSheet();
          }}
        />
      )}
    />
  );
}
