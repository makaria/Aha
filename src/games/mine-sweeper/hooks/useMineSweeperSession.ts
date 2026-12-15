import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createNoopUrlAdapter, useGameSession, type UrlSyncAdapter } from "@/hooks/useGameSession";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import type { PersistenceAdapter } from "@/lib/gamePersistence";
import {
  analyzeBoard,
  chordCell,
  clampDim,
  clampMines,
  createMineSweeperGame,
  DEFAULT_MINE_SWEEPER_CONFIG,
  detectPreset,
  gameFromSearch,
  getDailySeed,
  hasSearchParams,
  isDailyState,
  mineSweeperPersistence,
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
  const [mode, setMode] = useState<InteractionMode>("reveal");
  const [activeHint, setActiveHint] = useState<SolverHint | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const timerAccumMsRef = useRef(0);
  const timerStartRef = useRef<number | null>(null);
  const cachedBoardRef = useRef<{ key: string; board: CachedMineBoard } | null>(null);

  const resetTimer = useCallback(() => {
    timerAccumMsRef.current = 0;
    timerStartRef.current = null;
  }, []);

  const getCurrentElapsedMs = useCallback(() => {
    if (timerStartRef.current === null) return timerAccumMsRef.current;
    return timerAccumMsRef.current + (performance.now() - timerStartRef.current);
  }, []);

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
    searchEquals,
    stateToSearch,
    gameFromSearch,
    gameFromConfig: (cfg) =>
      createMineSweeperGame({
        preset: cfg.preset,
        rows: cfg.rows,
        cols: cfg.cols,
        mines: cfg.mines,
        noGuess: cfg.noGuess,
      }),
    canHydrateState: (cur) => cur.status === "ready" && cur.clicks === 0,
    onExternalSync: () => {
      setActiveHint(null);
      resetTimer();
    },
  });

  const { state, stateRef, config, configRef, commitState, updateConfig, recordCompletedGame } =
    base;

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

  // Manage play timer refs + visibilitychange auto-pause without polling React state on every tick.
  useEffect(() => {
    if (state.status !== "playing" || isReviewing) {
      if (timerStartRef.current !== null) {
        timerAccumMsRef.current += performance.now() - timerStartRef.current;
        timerStartRef.current = null;
      }
      if (state.status === "ready" && state.moves.length === 0) {
        timerAccumMsRef.current = 0;
      }
      return;
    }

    if (typeof document !== "undefined" && !document.hidden) {
      timerStartRef.current = performance.now();
    }

    const onVisChange = () => {
      if (document.hidden) {
        if (timerStartRef.current !== null) {
          timerAccumMsRef.current += performance.now() - timerStartRef.current;
          timerStartRef.current = null;
        }
      } else if (
        stateRef.current.status === "playing" &&
        stateRef.current.cursor === stateRef.current.moves.length
      ) {
        timerStartRef.current = performance.now();
      }
    };

    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [state.status, state.moves.length, isReviewing, stateRef]);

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
      const rawNext = kind === "reveal" ? revealCell(cur, idx) : chordCell(cur, idx);
      if (rawNext === cur) return;

      setActiveHint(null);
      const next = finalizeIfEnded(cur, rawNext);
      const syncUrl =
        kind === "reveal" ? !cur.generated || next.status !== "playing" : next.status !== "playing";
      commitState(next, syncUrl);

      if (getSoundEnabled()) {
        if (next.status === "win") playWinSound();
        else if (next.status === "lose") playBoomSound();
        else if (kind === "reveal") playRevealSound();
        else playChordSound();
      }
      if (next.status === "win") {
        setAnnouncement(`Board cleared in ${(next.elapsedMs / 1000).toFixed(2)} seconds.`);
      } else if (next.status === "lose") {
        setAnnouncement(
          kind === "reveal"
            ? (next.lossDiagnosis?.summary ?? "Hit a mine.")
            : (next.lossDiagnosis?.summary ?? "Hit a mine while chording."),
        );
      }
    },
    [stateRef, commitState, finalizeIfEnded],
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
      const next = toggleFlag(cur, idx);
      if (next === cur) return;

      setActiveHint(null);
      commitState(next, false);
      if (getSoundEnabled()) {
        playFlagSound(next.flagged[idx] === 1);
      }
    },
    [stateRef, commitState],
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
      setAnnouncement(`Started new ${nextPreset} ${nextCols} by ${nextRows} board.`);
    },
    [stateRef, commitState, resetTimer],
  );

  const startDaily = useCallback(() => {
    const dailySeed = getDailySeed();
    startNewGame({ seed: dailySeed });
    setAnnouncement("Started today's Daily Mine Sweeper challenge.");
  }, [startNewGame]);

  const handleRetry = useCallback(() => {
    const cur = stateRef.current;
    setActiveHint(null);
    resetTimer();
    const next = retrySameBoard(cur);
    commitState(next, true);
    setAnnouncement("Restarted the same Mine Sweeper board.");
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
    const nextNoGuess = !configRef.current.noGuess;
    updateConfig({ noGuess: nextNoGuess });
    startNewGame({ noGuess: nextNoGuess });
  }, [configRef, updateConfig, startNewGame]);

  const seek = useCallback(
    (step: number) => {
      const cur = stateRef.current;
      const key = `${cur.seed}:${cur.rows}:${cur.cols}:${cur.minesCount}:${cur.noGuess}`;
      const cached = cachedBoardRef.current?.key === key ? cachedBoardRef.current.board : undefined;
      const next = seekStep(cur, step, cached);
      if (next === cur) return;
      setActiveHint(null);
      commitState(next, true);
    },
    [stateRef, commitState],
  );

  const loadFromHistory = useCallback(
    (entry: MineSweeperHistoryEntry) => {
      setActiveHint(null);
      resetTimer();
      if (entry.moves && entry.moves.length > 0) {
        const next = createMineSweeperGame({
          preset: entry.preset,
          rows: entry.rows,
          cols: entry.cols,
          mines: entry.mines,
          seed: entry.seed,
          noGuess: entry.noGuess,
          moves: entry.moves,
          cursor: 0,
        });
        commitState(next, true);
        setAnnouncement(`Loaded replay for seed #${entry.seed}.`);
        return;
      }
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
      }
      commitState(next, true);
      setAnnouncement(`Loaded seed #${entry.seed} from history.`);
    },
    [commitState, resetTimer],
  );

  const inspectorActive = config.showProbabilities || config.showDeduced || config.showSolverMind;

  const analysis = useMemo<SolverAnalysis | null>(() => {
    if (!inspectorActive || state.status !== "playing") return null;
    return analyzeBoard(state);
  }, [inspectorActive, state]);

  const requestHint = useCallback(() => {
    const cur = stateRef.current;
    if (cur.status === "ready") {
      const centerIdx = Math.floor(cur.rows / 2) * cur.cols + Math.floor(cur.cols / 2);
      const hint: SolverHint = {
        cellIdx: centerIdx,
        action: "reveal",
        probability: 0,
        stage: 1,
        reason: "First click is always a guaranteed safe 3×3 opening — try the center!",
      };
      setActiveHint(hint);
      setAnnouncement(hint.reason);
      return;
    }
    if (cur.status !== "playing") return;
    const result = analysis ?? analyzeBoard(cur);
    if (result.hint) {
      setActiveHint(result.hint);
      setAnnouncement(result.hint.reason);
    }
  }, [stateRef, analysis]);

  const isDaily = isDailyState(state.seed);

  return {
    state,
    config,
    history: base.history,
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
    clearHistory: base.clearHistory,
    requestHint,
  };
}
