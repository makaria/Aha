import type { MineSweeperSearch } from "../search";
import { clampDim, clampMines, detectPreset, PRESETS } from "./board";
import { createMineSweeperGame, revealCell } from "./game";
import {
  decodeMineSweeperReplay,
  encodeMineSweeperReplay,
  MAX_REPLAY_URL_CHARS,
} from "./replayCodec";
import type { MineSweeperState } from "./types";

export type { MineSweeperSearch };

const SEARCH_PARAM_KEYS = ["p", "r", "c", "m", "s", "ng", "f", "g", "t"] as const;

export function hasSearchParams(search: MineSweeperSearch): boolean {
  return (
    search.p !== undefined ||
    search.r !== undefined ||
    search.c !== undefined ||
    search.m !== undefined ||
    search.s !== undefined ||
    search.ng !== undefined ||
    search.f !== undefined ||
    search.g !== undefined
  );
}

export function hasReplayParams(search: MineSweeperSearch): boolean {
  return search.g !== undefined || search.t !== undefined || search.f !== undefined;
}

export function searchEquals(a: MineSweeperSearch, b: MineSweeperSearch): boolean {
  return (
    a.p === b.p &&
    a.r === b.r &&
    a.c === b.c &&
    a.m === b.m &&
    a.s === b.s &&
    a.ng === b.ng &&
    a.f === b.f &&
    a.g === b.g &&
    a.t === b.t
  );
}

export function stateToSearch(
  state: MineSweeperState,
  options?: { includeReplay?: boolean },
): MineSweeperSearch {
  const shouldEncodeReplay =
    state.moves.length > 0 &&
    (options?.includeReplay === true || state.cursor < state.moves.length);

  if (shouldEncodeReplay) {
    const encoded = encodeMineSweeperReplay(state);
    if (encoded.length > 0 && encoded.length <= MAX_REPLAY_URL_CHARS) {
      const out: MineSweeperSearch = { g: encoded };
      if (state.cursor < state.moves.length) {
        out.t = state.cursor;
      }
      return out;
    }
  }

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
  return out;
}

export function gameFromSearch(search: MineSweeperSearch): MineSweeperState {
  if (search.g) {
    const decoded = decodeMineSweeperReplay(search.g, search.t);
    if (decoded) return decoded;
  }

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
  const isReviewing = state.cursor < state.moves.length;
  const statusLabel = isReviewing
    ? `Step ${state.cursor}/${state.moves.length}`
    : state.status === "ready"
      ? "New Game"
      : `In progress · ${state.minesCount - state.flaggedCount} mines left`;
  return {
    title: `Mine Sweeper (${presetLabel} · ${statusLabel})`,
    description: `Mine Sweeper (${presetLabel} · ${mode} · ${statusLabel} · #${state.seed}) — Classic minesweeper with CSP solver.`,
  };
}

/**
 * Lazily builds a compact shareable URL (encoding in-progress, completed, or scrubbed replays).
 */
export function buildMineSweeperShareUrl(state: MineSweeperState, currentHref: string): string {
  const search = stateToSearch(state, { includeReplay: true });
  try {
    const url = new URL(currentHref);
    for (const key of SEARCH_PARAM_KEYS) {
      url.searchParams.delete(key);
    }
    for (const key of SEARCH_PARAM_KEYS) {
      const val = search[key];
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
    return url.toString();
  } catch {
    const params = new URLSearchParams();
    for (const key of SEARCH_PARAM_KEYS) {
      const val = search[key];
      if (val !== undefined) {
        params.set(key, String(val));
      }
    }
    const qs = params.toString();
    return qs ? `${currentHref}?${qs}` : currentHref;
  }
}

export function buildMineSweeperSummaryText(state: MineSweeperState): string {
  const { description } = formatMineSweeperShareMeta(state);
  return description;
}
