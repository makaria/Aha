import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import type { Message } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { useT } from "@/i18n/react";
import { vibrate } from "@/lib/haptics";
import type { PersistenceAdapter } from "@/lib/gamePersistence";
import {
  buildMoveAnnouncement,
  buildSavedCustomBoardList,
  chatNoirPersistence,
  clampGridSize,
  clearForgeBoard,
  computeBoardHint,
  computeEscapeField,
  countWalls,
  createChatNoirGame,
  createChatNoirGameFromBlocked,
  createForgeGame,
  DEFAULT_CHAT_NOIR_CONFIG,
  DEFAULT_GRID_SIZE,
  DESKTOP_CANVAS_CELL_THRESHOLD,
  fromIndex,
  gameFromSearch,
  getDailySeed,
  getInitialCatIndex,
  getPrevCatIdx,
  getShortestPathDagCells,
  hasReplayParams,
  hasSearchParams,
  isBorder,
  isDailyState,
  isPlayableCustomBoard,
  loadSavedCustomBoards,
  moveForgeCat,
  parseChatNoirConfig,
  parseChatNoirSearch,
  persistSavedCustomBoards,
  playBlockSound,
  playFromForge,
  playMeowSound,
  playTurn,
  playWinSound,
  preloadChatNoirSounds,
  prepareEditInForge,
  randomSeed,
  resizeForgeBoard,
  restoreChatNoirHistoryEntry,
  searchEquals,
  seekStep,
  stateFromSavedCustomBoard,
  stateToSearch,
  stepAutoTrap,
  suggestCustomBoardName,
  summarizeHexBoard,
  toggleForgeWall,
  toIndex,
  traceCatThought,
  undoTurn,
  type CatThoughtTrace,
  type ChatNoirConfig,
  type ChatNoirHistoryEntry,
  type ChatNoirSearch,
  type ChatNoirState,
  type Difficulty,
  type ForgeTool,
  type GenerationProgress,
  type SavedCustomBoard,
} from "../engine";
import { createBoardGenerationRunner } from "../engine/board/generatorRunner";

export type { UrlSyncAdapter, PersistenceAdapter };

const AUTO_TRAP_STEP_MS = 380;
const AUTO_TRAP_REDUCED_STEP_MS = 80;
const AUTO_TRAP_RESET_DELAY_MS = 120;

function triggerMoveFeedback(next: ChatNoirState, soundEnabled: boolean) {
  if (!soundEnabled) return;
  vibrate(10);
  if (next.status === "win") {
    playWinSound();
    return;
  }
  if (next.status === "lose") {
    playMeowSound();
    return;
  }
  playBlockSound();
}

export interface UseChatNoirSessionOptions {
  urlAdapter?: UrlSyncAdapter<ChatNoirSearch>;
  persistence?: PersistenceAdapter<ChatNoirConfig, ChatNoirHistoryEntry, ChatNoirState>;
  traceDisabled?: boolean;
}

