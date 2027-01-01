import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { ParseError } from "@/lib/parse";
import { buildSearchUrl, hasAnySearchParam, searchParamsEqual } from "@/lib/searchParams";
import {
  CHAT_NOIR_SEARCH_KEYS,
  difficultyToShort,
  parseChatNoirSearch,
  shortToDifficulty,
  type ChatNoirSearch,
} from "../search";
import { AI_STRATEGIES } from "./cat/strategies";
import {
  createChatNoirGame,
  createChatNoirGameFromBlocked,
  createChatNoirGameFromSnapshot,
  createForgeGame,
  DEFAULT_GRID_SIZE,
  generateStartBlocked,
  isPlayableCustomBoard,
} from "./game";
import { fromIndex } from "./hex";
import {
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
  getInitialCatIndex,
  getStateCatPath,
} from "./state";
import type { ChatNoirState } from "./types";

export {
  difficultyToShort,
  parseChatNoirSearch,
  parseChatNoirSearchParams,
  shortToDifficulty,
  type ChatNoirSearch,
  type ShortDifficulty,
} from "../search";
export {
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
} from "./state";

/** Base64url token encoding an empty wall set (sparse mode bit 0 + 5 zero padding bits). */
export const EMPTY_WALLS_TOKEN = "A";

export function stateToSearch(
  state: ChatNoirState,
  options?: { includeReplay?: boolean },
): ChatNoirSearch {
  const totalCells = state.rows * state.cols;
  const defaultCat = Math.floor(state.rows / 2) * state.cols + Math.floor(state.cols / 2);
  const initialCat = getInitialCatIndex(state);
  const search: ChatNoirSearch = {
    r: state.rows,
    d: difficultyToShort(state.difficulty),
  };
  if (state.seed > 0) {
    search.s = state.seed;
  }
  if (state.cols !== state.rows) {
    search.c = state.cols;
  }
  if (initialCat !== defaultCat) {
    search.cat = initialCat;
  }
  const walls = encodeWalls(state.initialBlocked);
  if (walls) {
    search.w = walls;
  } else if (state.seed === 0 || state.mode === "forge") {
    search.w = EMPTY_WALLS_TOKEN;
  }
  if (state.mode === "forge") {
    if (options?.includeReplay === true) {
      if (!isPlayableCustomBoard(state).playable) {
        search.f = 1;
      }
    } else {
      search.f = 1;
    }
    return search;
  }
  const shouldEncodeReplay =
    state.moves.length > 0 &&
    (options?.includeReplay === true || state.cursor < state.moves.length);
  if (shouldEncodeReplay) {
    search.m = encodeUserMoves(state.moves, totalCells);
    search.k = encodeCatMoves(state.cols, getStateCatPath(state));
    if (state.cursor < state.moves.length) {
      search.t = state.cursor;
    }
  }
  return search;
}

export function hasReplayParams(search: ChatNoirSearch): boolean {
  return search.m !== undefined || search.k !== undefined || search.t !== undefined;
}

export function gameFromSearch(search: ChatNoirSearch): ChatNoirState {
  const safe = parseChatNoirSearch(search);
  const rows = safe.r ?? DEFAULT_GRID_SIZE;
  const cols = safe.c ?? rows;
  const totalCells = rows * cols;
  const difficulty = safe.d ? shortToDifficulty(safe.d) : "normal";
  const seed = safe.s ?? 0;
  const defaultCat = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  const startCat = safe.cat ?? defaultCat;
  const moves = safe.m ? decodeUserMoves(safe.m, totalCells) : [];

  // Bare route (no snapshot, seed, or forge flag): generate a fresh random board.
  if (safe.w === undefined && safe.s === undefined && safe.f === undefined) {
    return createChatNoirGame({ rows, cols, difficulty, moves, cursor: safe.t });
  }

  let initialBlocked: Uint8Array;
  if (safe.w !== undefined) {
    initialBlocked = decodeWalls(safe.w, totalCells);
  } else if (safe.s !== undefined) {
    initialBlocked = generateStartBlocked(rows, cols, difficulty, seed);
  } else {
    initialBlocked = new Uint8Array(totalCells);
  }

  if (safe.f === 1) {
    return createForgeGame({
      rows,
      cols,
      difficulty,
      blocked: initialBlocked,
      cat: fromIndex(startCat, cols),
    });
  }

  if (safe.k !== undefined) {
    const fullPath = decodeCatMoves(safe.k, rows, cols, startCat);
    if (fullPath.length - 1 !== moves.length) {
      throw new ParseError("search.k", "Cat trajectory length does not match move count");
    }
    return createChatNoirGameFromSnapshot({
      rows,
      cols,
      difficulty,
      seed,
      catStart: startCat,
      initialBlocked,
      moves,
      catPath: fullPath.slice(1),
      cursor: safe.t,
    });
  }

  if (moves.length === 0) {
    return createChatNoirGameFromSnapshot({
      rows,
      cols,
      difficulty,
      seed,
      catStart: startCat,
      initialBlocked,
      moves,
      catPath: [],
      cursor: safe.t,
    });
  }

  // Challenge link without cat directions: replay moves using the current Cat AI.
  return createChatNoirGameFromBlocked(
    rows,
    cols,
    difficulty,
    seed,
    initialBlocked,
    moves,
    safe.t ?? moves.length,
  );
}

