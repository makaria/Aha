import {
  clampDim,
  clampMines,
  compute3BV,
  computeCounts,
  detectPreset,
  floodReveal,
  forEachNeighbor,
  generateRandomMines,
  PRESETS,
} from "./board";
import { randomSeed } from "@/lib/prng";
import { diagnoseLoss, generateNoGuessMines } from "./solver";
import type { MineSweeperState, PresetId } from "./types";

export interface CreateMineSweeperOptions {
  preset?: PresetId;
  rows?: number;
  cols?: number;
  mines?: number;
  seed?: number;
  noGuess?: boolean;
}

export function createMineSweeperGame(options: CreateMineSweeperOptions = {}): MineSweeperState {
  const presetSpec =
    options.preset && options.preset !== "custom" ? PRESETS[options.preset] : undefined;
  const rows = clampDim(options.rows ?? presetSpec?.rows ?? PRESETS.beginner.rows);
  const cols = clampDim(options.cols ?? presetSpec?.cols ?? PRESETS.beginner.cols);
  const minesCount = clampMines(
    options.mines ?? presetSpec?.mines ?? PRESETS.beginner.mines,
    rows,
    cols,
  );
  const preset = detectPreset(rows, cols, minesCount);
  const seed = options.seed ?? randomSeed();
  const noGuess = options.noGuess ?? true;
  const total = rows * cols;

  return {
    preset,
    rows,
    cols,
    minesCount,
    seed,
    noGuess,
    generated: false,
    firstClickIdx: -1,
    mines: new Uint8Array(total),
    counts: new Uint8Array(total),
    revealed: new Uint8Array(total),
    flagged: new Uint8Array(total),
    status: "ready",
    explodedIdx: -1,
    revealedCount: 0,
    flaggedCount: 0,
    clicks: 0,
    threeBv: 0,
    elapsedMs: 0,
    moves: [],
    lossDiagnosis: null,
  };
}

function finalizeWin(
  mines: Uint8Array,
  flagged: Uint8Array,
): { flagged: Uint8Array; flaggedCount: number } {
  const nextFlagged = flagged.slice();
  let count = 0;
  for (let i = 0; i < mines.length; i++) {
    if (mines[i] === 1) {
      nextFlagged[i] = 1;
      count++;
    } else if (nextFlagged[i] === 1) {
      count++;
    }
  }
  return { flagged: nextFlagged, flaggedCount: count };
}

/**
 * Reveals a hidden unflagged cell. On the very first click, generates mines with a guaranteed
 * safe 3x3 opening (and 100% logically solvable if `noGuess` is enabled).
 */
export function revealCell(state: MineSweeperState, idx: number): MineSweeperState {
  const total = state.rows * state.cols;
  if (idx < 0 || idx >= total) return state;
  if (state.status === "win" || state.status === "lose") return state;
  if (state.revealed[idx] === 1 || state.flagged[idx] === 1) return state;

  let mines = state.mines;
  let counts = state.counts;
  let threeBv = state.threeBv;
  let generated = state.generated;
  let firstClickIdx = state.firstClickIdx;

  if (!generated) {
    mines = state.noGuess
      ? generateNoGuessMines(state.rows, state.cols, state.minesCount, state.seed, idx)
      : generateRandomMines(state.rows, state.cols, state.minesCount, state.seed, idx);
    counts = computeCounts(mines, state.rows, state.cols);
    threeBv = compute3BV(mines, counts, state.rows, state.cols);
    generated = true;
    firstClickIdx = idx;
  }

  // Hit a mine -> lose with post-loss CSP diagnosis
  if (mines[idx] === 1) {
    const lossDiagnosis = diagnoseLoss(state);
    const revealed = state.revealed.slice();
    revealed[idx] = 1;
    return {
      ...state,
      generated,
      firstClickIdx,
      mines,
      counts,
      threeBv,
      revealed,
      status: "lose",
      explodedIdx: idx,
      clicks: state.clicks + 1,
      moves: [...state.moves, idx],
      lossDiagnosis,
    };
  }

  const revealed = state.revealed.slice();
  const added = floodReveal(idx, state.rows, state.cols, counts, revealed, state.flagged, mines);
  if (added === 0) return state;

  const revealedCount = state.revealedCount + added;
  const safeTarget = total - state.minesCount;
  const isWin = revealedCount >= safeTarget;

  let nextFlagged = state.flagged;
  let nextFlaggedCount = state.flaggedCount;
  if (isWin) {
    const fin = finalizeWin(mines, state.flagged);
    nextFlagged = fin.flagged;
    nextFlaggedCount = fin.flaggedCount;
  }

  return {
    ...state,
    generated,
    firstClickIdx,
    mines,
    counts,
    threeBv,
    revealed,
    flagged: nextFlagged,
    flaggedCount: nextFlaggedCount,
    revealedCount,
    status: isWin ? "win" : "playing",
    clicks: state.clicks + 1,
    moves: [...state.moves, idx],
  };
}

