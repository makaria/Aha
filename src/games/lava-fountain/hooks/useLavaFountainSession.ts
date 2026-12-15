import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGameShortcuts } from "@/hooks/useGameShortcuts";
import { createNoopUrlAdapter, useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import {
  CAMPAIGN_LEVELS,
  computeDailyStreak,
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
  hasSearchParams,
  lavaFountainPersistence,
  loadSavedForgedBoards,
  persistSavedForgedBoards,
  playFromForge,
  playShamanTriumphSound,
  playTotemToggleSound,
  preloadLavaSounds,
  redoMove,
  replayFromHistory,
  resetSamePuzzle,
  resizeForgeBoard,
  searchEquals,
  solveLightsOutGF2,
  stateToSearch,
  suggestSaveName,
  toggleTotem,
  undoMove,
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
  // Transient UI state lives in the hook; game identity + prefs + history live on the shared seam.
  const [savedForgedBoards, setSavedForgedBoards] = useState<SavedForgedBoard[]>([]);
  const [forgeBaseName, setForgeBaseName] = useState<string | null>(null);
  const [hintMode, setHintMode] = useState<HintOverlayMode>("off");
  const [hintSolutionIndex, setHintSolutionIndex] = useState(0);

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
    searchEquals,
    stateToSearch,
    gameFromSearch,
    gameFromConfig,
    canHydrateState: (cur) => cur.moves.length === 0,
    onExternalSync: () => {
      setHintMode("off");
      setHintSolutionIndex(0);
      setForgeBaseName(null);
    },
  });

  const {
    state,
    stateRef,
    config: prefs,
    configRef: prefsRef,
    history,
    commitState,
    updateConfig: updatePrefs,
    recordCompletedGame,
    clearHistory,
  } = base;

  const recordedWinRef = useRef<string | null>(null);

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

  // Record win to IndexedDB history
  useEffect(() => {
    if (state.status !== "won") {
      recordedWinRef.current = null;
      return;
    }
    const winKey = `${state.mode}:${state.seed}:${state.campaignId ?? ""}:${state.finishedAt ?? 0}`;
    if (recordedWinRef.current === winKey) return;
    recordedWinRef.current = winKey;
    setHintMode("off");
    recordCompletedGame(state);
  }, [recordCompletedGame, state]);

  const handleToggleCell = useCallback(
    (index: number) => {
      const cur = stateRef.current;
      const wasFire = cur.board[index] === 1;
      const next = toggleTotem(cur, index);
      if (next === cur) return;
      const soundEnabled = getSoundEnabled();
      playTotemToggleSound(wasFire, soundEnabled);
      if (cur.status !== "won" && next.status === "won") {
        playShamanTriumphSound(soundEnabled);
      }
      // Forge edits change the encoded board; otherwise pushing keeps the seed shareable. The
      // URL codec is move-agnostic, so the pushed search is stable across moves and the seam
      // suppresses the echo.
      commitState(next, true);
    },
    [commitState, stateRef],
  );

  const handleUndo = useCallback(() => {
    const cur = stateRef.current;
    const next = undoMove(cur);
    if (next === cur) return;
    commitState(next, false);
  }, [commitState, stateRef]);

  const handleRedo = useCallback(() => {
    const cur = stateRef.current;
    const next = redoMove(cur);
    if (next === cur) return;
    commitState(next, false);
  }, [commitState, stateRef]);

  const handleReset = useCallback(() => {
    setHintMode("off");
    const cur = stateRef.current;
    commitState(resetSamePuzzle(cur), cur.mode === "forge");
  }, [commitState, stateRef]);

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
      commitState(
        createRandomGame({
          preset: nextPreset,
          customRows: nextRows,
          customCols: nextCols,
          topology: nextTopo,
          wrap: nextWrap,
        }),
      );
    },
    [commitState, prefsRef, updatePrefs],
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
      const cfg = prefsRef.current;
      const nextPreset = overrides.preset ?? cfg.preset;
      const nextRows = overrides.customRows ?? cfg.customRows;
      const nextCols = overrides.customCols ?? cfg.customCols;
      const nextTopo = overrides.topology ?? cfg.topology;
      const nextWrap = overrides.wrap ?? cfg.wrap;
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
    [commitState, prefsRef, startNewRandomGame, stateRef, updatePrefs],
  );

  const editBoardInForge = useCallback(
    (boardConfig: TotemBoardConfig, board: readonly number[], suggestedName?: string) => {
      setHintMode("off");
      setHintSolutionIndex(0);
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
      commitState(replayFromHistory(rec));
    },
    [commitState],
  );

  const suggestedSaveName = useMemo(
    () => suggestSaveName(state, forgeBaseName, savedForgedBoards.length),
    [state, forgeBaseName, savedForgedBoards.length],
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

      const trimmed = rawName.trim();
      const name =
        trimmed ||
        `Forged ${state.config.rows}×${state.config.cols} #${savedForgedBoards.length + 1}`;
      const entry: SavedForgedBoard = {
        id: `forge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        config: { ...state.config },
        board: targetBoard.slice(),
        parMoves,
        createdAt: Date.now(),
      };
      setForgeBaseName(name);
      setSavedForgedBoards((prev) => {
        const next = [entry, ...prev].slice(0, 50);
        void persistSavedForgedBoards(next);
        return next;
      });
    },
    [
      savedForgedBoards.length,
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
    const baseName =
      forgeBaseName ??
      (state.mode === "campaign" && state.campaignId
        ? (findCampaignLevel(state.campaignId)?.name ?? null)
        : state.mode === "daily" && state.dailyDate
          ? `Daily ${state.dailyDate}`
          : null);
    const editName = baseName
      ? baseName.endsWith("(Forged)") || baseName.endsWith("(Copy)")
        ? baseName
        : `${baseName} (Forged)`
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
  ]);

  const deleteSavedForgedBoard = useCallback((id: string) => {
    setSavedForgedBoards((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void persistSavedForgedBoards(next);
      return next;
    });
  }, []);

  const startMode = useCallback(
    (mode: GameMode, campaignId?: string) => {
      setHintMode("off");
      setHintSolutionIndex(0);
      if (mode === "daily") {
        setForgeBaseName(null);
        commitState(createDailyGame());
      } else if (mode === "campaign") {
        setForgeBaseName(null);
        commitState(createCampaignGame(campaignId ?? CAMPAIGN_LEVELS[0].id));
      } else if (mode === "forge") {
        commitState(createForgeGame(stateRef.current.config, stateRef.current.board));
      } else {
        startNewRandomGame();
      }
    },
    [commitState, startNewRandomGame, stateRef],
  );

  const handlePlayFromForge = useCallback(() => {
    setHintMode("off");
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
    if (state.status === "won" || state.mode === "forge") return;
    if (hintMode !== "optimal") {
      setHintMode("optimal");
      setHintSolutionIndex(0);
    } else if (solverResult && solverResult.optimalSolutions.length > 1) {
      setHintSolutionIndex((prev) => (prev + 1) % solverResult.optimalSolutions.length);
    } else {
      setHintMode("off");
    }
  }, [hintMode, solverResult, state.mode, state.status]);

  useGameShortcuts({
    z: handleUndo,
    y: handleRedo,
    n: () => startNewRandomGame(),
    r: handleReset,
    h: cycleOptimalHint,
  });

  const activeOptimalSolution = useMemo(() => {
    if (!solverResult || solverResult.optimalSolutions.length === 0) return null;
    return solverResult.optimalSolutions[hintSolutionIndex % solverResult.optimalSolutions.length];
  }, [hintSolutionIndex, solverResult]);

  const litCount = useMemo(() => countLitTotems(state.board), [state.board]);

  const dailyStreak = useMemo(() => computeDailyStreak(history), [history]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return window.location.href;
  }, [state]);

  return {
    state,
    prefs,
    history,
    savedForgedBoards,
    forgeBaseName,
    suggestedSaveName,
    storageAvailable: base.storageAvailable,
    dailyStreak,
    litCount,
    hintMode,
    setHintMode,
    hintSolutionIndex,
    solverResult,
    solving,
    activeOptimalSolution,
    shareUrl,
    updatePrefs,
    handleToggleCell,
    handleUndo,
    handleRedo,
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
  };
}