export function searchEquals(a: ChatNoirSearch, b: ChatNoirSearch): boolean {
  return searchParamsEqual(a, b, CHAT_NOIR_SEARCH_KEYS);
}

export function hasSearchParams(search: ChatNoirSearch): boolean {
  return hasAnySearchParam(search, CHAT_NOIR_SEARCH_KEYS);
}

function formatOutcome(state: ChatNoirState, translate: Translate): string {
  if (state.status === "win") {
    return translate.t("game.chatNoir.share.outcome.win", { moves: state.cursor });
  }
  if (state.status === "lose") {
    return translate.t("game.chatNoir.share.outcome.lose", { moves: state.cursor });
  }
  if (state.cursor === 0) {
    return translate.t("game.chatNoir.share.outcome.newGame");
  }
  return translate.t("game.chatNoir.share.outcome.inProgress", { move: state.cursor });
}

function formatSeedLabel(seed: number, translate: Translate): string {
  return seed > 0 ? `#${seed}` : translate.t("game.chatNoir.share.customSeed");
}

export function formatChatNoirShareMeta(
  state: ChatNoirState,
  translate: Translate = getEnglishTranslator(),
): {
  title: string;
  description: string;
} {
  const title = translate.t("game.chatNoir.meta.title");
  const difficulty = translate.t(AI_STRATEGIES[state.difficulty].labelKey);
  const grid = `${state.rows}×${state.cols}`;
  const outcome = formatOutcome(state, translate);
  const seed = formatSeedLabel(state.seed, translate);

  if (state.status === "win" || state.status === "lose") {
    return {
      title: translate.t("game.chatNoir.share.meta.finishedTitle", {
        outcome,
        title,
        difficulty,
      }),
      description: translate.t("game.chatNoir.share.meta.finishedDescription", {
        title,
        difficulty,
        grid,
        seed,
        outcome,
      }),
    };
  }
  return {
    title: translate.t("game.chatNoir.share.meta.playingTitle", { title, difficulty, outcome }),
    description: translate.t("game.chatNoir.share.meta.playingDescription", {
      title,
      difficulty,
      grid,
      outcome,
      seed,
    }),
  };
}

export function buildChatNoirShareUrl(state: ChatNoirState, currentHref: string): string {
  return buildSearchUrl(
    currentHref,
    stateToSearch(state, { includeReplay: true }),
    CHAT_NOIR_SEARCH_KEYS,
  );
}

export function formatShareSummary(
  state: ChatNoirState,
  shareUrl: string,
  translate: Translate = getEnglishTranslator(),
): string {
  const title = translate.t("game.chatNoir.meta.title");
  const difficulty = translate.t(AI_STRATEGIES[state.difficulty].labelKey);
  const grid = `${state.rows}x${state.cols}`;
  const seed = formatSeedLabel(state.seed, translate);
  return translate.t("game.chatNoir.share.summary", {
    title,
    difficulty,
    grid,
    seed,
    outcome: formatOutcome(state, translate),
    url: shareUrl,
  });
}
