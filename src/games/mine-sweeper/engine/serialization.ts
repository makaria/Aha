import type { MineSweeperSearch } from "../search";
import { clampDim, clampMines, detectPreset, PRESETS } from "./board";
import { createMineSweeperGame, revealCell } from "./game";
import type { MineSweeperState } from "./types";

export type { MineSweeperSearch };

export function hasSearchParams(search: MineSweeperSearch): boolean {
  return (
    search.p !== undefined ||
    search.r !== undefined ||
    search.c !== undefined ||
    search.m !== undefined ||
    search.s !== undefined ||
    search.ng !== undefined ||
    search.f !== undefined
  );
}

export function searchEquals(a: MineSweeperSearch, b: MineSweeperSearch): boolean {
  return (
    a.p === b.p &&
    a.r === b.r &&
    a.c === b.c &&
    a.m === b.m &&
    a.s === b.s &&
    a.ng === b.ng &&
    a.f === b.f
  );
}

export function stateToSearch(state: MineSweeperState): MineSweeperSearch {
  const out: MineSweeperSearch = {
    s: state.seed,
  };
  if (state.preset !== "custom") {
    out.p = state.preset;
  } else {
    out.r = state.rows;
    out.c = state.cols;
    out.m = state.minesCount;
  }
  if (!state.noGuess) {
    out.ng = 0;
  }
  if (state.firstClickIdx >= 0) {
    out.f = state.firstClickIdx;
  }
  return out;
}

export function gameFromSearch(search: MineSweeperSearch): MineSweeperState {
  const presetSpec = search.p && search.p !== "custom" ? PRESETS[search.p] : undefined;
  const rows = clampDim(search.r ?? presetSpec?.rows ?? PRESETS.beginner.rows);
  const cols = clampDim(search.c ?? presetSpec?.cols ?? PRESETS.beginner.cols);
  const mines = clampMines(search.m ?? presetSpec?.mines ?? PRESETS.beginner.mines, rows, cols);
  const preset = detectPreset(rows, cols, mines);
  const noGuess = search.ng !== 0;

  const base = createMineSweeperGame({
    preset,
    rows,
    cols,
    mines,
    seed: search.s,
    noGuess,
  });

  if (
    search.f !== undefined &&
    Number.isInteger(search.f) &&
    search.f >= 0 &&
    search.f < rows * cols
  ) {
    return revealCell(base, search.f);
  }
  return base;
}

export function formatMineSweeperShareMeta(state: MineSweeperState): {
  title: string;
  description: string;
} {
  const presetLabel =
    state.preset === "custom"
      ? `${state.cols}×${state.rows}`
      : `${state.preset[0].toUpperCase()}${state.preset.slice(1)}`;
  const mode = state.noGuess ? "No-Guess" : "Classic";
  const timeStr = `${(state.elapsedMs / 1000).toFixed(2)}s`;

  if (state.status === "win") {
    const bvps = state.elapsedMs > 0 ? (state.threeBv / (state.elapsedMs / 1000)).toFixed(2) : "—";
    return {
      title: `Cleared in ${timeStr} · Mine Sweeper (${presetLabel})`,
      description: `Mine Sweeper (${presetLabel} · ${mode} · #${state.seed}) — Cleared in ${timeStr} (3BV ${state.threeBv} · ${bvps}/s).`,
    };
  }
  if (state.status === "lose") {
    return {
      title: `Failed at ${timeStr} · Mine Sweeper (${presetLabel})`,
      description: `Mine Sweeper (${presetLabel} · ${mode} · #${state.seed}) — Mine detonated at ${timeStr}.`,
    };
  }
  const statusLabel =
    state.status === "ready"
      ? "New Game"
      : `In progress · ${state.minesCount - state.flaggedCount} mines left`;
  return {
    title: `Mine Sweeper (${presetLabel} · ${statusLabel})`,
    description: `Mine Sweeper (${presetLabel} · ${mode} · ${statusLabel} · #${state.seed}) — Classic minesweeper with CSP solver.`,
  };
}

export function buildMineSweeperSummaryText(state: MineSweeperState): string {
  const { description } = formatMineSweeperShareMeta(state);
  return description;
}
