import { useCallback, useState } from "react";
import { Button, GamePageFrame, ReplayBar, SheetDialog } from "@/components";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import type { UrlSyncAdapter } from "@/hooks/useGameSession";
import { useShareMeta } from "@/hooks/useShareMeta";
import { TotemBoard } from "./components/board/TotemBoard";
import { ActionBar } from "./components/controls/ActionBar";
import { TopBar } from "./components/controls/TopBar";
import { BoardsDialog } from "./components/dialogs/BoardsDialog";
import { GameOverBanner } from "./components/dialogs/GameOverBanner";
import { GuideDialog } from "./components/dialogs/GuideDialog";
import { HistoryPanel } from "./components/panels/HistoryPanel";
import { SettingsPanel } from "./components/panels/SettingsPanel";
import { TotemMindPanel } from "./components/panels/TotemMindPanel";
import {
  buildLavaFountainShareUrl,
  type GameMode,
  type LavaFountainSearchParams,
  type SavedForgedBoard,
  type TotemBoardConfig,
} from "./engine";
import { useLavaFountainSession } from "./hooks/useLavaFountainSession";
import "./lava-fountain.css";

export interface LavaFountainViewProps {
  urlAdapter: UrlSyncAdapter<LavaFountainSearchParams>;
  standalone?: boolean;
}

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
        className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0 sm:px-3 sm:py-1.5"
        onClick={() => setBoardsOpen(true)}
        aria-label="Open Shaman Trials and Forged Boards"
        title="Browse Shaman Trials & Saved Forged Boards"
      >
        Boards{savedForgedBoards.length > 0 ? ` (${savedForgedBoards.length})` : ""}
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

function LavaFountainGuideButton() {
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        className="min-h-9 min-w-9 px-2 py-1 text-xs font-bold text-ink-secondary sm:min-h-0 sm:min-w-0 sm:py-1.5"
        onClick={() => setGuideOpen(true)}
        aria-label="How to play and rules guide"
        title="Rules & Guide"
      >
        ?
      </Button>

      <SheetDialog
        open={guideOpen}
        title="Lava Fountain Guide"
        onClose={() => setGuideOpen(false)}
        size="lg"
        mobileOnly={false}
      >
        <GuideDialog />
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
    handleUndo,
    handleRedo,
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

  const liveAnnouncement =
    state.status === "won" && state.mode !== "forge"
      ? `All totems calmed in ${state.cursor} moves!`
      : `${litCount} Fire totems remaining.`;

  return (
    <GamePageFrame
      dataGame="lava-fountain"
      storageAvailable={storageAvailable}
      historyCount={history.length}
      getShareSummary={getShareSummary}
      liveAnnouncement={liveAnnouncement}
      renderTopBar={({ sidebarOpen, sidebarTab, toggleSidebarTab }) => (
        <TopBar
          state={state}
          litCount={litCount}
          standalone={standalone}
          storageAvailable={storageAvailable}
          historyCount={history.length}
          sidebarOpen={sidebarOpen}
          sidebarTab={sidebarTab}
          boardsTrigger={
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
          }
          guideTrigger={<LavaFountainGuideButton />}
          onNewGame={() => startNewRandomGame()}
          onStartDaily={() => startMode("daily")}
          onToggleSidebarTab={toggleSidebarTab}
        />
      )}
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
          onClearHistory={clearHistory}
          onReplaySeed={(rec) => {
            loadFromHistory(rec);
            closeSheet();
          }}
        />
      )}
    >
      <div className="flex flex-1 flex-col gap-2">
        {/* Centerpiece: Bespoke WoW Shaman Volcanic Basalt Altar */}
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
              <span className="text-[10px] tracking-wide opacity-75 uppercase">Fire</span>
            </div>

            <div className="lf-shrine-title hidden text-[11px] font-semibold tracking-widest uppercase sm:block">
              {state.mode === "forge" ? "Totem Forge" : "Maelstrom Shrine"}
            </div>

            <div className="lf-rune-counter lf-water-counter flex items-center gap-1.5 rounded-lg px-2.5 py-1">
              <span className="text-[10px] tracking-wide opacity-75 uppercase">Moves</span>
              <span className="font-mono font-bold tracking-wider">
                {String(state.cursor).padStart(2, "0")}
              </span>
              {state.parMoves !== null && state.mode !== "forge" && (
                <span className="font-mono text-[10px] opacity-75">/{state.parMoves}</span>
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
          />

          <GameOverBanner
            state={state}
            onNewGame={() => startNewRandomGame()}
            onNextTrial={(id) => startMode("campaign", id)}
            getShareSummary={getShareSummary}
          />
        </div>

        <ActionBar
          state={state}
          litCount={litCount}
          hintMode={hintMode}
          hintSolutionIndex={hintSolutionIndex}
          solverResult={solverResult}
          solving={solving}
          suggestedSaveName={suggestedSaveName}
          onEnterEdit={editCurrentBoard}
          onExitEdit={exitForgeToPlay}
          onPlayFromForge={handlePlayFromForge}
          onSaveForgedBoard={saveCurrentForgedBoard}
          onReset={handleReset}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCycleOptimalHint={cycleOptimalHint}
          getShareSummary={getShareSummary}
        />

        <ReplayBar
          cursor={state.mode === "forge" ? 0 : state.cursor}
          totalMoves={state.mode === "forge" ? 0 : state.moves.length}
          replayKey={`${state.mode}:${state.seed}:${state.dailyDate ?? ""}:${state.campaignId ?? ""}:${state.config.rows}x${state.config.cols}:${state.config.topology}:${state.config.wrap}:${state.moves[0]?.index ?? -1}`}
          onSeekStep={handleSeek}
        />

        {prefs.showTotemMind && (
          <TotemMindPanel
            config={state.config}
            status={state.status}
            solverResult={solverResult}
            solving={solving}
            hintMode={hintMode}
            onSelectHintMode={setHintMode}
          />
        )}
      </div>
    </GamePageFrame>
  );
}
