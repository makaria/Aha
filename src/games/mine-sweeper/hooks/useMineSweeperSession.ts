import { useCallback, useMemo, useRef, useState } from "react";
import { createNoopUrlAdapter, useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { useGameTimer } from "@/hooks/useGameTimer";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import type { Message } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { useT } from "@/i18n/react";
import { formatMessage } from "@/i18n/translate";
import type { PersistenceAdapter } from "@/lib/gamePersistence";
import {
  analyzeBoard,
  buildMineActionAnnouncement,
  buildMineWinAnnouncement,
  chordCell,
  describeMineCellName,
  summarizeMineBoard,
  clampDim,
  clampMines,
  createMineSweeperGame,
  DEFAULT_MINE_SWEEPER_CONFIG,
  detectPreset,
  gameFromSearch,
  getDailySeed,
  hasReplayParams,
  hasSearchParams,
  isDailyState,
  mineSweeperPersistence,
  parseMineSweeperConfig,
  parseMineSweeperSearch,
  playBoomSound,
  playChordSound,
  playFlagSound,
  playRevealSound,
  playWinSound,
  PRESETS,
  randomSeed,
  retrySameBoard,
  revealCell,
  searchEquals,
  seekStep,
  stateToSearch,
  toggleFlag,
  type CachedMineBoard,
  type InteractionMode,
  type MineSweeperConfig,
  type MineSweeperHistoryEntry,
  type MineSweeperSearch,
  type MineSweeperState,
  type PresetId,
  type SolverAnalysis,
  type SolverHint,
} from "../engine";

export type { UrlSyncAdapter, PersistenceAdapter };

export const NOOP_URL_ADAPTER: UrlSyncAdapter<MineSweeperSearch> =
  createNoopUrlAdapter<MineSweeperSearch>();

export interface UseMineSweeperSessionOptions {
  urlAdapter?: UrlSyncAdapter<MineSweeperSearch>;
  persistence?: PersistenceAdapter<MineSweeperConfig, MineSweeperHistoryEntry, MineSweeperState>;
}

export function useMineSweeperSession({
  urlAdapter = NOOP_URL_ADAPTER,
  persistence = mineSweeperPersistence,
}: UseMineSweeperSessionOptions = {}) {
  const t = useT();
  const [mode, setMode] = useState<InteractionMode>("reveal");
  const [activeHint, setActiveHint] = useState<SolverHint | null>(null);
  const [replayMode, setReplayMode] = useState(false);
  const [announcement, setAnnouncement] = useState<Message | string | null>(null);
  const cachedBoardRef = useRef<{ key: string; board: CachedMineBoard } | null>(null);
  const resetTimerRef = useRef<() => void>(() => {});

  const base = useGameSession<
    MineSweeperState,
    MineSweeperConfig,
    MineSweeperHistoryEntry,
    MineSweeperSearch
  >({
    urlAdapter,
    persistence,
    defaultConfig: DEFAULT_MINE_SWEEPER_CONFIG,
    hasSearchParams,
    hasReplayParams,
    searchEquals,
    stateToSearch,
    parseRestoredSearch: parseMineSweeperSearch,
    gameFromSearch,
    gameFromConfig: (cfg) => {
      const safe = parseMineSweeperConfig(cfg);
      return createMineSweeperGame({
        preset: safe.preset,
        rows: safe.rows,
        cols: safe.cols,
        mines: safe.mines,
        noGuess: safe.noGuess,
      });
    },
    canHydrateState: (cur) => cur.status === "ready" && cur.clicks === 0,
    isInProgress: (s) => s.moves.length > 0 && s.status === "playing",
    onExternalSync: () => {
      setActiveHint(null);
      setReplayMode(false);
      resetTimerRef.current();
    },
  });

  const { state, stateRef, config, commitState, updateConfig, recordCompletedGame } = base;

  const boardKey = `${state.seed}:${state.rows}:${state.cols}:${state.minesCount}:${state.noGuess}`;
  if (state.generated) {
    if (
      cachedBoardRef.current?.key !== boardKey ||
      cachedBoardRef.current.board.firstClickIdx !== state.firstClickIdx
    ) {
      cachedBoardRef.current = {
        key: boardKey,
        board: {
          firstClickIdx: state.firstClickIdx,
          mines: state.mines,
          counts: state.counts,
          threeBv: state.threeBv,
        },
      };
    }
  }

  const isReviewing = state.cursor < state.moves.length;
  const showReplayAction = isReviewing || replayMode;
  const { getElapsedMs: getCurrentElapsedMs, reset: resetTimer } = useGameTimer({
    running: state.status === "playing" && !isReviewing,
  });
  resetTimerRef.current = resetTimer;

  const finalizeIfEnded = useCallback(
    (prev: MineSweeperState, next: MineSweeperState): MineSweeperState => {
      if (prev.status !== next.status && (next.status === "win" || next.status === "lose")) {
        const finalMs = Math.max(10, Math.round(getCurrentElapsedMs()));
        const stamped: MineSweeperState = { ...next, elapsedMs: finalMs };
        recordCompletedGame(stamped);
        return stamped;
      }
      return next;
    },
    [getCurrentElapsedMs, recordCompletedGame],
  );

  // Reveal and chord share every step except the cell transform and their mid-game sound/label,
  // so they funnel through one handler instead of two near-identical copies.
  const handleCellAction = useCallback(
    (idx: number, kind: "reveal" | "chord") => {
      const cur = stateRef.current;
      const wasReviewing = cur.cursor < cur.moves.length;
      if (cur.status === "ready" && cur.cursor === 0) {
        resetTimer();
      }
      const rawNext = kind === "reveal" ? revealCell(cur, idx) : chordCell(cur, idx);
      if (rawNext === cur) {
        if (kind === "chord") {
          setAnnouncement(
            t("game.mineSweeper.announce.chordNoop", {
              cell: describeMineCellName(idx, cur.cols, t),
              count: cur.counts[idx],
            }),
          );
        }
        return;
      }

      setActiveHint(null);
      setReplayMode(false);
      const next = finalizeIfEnded(cur, rawNext);
      commitState(next, wasReviewing);

      if (getSoundEnabled()) {
        if (next.status === "win") playWinSound();
        else if (next.status === "lose") playBoomSound();
        else if (kind === "reveal") playRevealSound();
        else playChordSound();
      }
      if (next.status === "win") {
        setAnnouncement(buildMineWinAnnouncement(next, t));
      } else if (next.status === "lose") {
        setAnnouncement(buildMineActionAnnouncement(cur, next, idx, kind, t));
      } else {
        setAnnouncement(buildMineActionAnnouncement(cur, next, idx, kind, t));
      }
    },
    [t, stateRef, commitState, finalizeIfEnded],
  );

  const handleReveal = useCallback(
    (idx: number) => handleCellAction(idx, "reveal"),
    [handleCellAction],
  );
  const handleChord = useCallback(
    (idx: number) => handleCellAction(idx, "chord"),
    [handleCellAction],
  );

  const handleFlag = useCallback(
    (idx: number) => {
      const cur = stateRef.current;
      const wasReviewing = cur.cursor < cur.moves.length;
      if (cur.status === "ready" && cur.cursor === 0) {
        resetTimer();
      }
      const next = toggleFlag(cur, idx);
      if (next === cur) return;

      setActiveHint(null);
      setReplayMode(false);
      commitState(next, wasReviewing);
      setAnnouncement(
        buildMineActionAnnouncement(cur, next, idx, next.flagged[idx] === 1 ? "flag" : "unflag", t),
      );
      if (getSoundEnabled()) {
        playFlagSound(next.flagged[idx] === 1);
      }
    },
    [t, stateRef, commitState, resetTimer],
  );

  const startNewGame = useCallback(
    (overrides?: {
      preset?: PresetId;
      rows?: number;
      cols?: number;
      mines?: number;
      seed?: number;
      noGuess?: boolean;
    }) => {
      const cur = stateRef.current;
      const presetSpec =
        overrides?.preset && overrides.preset !== "custom" ? PRESETS[overrides.preset] : undefined;
      const nextRows = clampDim(overrides?.rows ?? presetSpec?.rows ?? cur.rows);
      const nextCols = clampDim(overrides?.cols ?? presetSpec?.cols ?? cur.cols);
      const nextMines = clampMines(
        overrides?.mines ?? presetSpec?.mines ?? cur.minesCount,
        nextRows,
        nextCols,
      );
      const nextPreset = detectPreset(nextRows, nextCols, nextMines);
      const nextSeed = overrides?.seed ?? randomSeed();
      const nextNoGuess = overrides?.noGuess ?? cur.noGuess;

      setActiveHint(null);
      setReplayMode(false);
      resetTimer();
      const next = createMineSweeperGame({
        preset: nextPreset,
        rows: nextRows,
        cols: nextCols,
        mines: nextMines,
        seed: nextSeed,
        noGuess: nextNoGuess,
      });
      commitState(next, true);
      const announceKey =
        nextPreset === "beginner"
          ? "game.mineSweeper.announce.newGame.beginner"
          : nextPreset === "intermediate"
            ? "game.mineSweeper.announce.newGame.intermediate"
            : nextPreset === "expert"
              ? "game.mineSweeper.announce.newGame.expert"
              : "game.mineSweeper.announce.newGame.custom";
      setAnnouncement(msg(announceKey, { cols: nextCols, rows: nextRows }));
    },
    [stateRef, commitState, resetTimer],
  );

  const startDaily = useCallback(() => {
    const dailySeed = getDailySeed();
    startNewGame({ seed: dailySeed });
    setAnnouncement(msg("game.mineSweeper.announce.startedDaily"));
  }, [startNewGame]);

  const handleRetry = useCallback(() => {
    const cur = stateRef.current;
    setActiveHint(null);
    setReplayMode(false);
    const next = retrySameBoard(cur);
    resetTimer(next.status === "playing");
    commitState(next, true);
    setAnnouncement(msg("game.mineSweeper.announce.retried"));
  }, [stateRef, commitState, resetTimer]);

  const selectPreset = useCallback(
    (preset: Exclude<PresetId, "custom">) => {
      const spec = PRESETS[preset];
      updateConfig({ preset, rows: spec.rows, cols: spec.cols, mines: spec.mines });
      startNewGame({ preset, rows: spec.rows, cols: spec.cols, mines: spec.mines });
    },
    [updateConfig, startNewGame],
  );

  const selectCustomBoard = useCallback(
    (rows: number, cols: number, mines: number) => {
      const r = clampDim(rows);
      const c = clampDim(cols);
      const m = clampMines(mines, r, c);
      const preset = detectPreset(r, c, m);
      updateConfig({ preset, rows: r, cols: c, mines: m });
      startNewGame({ preset, rows: r, cols: c, mines: m });
    },
    [updateConfig, startNewGame],
  );

  const toggleNoGuess = useCallback(() => {
    const nextNoGuess = !stateRef.current.noGuess;
    updateConfig({ noGuess: nextNoGuess });
    startNewGame({ noGuess: nextNoGuess });
  }, [stateRef, updateConfig, startNewGame]);

  const seek = useCallback(
    (step: number) => {
      const cur = stateRef.current;
      const key = `${cur.seed}:${cur.rows}:${cur.cols}:${cur.minesCount}:${cur.noGuess}`;
      const cached = cachedBoardRef.current?.key === key ? cachedBoardRef.current.board : undefined;
      const next = seekStep(cur, step, cached);
      if (next === cur) return;
      setActiveHint(null);
      setReplayMode(true);
      commitState(next, true);
    },
    [stateRef, commitState],
  );

  const loadFromHistory = useCallback(
    (entry: MineSweeperHistoryEntry) => {
      setActiveHint(null);
      resetTimer();
      if (entry.moves && entry.moves.length > 0) {
        setReplayMode(true);
        const next = createMineSweeperGame({
          preset: entry.preset,
          rows: entry.rows,
          cols: entry.cols,
          mines: entry.mines,
          seed: entry.seed,
          noGuess: entry.noGuess,
          moves: entry.moves,
          cursor: 0,
          elapsedMs: entry.elapsedMs,
        });
        commitState(next, true);
        setAnnouncement(msg("game.mineSweeper.announce.loadedReplay", { seed: entry.seed }));
        return;
      }
      setReplayMode(false);
      let next = createMineSweeperGame({
        preset: entry.preset,
        rows: entry.rows,
        cols: entry.cols,
        mines: entry.mines,
        seed: entry.seed,
        noGuess: entry.noGuess,
      });
      if (entry.firstClickIdx >= 0) {
        next = revealCell(next, entry.firstClickIdx);
        resetTimer(next.status === "playing");
      }
      commitState(next, true);
      setAnnouncement(msg("game.mineSweeper.announce.loadedSeed", { seed: entry.seed }));
    },
    [commitState, resetTimer],
  );

  const inspectorActive = config.showProbabilities || config.showDeduced || config.showSolverMind;

  const analysis = useMemo<SolverAnalysis | null>(() => {
    if (!inspectorActive || state.status !== "playing") return null;
    return analyzeBoard(state);
  }, [inspectorActive, state]);

  const requestHint = useCallback((): SolverHint | null => {
    const cur = stateRef.current;
    if (cur.status === "ready") {
      const centerIdx = Math.floor(cur.rows / 2) * cur.cols + Math.floor(cur.cols / 2);
      const hint: SolverHint = {
        cellIdx: centerIdx,
        action: "reveal",
        probability: 0,
        stage: 1,
        reason: msg("game.mineSweeper.hint.firstClick"),
      };
      setActiveHint(hint);
      setAnnouncement(
        t("game.mineSweeper.announce.hintAt", {
          cell: describeMineCellName(hint.cellIdx, cur.cols, t),
          reason: formatMessage(hint.reason, t),
        }),
      );
      return hint;
    }
    if (cur.status !== "playing") return null;
    const result = analysis ?? analyzeBoard(cur);
    if (result.hint) {
      setActiveHint(result.hint);
      setAnnouncement(
        t("game.mineSweeper.announce.hintAt", {
          cell: describeMineCellName(result.hint.cellIdx, cur.cols, t),
          reason: formatMessage(result.hint.reason, t),
        }),
      );
      return result.hint;
    }
    setAnnouncement(t("game.mineSweeper.announce.noHint"));
    return null;
  }, [t, stateRef, analysis]);

  const describeBoard = useCallback(() => {
    setAnnouncement(summarizeMineBoard(stateRef.current, t));
  }, [t, stateRef]);

  const isDaily = isDailyState(state.seed);

  return {
    state,
    config,
    history: base.history,
    unreadableHistory: base.unreadableHistory,
    storageAvailable: base.storageAvailable,
    mode,
    setMode,
    activeHint,
    clearHint: () => setActiveHint(null),
    analysis,
    announcement,
    getCurrentElapsedMs,
    isDaily,
    isReviewing,
    showReplayAction,
    reveal: handleReveal,
    flag: handleFlag,
    chord: handleChord,
    seek,
    startNewGame,
    startDaily,
    retry: handleRetry,
    selectPreset,
    selectCustomBoard,
    toggleNoGuess,
    updateConfig,
    loadFromHistory,
    deleteHistoryEntry: base.deleteHistoryEntry,
    clearHistory: base.clearHistory,
    requestHint,
    describeBoard,
  };
}
