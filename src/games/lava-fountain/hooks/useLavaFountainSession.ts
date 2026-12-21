import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { parseLavaFountainSearch } from "../search";
import { createNoopUrlAdapter, useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import { useT } from "@/i18n/react";
import {
  buildTotemPressAnnouncement,
  CAMPAIGN_LEVELS,
  computeDailyStreak,
  describeTotemHintSolution,
  summarizeTotemBoard,
  configFromPreset,
  countLitTotems,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createGameFromSavedBoard,
  createRandomGame,
  DEFAULT_LAVA_FOUNTAIN_PREFS,
  findCampaignLevel,
  gameFromConfig,
  gameFromSearch,
  hasReplayParams,
  hasSearchParams,
  lavaFountainPersistence,
  loadSavedForgedBoards,
  persistSavedForgedBoards,
  playFromForge,
  playShamanTriumphSound,
  playTotemToggleSound,
  preloadLavaSounds,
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

export const NOOP_URL_ADAPTER: UrlSyncAdapter<LavaFountainSearchParams> =
  createNoopUrlAdapter<LavaFountainSearchParams>();

export interface UseLavaFountainSessionOptions {
  urlAdapter?: UrlSyncAdapter<LavaFountainSearchParams>;
  persistence?: LavaFountainPersistence;
}

export function useLavaFountainSession({
  urlAdapter = NOOP_URL_ADAPTER,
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
    updateConfig: updatePrefsBase,
    recordCompletedGame,
    deleteHistoryEntry,
    clearHistory,
  } = base;

  const updatePrefs = useCallback(
    (patch: Partial<LavaFountainPreferences>) => {
      if (patch.showHintButton === false) {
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
      const wasReviewing = cur.mode !== "forge" && cur.cursor < cur.moves.length;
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
      // Keep live play URLs clean (in-progress state persists locally in IndexedDB; Share lazily
      // builds move-encoded URLs). Only sync the URL mid-play when branching out of a replay scrub.
      commitState(next, cur.mode === "forge" ? false : wasReviewing);
      setAnnouncement(buildTotemPressAnnouncement(cur, next, index, t));
    },
    [t, commitState, recordCompletedGame, stateRef],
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
      const isSquarePreset =
        boardConfig.rows === boardConfig.cols && boardConfig.rows >= 3 && boardConfig.rows <= 7;
      const preset: GridPreset = isSquarePreset
        ? (`${boardConfig.rows}x${boardConfig.rows}` as GridPreset)
        : "custom";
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
      const targetBoard =
        state.mode === "forge"
          ? state.board
          : state.status === "won"
            ? state.initialBoard
            : state.board;
      const hasLit = targetBoard.some((cell) => cell === 1);
      if (!hasLit) return;

      let parMoves: number | null = null;
      if (state.mode === "forge") {
        if (!solverResult?.solvable) return;
        parMoves = solverResult.optimalMoves;
      } else if (targetBoard === state.initialBoard && state.parMoves !== null) {
        parMoves = state.parMoves;
      } else {
        const res = solveLightsOutGF2(targetBoard, state.config, {
          includeNullspaceBasis: false,
        });
        if (!res.solvable) return;
        parMoves = res.optimalMoves;
      }

      // Store only raw user input; an empty name means "render the localized default".
      const name = rawName.trim();
      const entry: SavedForgedBoard = {
        id: `forge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        config: { ...state.config },
        board: targetBoard.slice(),
        parMoves,
        createdAt: Date.now(),
      };
      setForgeBaseName(name || null);
      const next = [entry, ...savedForgedBoardsRef.current].slice(0, 50);
      savedForgedBoardsRef.current = next;
      setSavedForgedBoards(next);
      void persistSavedForgedBoards(next);
    },
    [
      solverResult,
      state.board,
      state.config,
      state.initialBoard,
      state.mode,
      state.parMoves,
      state.status,
    ],
  );

  const editCurrentBoard = useCallback(() => {
    const sourceBoard = state.status === "won" ? state.initialBoard : state.board;
    const campaignLevel =
      state.mode === "campaign" && state.campaignId
        ? findCampaignLevel(state.campaignId)
        : undefined;
    const baseName =
      forgeBaseName ??
      (campaignLevel
        ? t(campaignLevel.nameKey)
        : state.mode === "daily" && state.dailyDate
          ? t("game.lavaFountain.saveName.daily", { date: state.dailyDate })
          : null);
    const editName = baseName
      ? baseName.endsWith("(Forged)") || baseName.endsWith("(Copy)")
        ? baseName
        : t("game.lavaFountain.saveName.forgedNamed", { name: baseName })
      : undefined;
    editBoardInForge(state.config, sourceBoard, editName);
  }, [
    editBoardInForge,
    forgeBaseName,
    state.board,
    state.campaignId,
    state.config,
    state.dailyDate,
    state.initialBoard,
    state.mode,
    state.status,
    t,
  ]);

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
    if (!prefsRef.current.showHintButton) return;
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

  useGameShortcuts(
    {
      n: () => startNewRandomGame(),
      r: handleReset,
      h: cycleOptimalHint,
    },
    { enabled: prefs.keyboardShortcuts !== false },
  );

  const describeBoard = useCallback(() => {
    setAnnouncement(summarizeTotemBoard(stateRef.current, t));
  }, [t, stateRef]);

  const activeOptimalSolution = useMemo(() => {
    if (!solverResult || solverResult.optimalSolutions.length === 0) return null;
    return solverResult.optimalSolutions[hintSolutionIndex % solverResult.optimalSolutions.length];
  }, [hintSolutionIndex, solverResult]);

  const litCount = useMemo(() => countLitTotems(state.board), [state.board]);

  const dailyStreak = useMemo(() => computeDailyStreak(history), [history]);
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
