import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { buildSearchUrl } from "@/lib/searchParams";
import { parseChatNoirSearch, type ChatNoirSearch } from "../search";
import { AI_STRATEGIES } from "./ai/strategies";
import { createChatNoirGame, DEFAULT_GRID_SIZE } from "./game";
import { toIndex } from "./hex";
import type { ChatNoirState } from "./types";

export { parseChatNoirSearch, parseChatNoirSearchParams, type ChatNoirSearch } from "../search";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(str.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeMoves(moves: readonly number[], totalCells: number): string {
  if (moves.length === 0) return "";
  if (totalCells <= 255) {
    const bytes = new Uint8Array(moves.length);
    for (let i = 0; i < moves.length; i++) bytes[i] = moves[i] & 0xff;
    return bytesToBase64Url(bytes);
  }
  const bytes = new Uint8Array(moves.length * 2);
  for (let i = 0; i < moves.length; i++) {
    bytes[i * 2] = moves[i] & 0xff;
    bytes[i * 2 + 1] = (moves[i] >> 8) & 0xff;
  }
  return bytesToBase64Url(bytes);
}

export function decodeMoves(encoded: string, totalCells: number): number[] {
  if (!encoded) return [];
  try {
    const bytes = base64UrlToBytes(encoded);
    const moves: number[] = [];
    if (totalCells <= 255) {
      for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] < totalCells) moves.push(bytes[i]);
      }
      return moves;
    }
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const idx = bytes[i] | (bytes[i + 1] << 8);
      if (idx < totalCells) moves.push(idx);
    }
    return moves;
  } catch {
    return [];
  }
}

export function stateToSearch(
  state: ChatNoirState,
  options?: { includeReplay?: boolean },
): ChatNoirSearch {
  const search: ChatNoirSearch = {
    d: state.difficulty,
    s: state.seed,
  };
  if (state.rows !== DEFAULT_GRID_SIZE || state.cols !== DEFAULT_GRID_SIZE) {
    search.r = state.rows;
    search.c = state.cols;
  }
  const shouldEncodeReplay =
    state.moves.length > 0 &&
    (options?.includeReplay === true || state.cursor < state.moves.length);
  if (shouldEncodeReplay) {
    search.m = encodeMoves(state.moves, state.rows * state.cols);
    if (state.cursor < state.moves.length) {
      search.t = state.cursor;
    }
  }
  return search;
}

export function hasReplayParams(search: ChatNoirSearch): boolean {
  return search.m !== undefined || search.t !== undefined;
}

export function gameFromSearch(search: ChatNoirSearch): ChatNoirState {
  const safe = parseChatNoirSearch(search);
  const rows = safe.r ?? DEFAULT_GRID_SIZE;
  const cols = safe.c ?? DEFAULT_GRID_SIZE;
  const moves = safe.m ? decodeMoves(safe.m, rows * cols) : [];
  return createChatNoirGame({
    rows,
    cols,
    difficulty: safe.d ?? "normal",
    seed: safe.s,
    moves,
    cursor: safe.t,
  });
}

export function searchEquals(a: ChatNoirSearch, b: ChatNoirSearch): boolean {
  return a.d === b.d && a.s === b.s && a.r === b.r && a.c === b.c && a.m === b.m && a.t === b.t;
}

export function hasSearchParams(search: ChatNoirSearch): boolean {
  return (
    search.s !== undefined ||
    search.d !== undefined ||
    search.r !== undefined ||
    search.c !== undefined ||
    search.m !== undefined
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

function buildMiniEmojiGrid(state: ChatNoirState): string {
  const { rows, cols, cat, blocked, status } = state;
  const radius = 2;
  const minY = Math.max(0, Math.min(rows - 5, cat.y - radius));
  const minX = Math.max(0, Math.min(cols - 5, cat.x - radius));
  const maxY = Math.min(rows - 1, minY + 4);
  const maxX = Math.min(cols - 1, minX + 4);

  const lines: string[] = [];
  for (let y = minY; y <= maxY; y++) {
    let rowStr = (y & 1) === 1 ? " " : "";
    for (let x = minX; x <= maxX; x++) {
      if (x === cat.x && y === cat.y) {
        rowStr += status === "lose" ? "🐾" : "🐱";
      } else if (blocked[toIndex(x, y, cols)] === 1) {
        rowStr += "⬛";
      } else {
        rowStr += "🟩";
      }
    }
    lines.push(rowStr);
  }
  return lines.join("\n");
}

const SEARCH_PARAM_KEYS = ["d", "s", "r", "c", "m", "t"] as const;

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
  const miniGrid = buildMiniEmojiGrid(state);
  return translate.t("game.chatNoir.share.summary", {
    title,
    difficulty,
    grid,
    seed: state.seed,
    outcome: formatOutcome(state, translate),
    miniGrid,
    url: shareUrl,
  });
}