/**
 * Toggles a flag on an unrevealed cell.
 */
export function toggleFlag(state: MineSweeperState, idx: number): MineSweeperState {
  const total = state.rows * state.cols;
  if (idx < 0 || idx >= total) return state;
  if (state.status === "win" || state.status === "lose") return state;
  if (state.revealed[idx] === 1) return state;

  const flagged = state.flagged.slice();
  const wasFlagged = flagged[idx] === 1;
  flagged[idx] = wasFlagged ? 0 : 1;

  return {
    ...state,
    flagged,
    flaggedCount: state.flaggedCount + (wasFlagged ? -1 : 1),
    clicks: state.clicks + 1,
    moves: [...state.moves, -(idx + 1)],
  };
}

/**
 * Chords a revealed numbered cell: if adjacent flags equal its number, reveals all remaining
 * unflagged hidden neighbors atomically.
 */
export function chordCell(state: MineSweeperState, idx: number): MineSweeperState {
  const total = state.rows * state.cols;
  if (idx < 0 || idx >= total) return state;
  if (state.status !== "playing" || !state.generated) return state;
  if (state.revealed[idx] === 0) return state;

  const targetCount = state.counts[idx];
  if (targetCount === 0) return state;

  let adjFlags = 0;
  const hiddenNeighbors: number[] = [];
  forEachNeighbor(idx, state.rows, state.cols, (nIdx) => {
    if (state.flagged[nIdx] === 1) {
      adjFlags++;
    } else if (state.revealed[nIdx] === 0) {
      hiddenNeighbors.push(nIdx);
    }
  });

  if (adjFlags !== targetCount || hiddenNeighbors.length === 0) {
    return state;
  }

  // Check if any unflagged neighbor is a mine (misplaced flag -> lose)
  let hitMineIdx = -1;
  for (const nIdx of hiddenNeighbors) {
    if (state.mines[nIdx] === 1) {
      hitMineIdx = nIdx;
      break;
    }
  }

  if (hitMineIdx !== -1) {
    const lossDiagnosis = diagnoseLoss(state);
    const revealed = state.revealed.slice();
    revealed[hitMineIdx] = 1;
    return {
      ...state,
      revealed,
      status: "lose",
      explodedIdx: hitMineIdx,
      clicks: state.clicks + 1,
      moves: [...state.moves, hitMineIdx],
      lossDiagnosis,
    };
  }

  const revealed = state.revealed.slice();
  let added = 0;
  for (const nIdx of hiddenNeighbors) {
    added += floodReveal(
      nIdx,
      state.rows,
      state.cols,
      state.counts,
      revealed,
      state.flagged,
      state.mines,
    );
  }
  if (added === 0) return state;

  const revealedCount = state.revealedCount + added;
  const safeTarget = total - state.minesCount;
  const isWin = revealedCount >= safeTarget;

  let nextFlagged = state.flagged;
  let nextFlaggedCount = state.flaggedCount;
  if (isWin) {
    const fin = finalizeWin(state.mines, state.flagged);
    nextFlagged = fin.flagged;
    nextFlaggedCount = fin.flaggedCount;
  }

  return {
    ...state,
    revealed,
    flagged: nextFlagged,
    flaggedCount: nextFlaggedCount,
    revealedCount,
    status: isWin ? "win" : "playing",
    clicks: state.clicks + 1,
    moves: [...state.moves, ...hiddenNeighbors],
  };
}

/**
 * Restarts the exact same board seed & opening position so the player can retry cleanly.
 */
export function retrySameBoard(state: MineSweeperState): MineSweeperState {
  const fresh = createMineSweeperGame({
    preset: state.preset,
    rows: state.rows,
    cols: state.cols,
    mines: state.minesCount,
    seed: state.seed,
    noGuess: state.noGuess,
  });

  if (state.firstClickIdx >= 0) {
    return revealCell(fresh, state.firstClickIdx);
  }
  return fresh;
}

export function computeThreeBvPerSec(threeBv: number, elapsedMs: number): number {
  if (threeBv <= 0 || elapsedMs <= 0) return 0;
  return threeBv / (elapsedMs / 1000);
}

export function computeEfficiencyPct(threeBv: number, clicks: number): number {
  if (threeBv <= 0 || clicks <= 0) return 0;
  return Math.round((threeBv / clicks) * 100);
}

export function formatExactTime(elapsedMs: number): string {
  const secs = elapsedMs / 1000;
  return `${secs.toFixed(2)}s`;
}

export function formatCounterTime(elapsedMs: number): string {
  const secs = Math.min(999, Math.floor(elapsedMs / 1000));
  return String(secs).padStart(3, "0");
}
