import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createNoopUrlAdapter, useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import type { Message } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { useT } from "@/i18n/react";
import { vibrate } from "@/lib/haptics";
import type { PersistenceAdapter } from "@/lib/gamePersistence";
import {
  buildMoveAnnouncement,
  chatNoirPersistence,
  clampGridSize,
  computeBoardHint,
  computeEscapeField,
  createChatNoirGame,
  createChatNoirGameFromBlocked,
  DEFAULT_CHAT_NOIR_CONFIG,
  DEFAULT_GRID_SIZE,
  DESKTOP_CANVAS_CELL_THRESHOLD,
  fromIndex,
  gameFromSearch,
  getDailySeed,
  getShortestPathDagCells,
  hasReplayParams,
  hasSearchParams,
  isDailyState,
  parseChatNoirConfig,
  parseChatNoirSearch,
  playBlockSound,
  playMeowSound,
  playWinSound,
  preloadChatNoirSounds,
  playTurn,
  randomSeed,
  restoreChatNoirHistoryEntry,
  searchEquals,
  seekStep,
  stateToSearch,
  summarizeHexBoard,
  toIndex,
  traceCatThought,
  undoTurn,
  type CatThoughtTrace,
  type ChatNoirConfig,
  type ChatNoirHistoryEntry,
  type ChatNoirSearch,
  type ChatNoirState,
  type Difficulty,
  type GenerationProgress,
} from "../engine";
import type { WorkerGenerateRequest, WorkerGenerateResponse } from "../engine/board/worker";

export type { UrlSyncAdapter, PersistenceAdapter };

export const NOOP_URL_ADAPTER: UrlSyncAdapter<ChatNoirSearch> =
  createNoopUrlAdapter<ChatNoirSearch>();

