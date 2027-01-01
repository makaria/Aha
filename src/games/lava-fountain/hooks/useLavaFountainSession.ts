import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseLavaFountainSearch } from "../search";
import { useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import { useT } from "@/i18n/react";
import {
  buildSavedForgedBoardList,
  buildTotemPressAnnouncement,
  CAMPAIGN_LEVELS,
  computeDailyStreak,
  describeTotemHintSolution,
  detectGridPreset,
  summarizeTotemBoard,
  configFromPreset,
  countLitTotems,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createGameFromSavedBoard,
  createRandomGame,
  DEFAULT_LAVA_FOUNTAIN_PREFS,
  gameFromConfig,
  gameFromSearch,
  hasReplayParams,
  hasSearchParams,
  isDailyLavaFountainState,
  lavaFountainPersistence,
  loadSavedForgedBoards,
  persistSavedForgedBoards,
  playFromForge,
  playShamanTriumphSound,
  playTotemToggleSound,
  preloadLavaSounds,
  prepareEditInForge,
  replayFromHistory,
  resetSamePuzzle,
  resizeForgeBoard,
  searchEquals,
  seekStep,
  solveLightsOutGF2,
  stateToSearch,
  suggestSaveName,
  toggleTotem,
  type GameMode,
  type GridPreset,
  type LavaFountainHistoryRecord,
  type LavaFountainPersistence,
  type LavaFountainPreferences,
  type LavaFountainSearchParams,
  type LavaFountainState,
  type SavedForgedBoard,
  type Topology,
  type TotemBoardConfig,
} from "../engine";

export type HintOverlayMode = "off" | "optimal";

export interface UseLavaFountainSessionOptions {
  urlAdapter?: UrlSyncAdapter<LavaFountainSearchParams>;
  persistence?: LavaFountainPersistence;
}

export function useLavaFountainSession({
  urlAdapter,
  persistence = lavaFountainPersistence,
}: UseLavaFountainSessionOptions = {}) {
  const t = useT();
  // Transient UI state lives in the hook; game identity + prefs + history live on the shared seam.
  const [savedForgedBoards, setSavedForgedBoards] = useState<SavedForgedBoard[]>([]);
  const [forgeBaseName, setForgeBaseName] = useState<string | null>(null);
  const [hintMode, setHintMode] = useState<HintOverlayMode>("off");
  const [hintSolutionIndex, setHintSolutionIndex] = useState(0);
  const [replayMode, setReplayMode] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const base = useGameSession<
    LavaFountainState,
    LavaFountainPreferences,
    LavaFountainHistoryRecord,
    LavaFountainSearchParams
  >({
    urlAdapter,
    persistence,
    defaultConfig: DEFAULT_LAVA_FOUNTAIN_PREFS,
    hasSearchParams,
    hasReplayParams,
    searchEquals,
    stateToSearch,
    parseRestoredSearch: parseLavaFountainSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState: (cur) => cur.moves.length === 0,
    isInProgress: (s) => s.mode !== "forge" && s.moves.length > 0 && s.status === "playing",
    isReviewing: (s) => s.mode !== "forge" && s.cursor < s.moves.length,
    onExternalSync: () => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      setForgeBaseName(null);
    },
  });

  const {
    state,
    stateRef,
    config: prefs,
    configRef: prefsRef,
    history,
    unreadableHistory,
    commitState,
    commitMove,
    updateConfig: updatePrefsBase,
    recordCompletedGame,
    deleteHistoryEntry,
    clearHistory,
  } = base;

  const updatePrefs = useCallback(
    (patch: Partial<LavaFountainPreferences>) => {
      if (patch.showHintButton === false || patch.showActionBar === false) {
        setHintMode("off");
        setHintSolutionIndex(0);
      }
      updatePrefsBase(patch);
    },
    [updatePrefsBase],
  );

  const savedForgedBoardsRef = useRef(savedForgedBoards);
  savedForgedBoardsRef.current = savedForgedBoards;

  // Preload SFX bytes early so first click plays with zero fetch delay.
  useEffect(() => {
    preloadLavaSounds();
  }, []);

  // Forged boards are persisted separately; hydrate them once on mount.
  useEffect(() => {
    let active = true;
    void loadSavedForgedBoards().then((boards) => {
      if (active) setSavedForgedBoards(boards);
    });
    return () => {
      active = false;
    };
  }, []);

  // The GF(2) solver is synchronous and handles every in-app board size (≤ 256 cells), so the
  // worker offload path is unnecessary; solve only when needed (Totem Mind, Forge, or Hint active).
  const needsAnalysis = prefs.showTotemMind || state.mode === "forge" || hintMode !== "off";

  const solverResult = useMemo(() => {
    if (!needsAnalysis) return null;
    return solveLightsOutGF2(state.board, state.config, { includeNullspaceBasis: false });
  }, [needsAnalysis, state.board, state.config]);

  const solving = false;

  const handleToggleCell = useCallback(
    (index: number) => {
      const cur = stateRef.current;
      const wasFire = cur.board[index] === 1;
      const next = toggleTotem(cur, index);
      if (next === cur) return;
      setReplayMode(false);
      const soundEnabled = getSoundEnabled();
      playTotemToggleSound(wasFire, soundEnabled);
      if (cur.status !== "won" && next.status === "won") {
        playShamanTriumphSound(soundEnabled);
        setHintMode("off");
        setHintSolutionIndex(0);
        recordCompletedGame(next);
      }
      commitMove(next);
      setAnnouncement(buildTotemPressAnnouncement(cur, next, index, t));
    },
    [t, commitMove, recordCompletedGame, stateRef],
  );

  const handleSeek = useCallback(
    (step: number) => {
      const cur = stateRef.current;
      const next = seekStep(cur, step);
      if (next === cur) return;
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(true);
      commitState(next, true);
      setAnnouncement(
        t("game.lavaFountain.announce.replayStep", {
          cursor: next.cursor,
          total: next.moves.length,
        }),
      );
    },
    [t, commitState, stateRef],
  );

  const handleReset = useCallback(() => {
    setHintMode("off");
    setReplayMode(false);
    const cur = stateRef.current;
    const next = resetSamePuzzle(cur);
    commitState(next, true);
    setAnnouncement(
      t("game.lavaFountain.announce.restarted", { count: countLitTotems(next.board) }),
    );
  }, [t, commitState, stateRef]);

  const startNewRandomGame = useCallback(
    (overrides?: {
      preset?: GridPreset;
      customRows?: number;
      customCols?: number;
      topology?: Topology;
      wrap?: boolean;
    }) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      setForgeBaseName(null);
      const cfg = prefsRef.current;
      const nextPreset = overrides?.preset ?? cfg.preset;
      const nextRows = overrides?.customRows ?? cfg.customRows;
      const nextCols = overrides?.customCols ?? cfg.customCols;
      const nextTopo = overrides?.topology ?? cfg.topology;
      const nextWrap = overrides?.wrap ?? cfg.wrap;
      if (overrides) {
        updatePrefs({
          preset: nextPreset,
          customRows: nextRows,
          customCols: nextCols,
          topology: nextTopo,
          wrap: nextWrap,
        });
      }
      const next = createRandomGame({
        preset: nextPreset,
        customRows: nextRows,
        customCols: nextCols,
        topology: nextTopo,
        wrap: nextWrap,
      });
      commitState(next);
      setAnnouncement(
        t("game.lavaFountain.announce.newRandom", {
          rows: next.config.rows,
          cols: next.config.cols,
          count: countLitTotems(next.board),
        }),
      );
    },
    [t, commitState, prefsRef, updatePrefs],
  );

  const updateBoardConfig = useCallback(
    (overrides: {
      preset?: GridPreset;
      customRows?: number;
      customCols?: number;
      topology?: Topology;
      wrap?: boolean;
    }) => {
      const cur = stateRef.current;
      if (cur.mode !== "forge") {
        startNewRandomGame(overrides);
        return;
      }
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      const nextPreset = overrides.preset ?? cur.preset;
      const nextRows = overrides.customRows ?? cur.config.rows;
      const nextCols = overrides.customCols ?? cur.config.cols;
      const nextTopo = overrides.topology ?? cur.config.topology;
      const nextWrap = overrides.wrap ?? cur.config.wrap;
      updatePrefs({
        preset: nextPreset,
        customRows: nextRows,
        customCols: nextCols,
        topology: nextTopo,
        wrap: nextWrap,
      });
      const nextConfig = configFromPreset(nextPreset, nextRows, nextCols, nextTopo, nextWrap);
      commitState(resizeForgeBoard(cur, nextConfig));
    },
    [commitState, startNewRandomGame, stateRef, updatePrefs],
  );

  const editBoardInForge = useCallback(
    (boardConfig: TotemBoardConfig, board: readonly number[], suggestedName?: string) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      setForgeBaseName(suggestedName ?? null);
      const preset = detectGridPreset(boardConfig.rows, boardConfig.cols);
      updatePrefs({
        preset,
        customRows: boardConfig.rows,
        customCols: boardConfig.cols,
        topology: boardConfig.topology,
        wrap: boardConfig.wrap,
      });
      commitState(createForgeGame(boardConfig, board.slice()));
    },
    [commitState, updatePrefs],
  );

  const playSavedBoard = useCallback(
    (saved: SavedForgedBoard) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      setForgeBaseName(null);
      commitState(createGameFromSavedBoard(saved));
    },
    [commitState],
  );

  const loadFromHistory = useCallback(
    (rec: LavaFountainHistoryRecord) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setForgeBaseName(null);
      setReplayMode(Boolean(rec.mv));
      commitState(replayFromHistory(rec));
    },
    [commitState],
  );

  const suggestedSaveName = useMemo(
    () => suggestSaveName(state, forgeBaseName, savedForgedBoards.length, t),
    [state, forgeBaseName, savedForgedBoards.length, t],
  );

  const saveCurrentForgedBoard = useCallback(
    (rawName: string) => {
      const saved = buildSavedForgedBoardList(state, rawName, savedForgedBoardsRef.current, {
        forgeSolverPar: state.mode === "forge" ? (solverResult?.optimalMoves ?? null) : undefined,
      });
      if (!saved) return;
      setForgeBaseName(saved.forgeBaseName);
      savedForgedBoardsRef.current = saved.nextBoards;
      setSavedForgedBoards(saved.nextBoards);
      void persistSavedForgedBoards(saved.nextBoards);
    },
    [solverResult, state],
  );

  const editCurrentBoard = useCallback(() => {
    const { sourceBoard, forgeBaseName: editName } = prepareEditInForge(state, forgeBaseName, t);
    editBoardInForge(state.config, sourceBoard, editName);
  }, [editBoardInForge, forgeBaseName, state, t]);

  const deleteSavedForgedBoard = useCallback((id: string) => {
    const next = savedForgedBoardsRef.current.filter((item) => item.id !== id);
    savedForgedBoardsRef.current = next;
    setSavedForgedBoards(next);
    void persistSavedForgedBoards(next);
  }, []);

  const startMode = useCallback(
    (mode: GameMode, campaignId?: string) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setReplayMode(false);
      if (mode === "daily") {
        setForgeBaseName(null);
        const next = createDailyGame();
        commitState(next);
        setAnnouncement(
          t("game.lavaFountain.announce.startedDaily", { count: countLitTotems(next.board) }),
        );
      } else if (mode === "campaign") {
        setForgeBaseName(null);
        const next = createCampaignGame(campaignId ?? CAMPAIGN_LEVELS[0].id);
        commitState(next);
        setAnnouncement(
          t("game.lavaFountain.announce.startedCampaign", {
            id: campaignId ?? CAMPAIGN_LEVELS[0].id,
            count: countLitTotems(next.board),
          }),
        );
      } else if (mode === "forge") {
        commitState(createForgeGame(stateRef.current.config, stateRef.current.board));
      } else {
        startNewRandomGame();
      }
    },
    [t, commitState, startNewRandomGame, stateRef],
  );

  const handlePlayFromForge = useCallback(() => {
    setHintMode("off");
    setReplayMode(false);
    setForgeBaseName(null);
    const cur = stateRef.current;
    const next = playFromForge(cur);
    if (next === cur) return;
    commitState(next);
  }, [commitState, stateRef]);

  const exitForgeToPlay = useCallback(() => {
    const cur = stateRef.current;
    if (
      cur.mode === "forge" &&
      !solving &&
      solverResult?.solvable &&
      cur.board.some((cell) => cell === 1)
    ) {
      handlePlayFromForge();
    } else {
      startNewRandomGame();
    }
  }, [handlePlayFromForge, solverResult?.solvable, solving, startNewRandomGame, stateRef]);

  const cycleOptimalHint = useCallback(() => {
    if (!prefsRef.current.showActionBar || !prefsRef.current.showHintButton) return;
    if (state.status === "won" || state.mode === "forge") return;
    if (hintMode !== "optimal") {
      setHintMode("optimal");
      setHintSolutionIndex(0);
      const result =
        solverResult ??
        solveLightsOutGF2(stateRef.current.board, stateRef.current.config, {
          includeNullspaceBasis: false,
        });
      const solution = result.optimalSolutions[0];
      setAnnouncement(
        solution
          ? describeTotemHintSolution(solution, stateRef.current.config.cols, t)
          : t("game.lavaFountain.announce.hintUnavailable"),
      );
    } else if (solverResult && hintSolutionIndex + 1 < solverResult.optimalSolutions.length) {
      const nextIndex = hintSolutionIndex + 1;
      setHintSolutionIndex(nextIndex);
      const solution = solverResult.optimalSolutions[nextIndex];
      if (solution) {
        setAnnouncement(describeTotemHintSolution(solution, state.config.cols, t));
      }
    } else {
      setHintMode("off");
      setHintSolutionIndex(0);
      setAnnouncement(t("game.lavaFountain.announce.hintOff"));
    }
  }, [
    t,
    hintMode,
    hintSolutionIndex,
    prefsRef,
    solverResult,
    state.config.cols,
    state.mode,
    state.status,
    stateRef,
  ]);

  const describeBoard = useCallback(() => {
    setAnnouncement(summarizeTotemBoard(stateRef.current, t));
  }, [t, stateRef]);

  const activeOptimalSolution = useMemo(() => {
    if (!solverResult || solverResult.optimalSolutions.length === 0) return null;
    return solverResult.optimalSolutions[hintSolutionIndex % solverResult.optimalSolutions.length];
  }, [hintSolutionIndex, solverResult]);

  const litCount = useMemo(() => countLitTotems(state.board), [state.board]);

  const dailyStreak = useMemo(() => computeDailyStreak(history), [history]);
  const isDaily = isDailyLavaFountainState(state);
  const isReviewing = state.mode !== "forge" && state.cursor < state.moves.length;
  const showReplayAction = state.mode !== "forge" && (isReviewing || replayMode);
  const replayHighlightIdx =
    showReplayAction && state.cursor > 0 ? state.moves[state.cursor - 1].index : null;

  return {
    state,
    prefs,
    history,
    unreadableHistory,
    savedForgedBoards,
    forgeBaseName,
    suggestedSaveName,
    storageAvailable: base.storageAvailable,
    isDaily,
    dailyStreak,
    litCount,
    isReviewing,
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
    deleteHistoryEntry,
    clearHistory,
    announcement,
    describeBoard,
  };
}