export function useChatNoirSession({
  urlAdapter,
  persistence = chatNoirPersistence,
  traceDisabled = false,
}: UseChatNoirSessionOptions = {}) {
  const t = useT();
  const [hintCellIdx, setHintCellIdx] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState<Message | string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<GenerationProgress | null>(null);
  const [generationKey, setGenerationKey] = useState(0);
  const [generationRevealKey, setGenerationRevealKey] = useState(0);
  const [pendingGeneration, setPendingGeneration] = useState<{
    rows: number;
    cols: number;
    difficulty: Difficulty;
    seed: number;
  } | null>(null);

  const [forgeTool, setForgeTool] = useState<ForgeTool>("wall");
  const [forgeBaseName, setForgeBaseName] = useState<string | null>(null);
  const [savedCustomBoards, setSavedCustomBoards] = useState<SavedCustomBoard[]>([]);
  const preForgeStateRef = useRef<ChatNoirState | null>(null);

  const [isAutoTrapping, setIsAutoTrapping] = useState(false);
  const [autoTrapUsed, setAutoTrapUsed] = useState(false);
  const [autoTrapFailedFromStart, setAutoTrapFailedFromStart] = useState(false);
  const autoTrapRunIdRef = useRef(0);
  const autoTrapTimerRef = useRef<number | null>(null);
  const autoTrapStartedAtStepRef = useRef(0);
  const usedAutoTrapRef = useRef(false);

  const runnerRef = useRef<ReturnType<typeof createBoardGenerationRunner> | null>(null);
  if (!runnerRef.current) {
    runnerRef.current = createBoardGenerationRunner({
      generateSync: (params) => {
        const game = createChatNoirGame(params);
        return {
          rows: game.rows,
          cols: game.cols,
          difficulty: game.difficulty,
          seed: game.seed,
          blocked: game.initialBlocked,
        };
      },
    });
  }

  const stopAutoTrap = useCallback((announceStop = false) => {
    const wasRunning = autoTrapTimerRef.current !== null;
    autoTrapRunIdRef.current += 1;
    if (autoTrapTimerRef.current !== null) {
      window.clearTimeout(autoTrapTimerRef.current);
      autoTrapTimerRef.current = null;
    }
    setIsAutoTrapping(false);
    if (announceStop && wasRunning) {
      setAnnouncement(msg("game.chatNoir.announce.autoTrapStopped"));
    }
  }, []);

  const resetAutoTrapTracking = useCallback(() => {
    stopAutoTrap(false);
    usedAutoTrapRef.current = false;
    setAutoTrapUsed(false);
    setAutoTrapFailedFromStart(false);
  }, [stopAutoTrap]);

  const cancelPendingGeneration = useCallback(() => {
    runnerRef.current?.cancel();
    setIsGenerating(false);
    setGenerationProgress(null);
    setPendingGeneration(null);
  }, []);

  useEffect(() => {
    preloadChatNoirSounds();
    let active = true;
    void loadSavedCustomBoards().then((boards) => {
      if (active) setSavedCustomBoards(boards);
    });
    const runner = runnerRef.current;
    return () => {
      active = false;
      runner?.cancel();
      autoTrapRunIdRef.current += 1;
      if (autoTrapTimerRef.current !== null) {
        window.clearTimeout(autoTrapTimerRef.current);
        autoTrapTimerRef.current = null;
      }
    };
  }, []);

  const base = useGameSession<ChatNoirState, ChatNoirConfig, ChatNoirHistoryEntry, ChatNoirSearch>({
    urlAdapter,
    persistence,
    defaultConfig: DEFAULT_CHAT_NOIR_CONFIG,
    hasSearchParams,
    hasReplayParams,
    searchEquals,
    stateToSearch,
    parseRestoredSearch: parseChatNoirSearch,
    gameFromSearch,
    gameFromConfig: (cfg) => {
      const safe = parseChatNoirConfig(cfg);
      return createChatNoirGame({
        rows: safe.rows,
        cols: safe.cols,
        difficulty: safe.difficulty,
      });
    },
    canHydrateState: (cur) => cur.mode === "play" && cur.cursor === 0 && cur.moves.length === 0,
    isInProgress: (s) => s.mode === "play" && s.moves.length > 0 && s.status === "playing",
    isReviewing: (s) => s.mode === "play" && s.cursor < s.moves.length,
    onExternalSync: () => {
      cancelPendingGeneration();
      resetAutoTrapTracking();
      setHintCellIdx(null);
    },
  });

  const {
    state,
    stateRef,
    config,
    configRef,
    commitState,
    commitMove,
    updateConfig,
    recordCompletedGame,
  } = base;

  const bumpRevealKey = useCallback(() => {
    if (configRef.current.showGenerationAnimation) {
      setGenerationRevealKey((k) => k + 1);
    }
  }, [configRef]);

  const boardState = useMemo<ChatNoirState>(() => {
    if (
      isGenerating &&
      pendingGeneration &&
      (pendingGeneration.rows !== state.rows ||
        pendingGeneration.cols !== state.cols ||
        config.showGenerationAnimation)
    ) {
      const { rows, cols, difficulty, seed } = pendingGeneration;
      return createChatNoirGameFromBlocked(
        rows,
        cols,
        difficulty,
        seed,
        new Uint8Array(rows * cols),
      );
    }
    return state;
  }, [isGenerating, pendingGeneration, config.showGenerationAnimation, state]);

  const field = useMemo(
    () => computeEscapeField(boardState.rows, boardState.cols, boardState.blocked),
    [boardState],
  );

  const catIdx = toIndex(boardState.cat.x, boardState.cat.y, boardState.cols);
  const catDist = field.dist[catIdx];
  const wallCount = useMemo(() => countWalls(boardState.blocked), [boardState.blocked]);
  const playability = useMemo(() => isPlayableCustomBoard(boardState, field), [boardState, field]);

  const dagCells = useMemo(() => {
    if (!config.showPaths) return new Set<number>();
    return getShortestPathDagCells(catIdx, field, boardState.blocked);
  }, [config.showPaths, catIdx, field, boardState.blocked]);

  const thoughtTrace = useMemo<CatThoughtTrace | null>(() => {
    if (
      traceDisabled ||
      !config.showMindSteps ||
      boardState.mode === "forge" ||
      boardState.status !== "playing" ||
      boardState.rows * boardState.cols > DESKTOP_CANVAS_CELL_THRESHOLD
    ) {
      return null;
    }
    return traceCatThought(
      boardState.cat,
      boardState.rows,
      boardState.cols,
      boardState.blocked,
      boardState.difficulty,
      boardState.seed,
      boardState.cursor,
      field,
      getPrevCatIdx(boardState),
    );
  }, [traceDisabled, config.showMindSteps, boardState, field]);

  const suggestedSaveName = useMemo(
    () => suggestCustomBoardName(state, forgeBaseName, savedCustomBoards.length, t),
    [state, forgeBaseName, savedCustomBoards.length, t],
  );

  const playCell = useCallback(
    (x: number, y: number) => {
      if (runnerRef.current?.isGenerating()) return;
      stopAutoTrap(false);
      const cur = stateRef.current;

      if (cur.mode === "forge") {
        if (forgeTool === "cat") {
          if (isBorder(x, y, cur.rows, cur.cols)) {
            setAnnouncement(msg("game.chatNoir.announce.forgeCatBorder"));
            return;
          }
          const next = moveForgeCat(cur, x, y);
          if (next === cur) return;
          commitState(next);
          if (getSoundEnabled()) vibrate(10);
          setAnnouncement(msg("game.chatNoir.announce.forgeCatMoved", { row: y + 1, col: x + 1 }));
          return;
        }
        const wasBlocked = cur.blocked[toIndex(x, y, cur.cols)] === 1;
        const next = toggleForgeWall(cur, x, y);
        if (next === cur) return;
        commitState(next);
        if (getSoundEnabled()) {
          vibrate(8);
          playBlockSound();
        }
        setAnnouncement(
          msg(
            wasBlocked
              ? "game.chatNoir.announce.forgeWallRemoved"
              : "game.chatNoir.announce.forgeWallAdded",
            { row: y + 1, col: x + 1 },
          ),
        );
        return;
      }

      const next = playTurn(cur, x, y);
      if (next === cur) return;

      setHintCellIdx(null);
      commitMove(next);
      triggerMoveFeedback(next, getSoundEnabled());
      setAnnouncement(buildMoveAnnouncement(next, x, y, t));

      if (cur.status === "playing" && next.status !== "playing" && !usedAutoTrapRef.current) {
        recordCompletedGame(next);
      }
    },
    [t, stateRef, commitMove, commitState, recordCompletedGame, forgeTool, stopAutoTrap],
  );

  const requestHint = useCallback((): number | null => {
    if (runnerRef.current?.isGenerating()) return null;
    const cur = stateRef.current;
    if (cur.mode !== "play") return null;
    stopAutoTrap(false);
    const hint = computeBoardHint(cur, field);
    setHintCellIdx(hint);
    if (hint !== null) {
      const coord = fromIndex(hint, cur.cols);
      setAnnouncement(msg("game.chatNoir.announce.hint", { row: coord.y + 1, col: coord.x + 1 }));
    } else {
      setAnnouncement(msg("game.chatNoir.announce.hintUnavailable"));
    }
    return hint;
  }, [stateRef, field, stopAutoTrap]);

  const startAutoTrap = useCallback(() => {
    if (runnerRef.current?.isGenerating()) return;
    const cur = stateRef.current;
    if (cur.mode !== "play" || cur.status === "win") return;

    stopAutoTrap(false);
    setHintCellIdx(null);

    const resetFromLose = cur.status === "lose";
    if (resetFromLose) {
      const startCat = fromIndex(getInitialCatIndex(cur), cur.cols);
      const resetState = createChatNoirGameFromBlocked(
        cur.rows,
        cur.cols,
        cur.difficulty,
        cur.seed,
        cur.initialBlocked.slice(),
        [],
        0,
        startCat,
      );
      commitState(resetState);
      autoTrapStartedAtStepRef.current = 0;
    } else {
      autoTrapStartedAtStepRef.current = cur.cursor;
    }

    usedAutoTrapRef.current = true;
    setAutoTrapUsed(true);
    setAutoTrapFailedFromStart(false);
    setIsAutoTrapping(true);
    setAnnouncement(msg("game.chatNoir.announce.autoTrapStarted"));

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stepDelayMs = reducedMotion ? AUTO_TRAP_REDUCED_STEP_MS : AUTO_TRAP_STEP_MS;
    const runId = autoTrapRunIdRef.current + 1;
    autoTrapRunIdRef.current = runId;

    const scheduleNext = (delay: number) => {
      autoTrapTimerRef.current = window.setTimeout(() => {
        autoTrapTimerRef.current = null;
        if (runId !== autoTrapRunIdRef.current) return;

        const latest = stateRef.current;
        if (latest.mode !== "play" || latest.status !== "playing") {
          setIsAutoTrapping(false);
          return;
        }

        const step = stepAutoTrap(latest);
        if (!step) {
          setIsAutoTrapping(false);
          if (autoTrapStartedAtStepRef.current === 0) {
            setAutoTrapFailedFromStart(true);
          }
          setAnnouncement(msg("game.chatNoir.announce.autoTrapFailed"));
          return;
        }

        commitMove(step.next);
        triggerMoveFeedback(step.next, getSoundEnabled());

        if (step.next.status === "win") {
          setIsAutoTrapping(false);
          setAnnouncement(msg("game.chatNoir.announce.autoTrapWon", { moves: step.next.cursor }));
          return;
        }

        if (step.next.status === "lose") {
          setIsAutoTrapping(false);
          if (autoTrapStartedAtStepRef.current === 0) {
            setAutoTrapFailedFromStart(true);
          }
          setAnnouncement(msg("game.chatNoir.announce.autoTrapFailed"));
          return;
        }

        scheduleNext(stepDelayMs);
      }, delay);
    };

    scheduleNext(resetFromLose ? AUTO_TRAP_RESET_DELAY_MS : 0);
  }, [stateRef, commitState, commitMove, stopAutoTrap]);

  const describeBoard = useCallback(() => {
    if (runnerRef.current?.isGenerating()) return;
    setAnnouncement(summarizeHexBoard(stateRef.current, field, t));
  }, [stateRef, field, t]);

  const startNewGame = useCallback(
    (overrides?: { difficulty?: Difficulty; rows?: number; cols?: number; seed?: number }) => {
      const cur = stateRef.current;
      const nextRows = clampGridSize(overrides?.rows ?? cur.rows);
      const nextCols = clampGridSize(overrides?.cols ?? cur.cols);
      const nextDiff = overrides?.difficulty ?? cur.difficulty;
      const nextSeed = overrides?.seed ?? randomSeed();
      const newGameKey =
        nextDiff === "easy"
          ? "game.chatNoir.announce.newGame.easy"
          : nextDiff === "normal"
            ? "game.chatNoir.announce.newGame.normal"
            : "game.chatNoir.announce.newGame.hard";

      setHintCellIdx(null);
      resetAutoTrapTracking();
      cancelPendingGeneration();
      preForgeStateRef.current = null;

      const canReuseBoard =
        nextRows === cur.rows &&
        nextCols === cur.cols &&
        nextDiff === cur.difficulty &&
        (overrides?.seed !== undefined ? overrides.seed === cur.seed : false) &&
        cur.initialBlocked.length === nextRows * nextCols;
      if (canReuseBoard) {
        const startCat = fromIndex(getInitialCatIndex(cur), cur.cols);
        commitState(
          createChatNoirGameFromBlocked(
            nextRows,
            nextCols,
            nextDiff,
            nextSeed,
            cur.initialBlocked.slice(),
            [],
            0,
            startCat,
          ),
        );
        setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
        return;
      }

      setForgeBaseName(null);
      let animationStarted = false;
      runnerRef.current?.generate(
        { rows: nextRows, cols: nextCols, difficulty: nextDiff, seed: nextSeed },
        {
          onAnimationStart: () => {
            animationStarted = true;
            setIsGenerating(true);
            setGenerationProgress(null);
            setPendingGeneration({
              rows: nextRows,
              cols: nextCols,
              difficulty: nextDiff,
              seed: nextSeed,
            });
            setAnnouncement(msg("game.chatNoir.generating.announce"));
            if (configRef.current.showGenerationAnimation) {
              setGenerationKey((k) => k + 1);
            }
          },
          onProgress: (progress) => {
            setGenerationProgress(progress);
          },
          onComplete: (result, animated) => {
            setIsGenerating(false);
            setGenerationProgress(null);
            setPendingGeneration(null);
            if (animated && !animationStarted && configRef.current.showGenerationAnimation) {
              setGenerationKey((k) => k + 1);
            }
            commitState(
              createChatNoirGameFromBlocked(
                result.rows,
                result.cols,
                result.difficulty,
                result.seed,
                result.blocked,
              ),
            );
            setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
            if (animated) bumpRevealKey();
          },
        },
      );
    },
    [
      stateRef,
      commitState,
      cancelPendingGeneration,
      resetAutoTrapTracking,
      configRef,
      bumpRevealKey,
    ],
  );

  const selectDifficulty = useCallback(
    (difficulty: Difficulty) => {
      updateConfig({ difficulty });
      const cur = stateRef.current;
      if (cur.mode === "forge") {
        commitState({ ...cur, difficulty });
        return;
      }
      if (cur.seed === 0) {
        cancelPendingGeneration();
        resetAutoTrapTracking();
        setHintCellIdx(null);
        const startCat = fromIndex(getInitialCatIndex(cur), cur.cols);
        commitState(
          createChatNoirGameFromBlocked(
            cur.rows,
            cur.cols,
            difficulty,
            0,
            cur.initialBlocked.slice(),
            [],
            0,
            startCat,
          ),
        );
        const newGameKey =
          difficulty === "easy"
            ? "game.chatNoir.announce.newGame.easy"
            : difficulty === "normal"
              ? "game.chatNoir.announce.newGame.normal"
              : "game.chatNoir.announce.newGame.hard";
        setAnnouncement(msg(newGameKey, { rows: cur.rows, cols: cur.cols }));
        return;
      }
      startNewGame({ difficulty });
    },
    [
      updateConfig,
      stateRef,
      commitState,
      cancelPendingGeneration,
      resetAutoTrapTracking,
      startNewGame,
    ],
  );

  const selectGridSize = useCallback(
    (size: number) => {
      updateConfig({ rows: size, cols: size });
      const cur = stateRef.current;
      if (cur.mode === "forge") {
        commitState(resizeForgeBoard(cur, size, size));
        return;
      }
      startNewGame({ rows: size, cols: size });
    },
    [updateConfig, stateRef, commitState, startNewGame],
  );

  const enterForge = useCallback(() => {
    const cur = stateRef.current;
    if (cur.mode === "forge") return;
    cancelPendingGeneration();
    resetAutoTrapTracking();
    setHintCellIdx(null);
    preForgeStateRef.current = cur;
    setForgeTool("wall");
    const prepared = prepareEditInForge(cur, forgeBaseName, t);
    setForgeBaseName(prepared.forgeBaseName ?? null);
    commitState(
      createForgeGame({
        rows: cur.rows,
        cols: cur.cols,
        difficulty: cur.difficulty,
        blocked: prepared.blocked,
        cat: prepared.cat,
      }),
    );
    setAnnouncement(msg("game.chatNoir.announce.enteredForge"));
  }, [stateRef, cancelPendingGeneration, resetAutoTrapTracking, forgeBaseName, t, commitState]);

  const startFreshForge = useCallback(() => {
    const cur = stateRef.current;
    cancelPendingGeneration();
    resetAutoTrapTracking();
    setHintCellIdx(null);
    preForgeStateRef.current = cur.mode === "play" ? cur : preForgeStateRef.current;
    setForgeTool("wall");
    setForgeBaseName(null);
    commitState(
      createForgeGame({
        rows: cur.rows,
        cols: cur.cols,
        difficulty: cur.difficulty,
      }),
    );
    setAnnouncement(msg("game.chatNoir.announce.enteredForge"));
  }, [stateRef, cancelPendingGeneration, resetAutoTrapTracking, commitState]);

  const exitForgeToPlay = useCallback(() => {
    const cur = stateRef.current;
    if (cur.mode !== "forge") return;
    if (isPlayableCustomBoard(cur).playable) {
      resetAutoTrapTracking();
      setHintCellIdx(null);
      preForgeStateRef.current = null;
      commitState(playFromForge(cur));
      setAnnouncement(
        msg("game.chatNoir.announce.playingCustom", { rows: cur.rows, cols: cur.cols }),
      );
      return;
    }
    const prev = preForgeStateRef.current;
    if (prev) {
      preForgeStateRef.current = null;
      commitState(prev);
      setAnnouncement(msg("game.chatNoir.announce.returnedToPlay"));
    }
  }, [stateRef, resetAutoTrapTracking, commitState]);

  const playFromForgeBoard = useCallback(() => {
    const cur = stateRef.current;
    if (cur.mode !== "forge") return;
    if (!isPlayableCustomBoard(cur).playable) return;
    resetAutoTrapTracking();
    setHintCellIdx(null);
    preForgeStateRef.current = null;
    commitState(playFromForge(cur));
    setAnnouncement(
      msg("game.chatNoir.announce.playingCustom", { rows: cur.rows, cols: cur.cols }),
    );
  }, [stateRef, resetAutoTrapTracking, commitState]);

  const clearForge = useCallback(() => {
    const cur = stateRef.current;
    if (cur.mode !== "forge") return;
    commitState(clearForgeBoard(cur));
    setAnnouncement(msg("game.chatNoir.announce.forgeCleared"));
  }, [stateRef, commitState]);

  const saveCurrentCustomBoard = useCallback(
    (rawName: string) => {
      const cur = stateRef.current;
      const result = buildSavedCustomBoardList(cur, rawName, savedCustomBoards);
      if (!result) return false;
      setSavedCustomBoards(result.nextBoards);
      if (result.forgeBaseName !== null) setForgeBaseName(result.forgeBaseName);
      void persistSavedCustomBoards(result.nextBoards);
      return true;
    },
    [stateRef, savedCustomBoards],
  );

  const deleteSavedCustomBoard = useCallback((id: string) => {
    setSavedCustomBoards((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void persistSavedCustomBoards(next);
      return next;
    });
  }, []);

  const playSavedBoard = useCallback(
    (saved: SavedCustomBoard) => {
      cancelPendingGeneration();
      resetAutoTrapTracking();
      setHintCellIdx(null);
      preForgeStateRef.current = null;
      setForgeBaseName(saved.name.trim() || null);
      updateConfig({ difficulty: saved.difficulty, rows: saved.rows, cols: saved.cols });
      commitState(stateFromSavedCustomBoard(saved, "play"));
      setAnnouncement(
        msg("game.chatNoir.announce.playingCustom", { rows: saved.rows, cols: saved.cols }),
      );
    },
    [cancelPendingGeneration, resetAutoTrapTracking, updateConfig, commitState],
  );

  const editSavedBoard = useCallback(
    (saved: SavedCustomBoard, displayName: string) => {
      cancelPendingGeneration();
      resetAutoTrapTracking();
      setHintCellIdx(null);
      preForgeStateRef.current = stateRef.current.mode === "play" ? stateRef.current : null;
      setForgeTool("wall");
      setForgeBaseName(t("game.chatNoir.saveName.copyNamed", { name: displayName }));
      updateConfig({ difficulty: saved.difficulty, rows: saved.rows, cols: saved.cols });
      commitState(stateFromSavedCustomBoard(saved, "forge"));
      setAnnouncement(msg("game.chatNoir.announce.enteredForge"));
    },
    [cancelPendingGeneration, resetAutoTrapTracking, stateRef, t, updateConfig, commitState],
  );

  const startDaily = useCallback(() => {
    const dailySeed = getDailySeed();
    startNewGame({ rows: DEFAULT_GRID_SIZE, cols: DEFAULT_GRID_SIZE, seed: dailySeed });
    setAnnouncement(msg("game.chatNoir.announce.startedDaily"));
  }, [startNewGame]);

  const undo = useCallback(() => {
    if (runnerRef.current?.isGenerating()) return;
    stopAutoTrap(false);
    const cur = stateRef.current;
    if (cur.mode !== "play" || cur.cursor === 0) return;
    setHintCellIdx(null);
    commitMove(undoTurn(cur));
    setAnnouncement(msg("game.chatNoir.announce.undid"));
  }, [stateRef, commitMove, stopAutoTrap]);

  const seek = useCallback(
    (step: number) => {
      if (runnerRef.current?.isGenerating()) return;
      stopAutoTrap(false);
      const cur = stateRef.current;
      if (cur.mode !== "play") return;
      setHintCellIdx(null);
      commitState(seekStep(cur, step));
    },
    [stateRef, commitState, stopAutoTrap],
  );

  const loadFromHistory = useCallback(
    (entry: ChatNoirHistoryEntry) => {
      cancelPendingGeneration();
      resetAutoTrapTracking();
      setHintCellIdx(null);
      preForgeStateRef.current = null;
      setForgeBaseName(null);
      commitState(restoreChatNoirHistoryEntry(entry));
      setAnnouncement(
        entry.seed > 0
          ? msg("game.chatNoir.announce.loadedReplay", { seed: entry.seed })
          : msg("game.chatNoir.announce.loadedCustomReplay"),
      );
    },
    [commitState, cancelPendingGeneration, resetAutoTrapTracking],
  );

  const updateChatNoirConfig = useCallback(
    (patch: Partial<ChatNoirConfig>) => {
      if (patch.showAutoTrap === false || patch.showGameOverBanner === false) {
        stopAutoTrap(false);
      }
      updateConfig(patch);
      if (patch.showEditMode === false && stateRef.current.mode === "forge") {
        exitForgeToPlay();
      }
    },
    [updateConfig, stateRef, exitForgeToPlay, stopAutoTrap],
  );

  const isDaily = state.mode === "play" && isDailyState(state.seed, state.rows, state.cols);

  return {
    state,
    boardState,
    config,
    history: base.history,
    unreadableHistory: base.unreadableHistory,
    storageAvailable: base.storageAvailable,
    field,
    catDist,
    wallCount,
    playability,
    dagCells,
    thoughtTrace,
    hintCellIdx,
    announcement,
    isGenerating,
    generationProgress,
    generationKey,
    generationRevealKey,
    isDaily,
    forgeTool,
    setForgeTool,
    savedCustomBoards,
    suggestedSaveName,
    isAutoTrapping,
    autoTrapUsed,
    autoTrapFailedFromStart,
    playCell,
    requestHint,
    startAutoTrap,
    stopAutoTrap,
    describeBoard,
    startNewGame,
    selectDifficulty,
    selectGridSize,
    enterForge,
    startFreshForge,
    exitForgeToPlay,
    playFromForgeBoard,
    clearForge,
    saveCurrentCustomBoard,
    deleteSavedCustomBoard,
    playSavedBoard,
    editSavedBoard,
    startDaily,
    undo,
    seek,
    loadFromHistory,
    updateConfig: updateChatNoirConfig,
    deleteHistoryEntry: base.deleteHistoryEntry,
    clearHistory: base.clearHistory,
  };
}