/** Short generations finish before this delay and skip the wall-rain animation entirely. */
const GENERATION_ANIMATION_DELAY_MS = 100;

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
  urlAdapter = NOOP_URL_ADAPTER,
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

  const workerRef = useRef<Worker | null>(null);
  const animationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const isGeneratingRef = useRef(false);

  const clearAnimationTimer = useCallback(() => {
    if (animationTimerRef.current !== null) {
      clearTimeout(animationTimerRef.current);
      animationTimerRef.current = null;
    }
  }, []);

  // Terminates any in-flight worker generation and invalidates its pending callbacks.
  const cancelPendingGeneration = useCallback(() => {
    requestIdRef.current += 1;
    clearAnimationTimer();
    const worker = workerRef.current;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      workerRef.current = null;
    }
    isGeneratingRef.current = false;
    setIsGenerating(false);
    setGenerationProgress(null);
    setPendingGeneration(null);
  }, [clearAnimationTimer]);

  useEffect(() => {
    preloadChatNoirSounds();
    return () => {
      requestIdRef.current += 1;
      if (animationTimerRef.current !== null) {
        clearTimeout(animationTimerRef.current);
        animationTimerRef.current = null;
      }
      const worker = workerRef.current;
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        workerRef.current = null;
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
    canHydrateState: (cur) => cur.cursor === 0 && cur.moves.length === 0,
    isInProgress: (s) => s.moves.length > 0 && s.status === "playing",
    onExternalSync: () => {
      setHintCellIdx(null);
    },
  });

  const { state, stateRef, config, configRef, commitState, updateConfig, recordCompletedGame } =
    base;
  const bumpRevealKey = useCallback(() => {
    if (configRef.current.showGenerationAnimation) {
      setGenerationRevealKey((k) => k + 1);
    }
  }, [configRef]);

  // While an async Hard board is generating slowly enough to animate, render a blank
  // placeholder at the target dimensions: the board resizes instantly (no resize animation)
  // and existing walls are cleared so the raining-walls animation starts from an empty board.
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

  const dagCells = useMemo(() => {
    if (!config.showPaths) return new Set<number>();
    return getShortestPathDagCells(catIdx, field, boardState.blocked);
  }, [config.showPaths, catIdx, field, boardState.blocked]);

  const thoughtTrace = useMemo<CatThoughtTrace | null>(() => {
    if (
      traceDisabled ||
      !config.showMindSteps ||
      boardState.status !== "playing" ||
      boardState.rows * boardState.cols > DESKTOP_CANVAS_CELL_THRESHOLD
    ) {
      return null;
    }
    const prevCatIdx =
      boardState.cursor > 0 && boardState.history[boardState.cursor - 1]
        ? toIndex(
            boardState.history[boardState.cursor - 1].catBefore.x,
            boardState.history[boardState.cursor - 1].catBefore.y,
            boardState.cols,
          )
        : undefined;
    return traceCatThought(
      boardState.cat,
      boardState.rows,
      boardState.cols,
      boardState.blocked,
      boardState.difficulty,
      boardState.seed,
      boardState.cursor,
      field,
      prevCatIdx,
    );
  }, [traceDisabled, config.showMindSteps, boardState, field]);

  const playCell = useCallback(
    (x: number, y: number) => {
      if (isGeneratingRef.current) return;
      const cur = stateRef.current;
      const wasReviewing = cur.cursor < cur.moves.length;
      const next = playTurn(cur, x, y);
      if (next === cur) return;

      setHintCellIdx(null);
      commitState(next, wasReviewing);
      triggerMoveFeedback(next, getSoundEnabled());
      setAnnouncement(buildMoveAnnouncement(next, x, y, t));

      if (cur.status === "playing" && next.status !== "playing") {
        recordCompletedGame(next);
      }
    },
    [t, stateRef, commitState, recordCompletedGame],
  );

  const requestHint = useCallback((): number | null => {
    if (isGeneratingRef.current) return null;
    const cur = stateRef.current;
    const hint = computeBoardHint(cur, field);
    setHintCellIdx(hint);
    if (hint !== null) {
      const coord = fromIndex(hint, cur.cols);
      setAnnouncement(msg("game.chatNoir.announce.hint", { row: coord.y + 1, col: coord.x + 1 }));
    } else {
      setAnnouncement(msg("game.chatNoir.announce.hintUnavailable"));
    }
    return hint;
  }, [stateRef, field]);

  const describeBoard = useCallback(() => {
    if (isGeneratingRef.current) return;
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

      // Only one generation may run at a time: cancel (terminate) any previous
      // in-flight worker before starting the new one.
      cancelPendingGeneration();

      // Retrying the exact same board (Retry / same-seed New Game / daily replay)
      // reuses the already-generated initial walls: no Worker, no regeneration, no
      // wall-rain animation.
      const canReuseBoard =
        nextRows === cur.rows &&
        nextCols === cur.cols &&
        nextDiff === cur.difficulty &&
        nextSeed === cur.seed &&
        cur.initialBlocked.length === nextRows * nextCols;
      if (canReuseBoard) {
        commitState(
          createChatNoirGameFromBlocked(
            nextRows,
            nextCols,
            nextDiff,
            nextSeed,
            cur.initialBlocked.slice(),
          ),
        );
        setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
        return;
      }

      let animationStarted = false;

      // Sync path (or worker fallback): only animate when generation actually took long
      // enough to avoid a flash of animation for fast boards.
      const commitSync = () => {
        const startedAt = performance.now();
        const nextState = createChatNoirGame({
          rows: nextRows,
          cols: nextCols,
          difficulty: nextDiff,
          seed: nextSeed,
        });
        const elapsed = performance.now() - startedAt;
        const animate =
          configRef.current.showGenerationAnimation &&
          (animationStarted || elapsed >= GENERATION_ANIMATION_DELAY_MS);
        if (animate && !animationStarted) {
          setGenerationKey((k) => k + 1);
        }
        commitState(nextState);
        setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
        if (animate) bumpRevealKey();
      };

      const useWorker = nextDiff === "hard" && typeof Worker !== "undefined";

      if (useWorker) {
        const reqId = ++requestIdRef.current;
        isGeneratingRef.current = true;

        let worker: Worker | null = null;
        const finishWorker = () => {
          if (!worker) return;
          if (workerRef.current === worker) workerRef.current = null;
          worker.onmessage = null;
          worker.onerror = null;
          worker.terminate();
          worker = null;
        };

        const stopGeneratingUi = () => {
          isGeneratingRef.current = false;
          setIsGenerating(false);
          setGenerationProgress(null);
          setPendingGeneration(null);
        };

        const fallbackToSync = () => {
          clearAnimationTimer();
          finishWorker();
          stopGeneratingUi();
          commitSync();
        };

        // Delay the rain/overlay until generation has actually cost some time.
        animationTimerRef.current = setTimeout(() => {
          animationTimerRef.current = null;
          if (reqId !== requestIdRef.current || !isGeneratingRef.current) return;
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
            animationStarted = true;
            setGenerationKey((k) => k + 1);
          }
        }, GENERATION_ANIMATION_DELAY_MS);

        try {
          worker = new Worker(new URL("../engine/board/worker.ts", import.meta.url), {
            type: "module",
          });
          workerRef.current = worker;

          worker.onmessage = (event: MessageEvent<WorkerGenerateResponse>) => {
            const data = event.data;
            if (data.requestId !== requestIdRef.current || workerRef.current !== worker) return;
            if (data.type === "PROGRESS") {
              setGenerationProgress(data.progress);
              return;
            }
            if (data.type === "RESULT") {
              clearAnimationTimer();
              finishWorker();
              stopGeneratingUi();
              commitState(
                createChatNoirGameFromBlocked(
                  data.result.rows,
                  data.result.cols,
                  data.result.difficulty,
                  data.result.seed,
                  data.result.blocked,
                ),
              );
              setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
              if (animationStarted) bumpRevealKey();
              return;
            }
            if (data.type === "ERROR") {
              fallbackToSync();
            }
          };

          worker.onerror = () => {
            if (reqId !== requestIdRef.current) return;
            fallbackToSync();
          };

          const payload: WorkerGenerateRequest = {
            type: "GENERATE",
            requestId: reqId,
            rows: nextRows,
            cols: nextCols,
            difficulty: nextDiff,
            seed: nextSeed,
          };
          worker.postMessage(payload);
          return;
        } catch {
          clearAnimationTimer();
          finishWorker();
          stopGeneratingUi();
        }
      }

      commitSync();
    },
    [stateRef, commitState, cancelPendingGeneration, clearAnimationTimer, configRef, bumpRevealKey],
  );

  const selectDifficulty = useCallback(
    (difficulty: Difficulty) => {
      updateConfig({ difficulty });
      startNewGame({ difficulty });
    },
    [updateConfig, startNewGame],
  );

  const selectGridSize = useCallback(
    (size: number) => {
      updateConfig({ rows: size, cols: size });
      startNewGame({ rows: size, cols: size });
    },
    [updateConfig, startNewGame],
  );

  const startDaily = useCallback(() => {
    const dailySeed = getDailySeed();
    startNewGame({ rows: DEFAULT_GRID_SIZE, cols: DEFAULT_GRID_SIZE, seed: dailySeed });
    setAnnouncement(msg("game.chatNoir.announce.startedDaily"));
  }, [startNewGame]);

  const undo = useCallback(() => {
    if (isGeneratingRef.current) return;
    const cur = stateRef.current;
    if (cur.cursor === 0) return;
    const wasReviewing = cur.cursor < cur.moves.length;
    setHintCellIdx(null);
    commitState(undoTurn(cur), wasReviewing);
    setAnnouncement(msg("game.chatNoir.announce.undid"));
  }, [stateRef, commitState]);

  const seek = useCallback(
    (step: number) => {
      if (isGeneratingRef.current) return;
      const cur = stateRef.current;
      setHintCellIdx(null);
      commitState(seekStep(cur, step));
    },
    [stateRef, commitState],
  );

  const loadFromHistory = useCallback(
    (entry: ChatNoirHistoryEntry) => {
      cancelPendingGeneration();
      setHintCellIdx(null);
      commitState(restoreChatNoirHistoryEntry(entry));
      setAnnouncement(msg("game.chatNoir.announce.loadedReplay", { seed: entry.seed }));
    },
    [commitState, cancelPendingGeneration],
  );

  const isDaily = isDailyState(state.seed, state.rows, state.cols);

  return {
    state,
    boardState,
    config,
    history: base.history,
    unreadableHistory: base.unreadableHistory,
    storageAvailable: base.storageAvailable,
    field,
    catDist,
    dagCells,
    thoughtTrace,
    hintCellIdx,
    announcement,
    isGenerating,
    generationProgress,
    generationKey,
    generationRevealKey,
    isDaily,
    playCell,
    requestHint,
    describeBoard,
    startNewGame,
    selectDifficulty,
    selectGridSize,
    startDaily,
    undo,
    seek,
    loadFromHistory,
    updateConfig,
    deleteHistoryEntry: base.deleteHistoryEntry,
    clearHistory: base.clearHistory,
  };
}
