import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { buildSearchUrl } from "@/lib/searchParams";
import {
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
  DEFAULT_GRID_SIZE,
  generateStartBlocked,
} from "./game";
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
import type { ChatNoirState, HexCoord } from "./types";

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
    s: state.seed,
  };
  if (state.cols !== state.rows) {
    search.c = state.cols;
  }
  if (initialCat !== defaultCat) {
    search.cat = initialCat;
  }
  const walls = encodeWalls(state.initialBlocked);
  if (walls) {
    search.w = walls;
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

  // Bare route (no snapshot or seed): generate a fresh random board.
  if (safe.w === undefined && safe.s === undefined) {
    return createChatNoirGame({ rows, cols, difficulty, moves, cursor: safe.t });
  }

  let initialBlocked: Uint8Array;
  if (safe.w !== undefined) {
    initialBlocked = decodeWalls(safe.w, totalCells);
  } else {
    const center: HexCoord = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };
    initialBlocked = generateStartBlocked(rows, cols, center, difficulty, seed);
  }

  if (safe.k !== undefined) {
    const fullPath = decodeCatMoves(safe.k, rows, cols, startCat);
    if (fullPath.length - 1 !== moves.length) {
      throw new Error("Cat trajectory length does not match move count");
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
  return (
    a.r === b.r &&
    a.c === b.c &&
    a.d === b.d &&
    a.w === b.w &&
    a.m === b.m &&
    a.k === b.k &&
    a.s === b.s &&
    a.cat === b.cat &&
    a.t === b.t
  );
}

export function hasSearchParams(search: ChatNoirSearch): boolean {
  return (
    search.s !== undefined ||
    search.d !== undefined ||
    search.r !== undefined ||
    search.c !== undefined ||
    search.w !== undefined ||
    search.m !== undefined ||
    search.k !== undefined ||
    search.cat !== undefined ||
    search.t !== undefined
  );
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
        seed: state.seed,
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
      seed: state.seed,
    }),
  };
}

const SEARCH_PARAM_KEYS = ["r", "c", "d", "w", "m", "k", "s", "cat", "t"] as const;

export function buildChatNoirShareUrl(state: ChatNoirState, currentHref: string): string {
  return buildSearchUrl(
    currentHref,
    stateToSearch(state, { includeReplay: true }),
    SEARCH_PARAM_KEYS,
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
  return translate.t("game.chatNoir.share.summary", {
    title,
    difficulty,
    grid,
    seed: state.seed,
    outcome: formatOutcome(state, translate),
    url: shareUrl,
  });
}
