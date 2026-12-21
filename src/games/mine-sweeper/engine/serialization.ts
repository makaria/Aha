import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import {
  MINE_SWEEPER_SEARCH_KEYS,
  parseMineSweeperSearch,
  type MineSweeperSearch,
} from "../search";
import { ParseError } from "@/lib/parse";
import { detectPreset, maxMinesForBoard, PRESETS } from "./board";
import { createMineSweeperGame, revealCell } from "./game";
import {
  decodeMineSweeperReplay,
  encodeMineSweeperReplay,
  MAX_REPLAY_URL_CHARS,
} from "./replayCodec";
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
  const safe = parseMineSweeperSearch(search);
  if (safe.g) {
    const decoded = decodeMineSweeperReplay(safe.g, safe.t);
    if (decoded) return decoded;
    const hasFallbackBoardParams =
      safe.p !== undefined ||
      safe.r !== undefined ||
      safe.c !== undefined ||
      safe.m !== undefined ||
      safe.s !== undefined ||
      safe.ng !== undefined ||
      safe.f !== undefined;
    if (!hasFallbackBoardParams) {
      throw new ParseError("search.g", "invalid replay code");
    }
  }

  const presetSpec = safe.p && safe.p !== "custom" ? PRESETS[safe.p] : undefined;
  const rows = safe.r ?? presetSpec?.rows ?? PRESETS.beginner.rows;
  const cols = safe.c ?? presetSpec?.cols ?? PRESETS.beginner.cols;
  const rawMines = safe.m ?? presetSpec?.mines ?? PRESETS.beginner.mines;
  if (rawMines < 1 || rawMines > maxMinesForBoard(rows, cols)) {
    throw new ParseError("search.m", "mine count out of range for board");
  }
  const mines = rawMines;
  const preset = detectPreset(rows, cols, mines);
  const noGuess = safe.ng !== 0;

  const base = createMineSweeperGame({
    preset,
    rows,
    cols,
    mines,
    seed: safe.s,
    noGuess,
  });

  if (safe.f !== undefined && Number.isInteger(safe.f) && safe.f >= 0 && safe.f < rows * cols) {
    return revealCell(base, safe.f);
  }
  return base;
}

export function formatMineSweeperShareMeta(
  state: MineSweeperState,
  translate: Translate = getEnglishTranslator(),
): {
  title: string;
  description: string;
} {
  const title = translate.t("game.mineSweeper.meta.title");
  const presetLabel =
    state.preset === "custom"
      ? `${state.cols}×${state.rows}`
      : translate.t(PRESETS[state.preset].labelKey);
  const mode = state.noGuess
    ? translate.t("game.mineSweeper.mode.noGuess")
    : translate.t("game.mineSweeper.mode.classic");
  const timeStr = `${(state.elapsedMs / 1000).toFixed(2)}s`;

  if (state.status === "win") {
    const bvps = state.elapsedMs > 0 ? (state.threeBv / (state.elapsedMs / 1000)).toFixed(2) : "—";
    return {
      title: translate.t("game.mineSweeper.share.meta.winTitle", {
        time: timeStr,
        title,
        preset: presetLabel,
      }),
      description: translate.t("game.mineSweeper.share.meta.winDescription", {
        title,
        preset: presetLabel,
        mode,
        seed: state.seed,
        time: timeStr,
        threeBv: state.threeBv,
        bvps,
      }),
    };
  }
  if (state.status === "lose") {
    return {
      title: translate.t("game.mineSweeper.share.meta.loseTitle", {
        time: timeStr,
        title,
        preset: presetLabel,
      }),
      description: translate.t("game.mineSweeper.share.meta.loseDescription", {
        title,
        preset: presetLabel,
        mode,
        seed: state.seed,
        time: timeStr,
      }),
    };
  }
  const isReviewing = state.cursor < state.moves.length;
  const statusLabel = isReviewing
    ? translate.t("game.mineSweeper.share.status.step", {
        cursor: state.cursor,
        total: state.moves.length,
      })
    : state.status === "ready"
      ? translate.t("game.mineSweeper.share.status.newGame")
      : translate.t("game.mineSweeper.share.status.inProgress", {
          minesLeft: state.minesCount - state.flaggedCount,
        });
  return {
    title: translate.t("game.mineSweeper.share.meta.playingTitle", {
      title,
      preset: presetLabel,
      status: statusLabel,
    }),
    description: translate.t("game.mineSweeper.share.meta.playingDescription", {
      title,
      preset: presetLabel,
      mode,
      status: statusLabel,
      seed: state.seed,
    }),
  };
}

/**
 * Lazily builds a compact shareable URL (encoding in-progress, completed, or scrubbed replays).
 */
export function buildMineSweeperShareUrl(state: MineSweeperState, currentHref: string): string {
  const search = stateToSearch(state, { includeReplay: true });
  try {
    const url = new URL(currentHref);
    for (const key of MINE_SWEEPER_SEARCH_KEYS) {
      url.searchParams.delete(key);
    }
    for (const key of MINE_SWEEPER_SEARCH_KEYS) {
      const val = search[key];
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
    return url.toString();
  } catch {
    const params = new URLSearchParams();
    for (const key of MINE_SWEEPER_SEARCH_KEYS) {
      const val = search[key];
      if (val !== undefined) {
        params.set(key, String(val));
      }
    }
    const qs = params.toString();
    return qs ? `${currentHref}?${qs}` : currentHref;
  }
}

export function buildMineSweeperSummaryText(
  state: MineSweeperState,
  translate: Translate = getEnglishTranslator(),
): string {
  const { description } = formatMineSweeperShareMeta(state, translate);
  return description;
}
