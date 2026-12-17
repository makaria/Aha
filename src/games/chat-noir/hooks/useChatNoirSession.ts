import { useCallback, useEffect, useMemo, useState } from "react";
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
} from "../engine";

export type { UrlSyncAdapter, PersistenceAdapter };

export const NOOP_URL_ADAPTER: UrlSyncAdapter<ChatNoirSearch> =
  createNoopUrlAdapter<ChatNoirSearch>();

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

  useEffect(() => {
    preloadChatNoirSounds();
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

  const { state, stateRef, config, commitState, updateConfig, recordCompletedGame } = base;

  const field = useMemo(
    () => computeEscapeField(state.rows, state.cols, state.blocked),
    [state.rows, state.cols, state.blocked],
  );

  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  const catDist = field.dist[catIdx];

  const dagCells = useMemo(() => {
    if (!config.showPaths) return new Set<number>();
    return getShortestPathDagCells(catIdx, field, state.blocked);
  }, [config.showPaths, catIdx, field, state.blocked]);

  const thoughtTrace = useMemo<CatThoughtTrace | null>(() => {
    if (
      traceDisabled ||
      !config.showMindSteps ||
      state.status !== "playing" ||
      state.rows * state.cols > DESKTOP_CANVAS_CELL_THRESHOLD
    ) {
      return null;
    }
    const prevCatIdx =
      state.cursor > 0 && state.history[state.cursor - 1]
        ? toIndex(
            state.history[state.cursor - 1].catBefore.x,
            state.history[state.cursor - 1].catBefore.y,
            state.cols,
          )
        : undefined;
    return traceCatThought(
      state.cat,
      state.rows,
      state.cols,
      state.blocked,
      state.difficulty,
      state.seed,
      state.cursor,
      field,
      prevCatIdx,
    );
  }, [traceDisabled, config.showMindSteps, state, field]);

  const playCell = useCallback(
    (x: number, y: number) => {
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
    setAnnouncement(summarizeHexBoard(stateRef.current, field, t));
  }, [stateRef, field, t]);

  const startNewGame = useCallback(
    (overrides?: { difficulty?: Difficulty; rows?: number; cols?: number; seed?: number }) => {
      const cur = stateRef.current;
      const nextRows = clampGridSize(overrides?.rows ?? cur.rows);
      const nextCols = clampGridSize(overrides?.cols ?? cur.cols);
      const nextDiff = overrides?.difficulty ?? cur.difficulty;
      const nextSeed = overrides?.seed ?? randomSeed();
      setHintCellIdx(null);
      commitState(
        createChatNoirGame({
          rows: nextRows,
          cols: nextCols,
          difficulty: nextDiff,
          seed: nextSeed,
        }),
      );
      const newGameKey =
        nextDiff === "easy"
          ? "game.chatNoir.announce.newGame.easy"
          : nextDiff === "normal"
            ? "game.chatNoir.announce.newGame.normal"
            : "game.chatNoir.announce.newGame.hard";
      setAnnouncement(msg(newGameKey, { rows: nextRows, cols: nextCols }));
    },
    [stateRef, commitState],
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
    const cur = stateRef.current;
    if (cur.cursor === 0) return;
    const wasReviewing = cur.cursor < cur.moves.length;
    setHintCellIdx(null);
    commitState(undoTurn(cur), wasReviewing);
    setAnnouncement(msg("game.chatNoir.announce.undid"));
  }, [stateRef, commitState]);

  const seek = useCallback(
    (step: number) => {
      const cur = stateRef.current;
      setHintCellIdx(null);
      commitState(seekStep(cur, step));
    },
    [stateRef, commitState],
  );

  const loadFromHistory = useCallback(
    (entry: ChatNoirHistoryEntry) => {
      setHintCellIdx(null);
      commitState(
        createChatNoirGame({
          rows: entry.rows,
          cols: entry.cols,
          difficulty: entry.difficulty,
          seed: entry.seed,
          moves: entry.moves,
          cursor: 0,
        }),
      );
      setAnnouncement(msg("game.chatNoir.announce.loadedReplay", { seed: entry.seed }));
    },
    [commitState],
  );

  const isDaily = isDailyState(state.seed, state.rows, state.cols);

  return {
    state,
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
