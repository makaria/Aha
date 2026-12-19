import { getDailyDateString } from "@/lib/prng";
import { buildSearchUrl } from "@/lib/searchParams";
import { CAMPAIGN_LEVELS } from "./campaign";
import {
  configFromPreset,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createRandomGame,
} from "./board";
import { applyMoveIndices, playFromForge } from "./game";
import { parseLavaFountainSearch } from "../search";
import { DEFAULT_LAVA_FOUNTAIN_PREFS, parseLavaFountainPreferences } from "./storage";
import type {
  LavaFountainMove,
  LavaFountainPreferences,
  LavaFountainSearchParams,
  LavaFountainState,
} from "./types";

const MAX_URL_MOVES = 256;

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

export function encodeMoves(moves: readonly LavaFountainMove[]): string {
  if (moves.length === 0) return "";
  const bytes = new Uint8Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    bytes[i] = moves[i].index & 0xff;
  }
  return bytesToBase64Url(bytes);
}

export function decodeMoves(encoded: string, totalCells: number): number[] {
  if (!encoded) return [];
  try {
    const bytes = base64UrlToBytes(encoded);
    const moves: number[] = [];
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] < totalCells) {
        moves.push(bytes[i]);
      }
    }
    return moves;
  } catch {
    return [];
  }
}

export function encodeBoardHex(board: readonly number[]): string {
  let hex = "";
  for (let i = 0; i < board.length; i += 4) {
    let nibble = 0;
    for (let b = 0; b < 4 && i + b < board.length; b++) {
      if (board[i + b] === 1) {
        nibble |= 1 << b;
      }
    }
    hex += nibble.toString(16);
  }
  return hex;
}

export function decodeBoardHex(hex: string, length: number): number[] | null {
  const expectedChars = Math.ceil(length / 4);
  if (!hex || hex.length !== expectedChars || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const board = Array.from<number>({ length }).fill(0);
  for (let i = 0; i < expectedChars; i++) {
    const nibble = Number.parseInt(hex[i], 16);
    for (let b = 0; b < 4 && i * 4 + b < length; b++) {
      board[i * 4 + b] = (nibble >> b) & 1;
    }
  }
  return board;
}

/**
 * Pure URL↔state codec for Lava Fountain. Moves the mapping out of the session hook so it can be
 * tested without React and so the hook can build on the shared `useGameSession` seam.
 */
export function hasSearchParams(search: LavaFountainSearchParams): boolean {
  return (
    search.m !== undefined ||
    search.p !== undefined ||
    search.r !== undefined ||
    search.c !== undefined ||
    search.t !== undefined ||
    search.w !== undefined ||
    search.s !== undefined ||
    search.d !== undefined ||
    search.lvl !== undefined ||
    search.b !== undefined ||
    search.mv !== undefined ||
    search.step !== undefined
  );
}

export function hasReplayParams(search: LavaFountainSearchParams): boolean {
  return search.mv !== undefined || search.step !== undefined;
}

export function searchEquals(a: LavaFountainSearchParams, b: LavaFountainSearchParams): boolean {
  return (
    a.m === b.m &&
    a.p === b.p &&
    a.r === b.r &&
    a.c === b.c &&
    a.t === b.t &&
    a.w === b.w &&
    a.s === b.s &&
    a.d === b.d &&
    a.lvl === b.lvl &&
    a.b === b.b &&
    a.mv === b.mv &&
    a.step === b.step
  );
}

export function stateToSearch(
  state: LavaFountainState,
  options?: { includeReplay?: boolean },
): LavaFountainSearchParams {
  const search: LavaFountainSearchParams = {
    m: state.mode,
    p: state.preset,
    t: state.config.topology,
    w: state.config.wrap ? 1 : 0,
  };
  if (state.preset === "custom") {
    search.r = state.config.rows;
    search.c = state.config.cols;
  }
  if (state.mode === "random") {
    if (state.seed > 0) {
      search.s = state.seed;
    } else {
      search.b = encodeBoardHex(state.initialBoard);
    }
  } else if (state.mode === "daily" && state.dailyDate) {
    search.d = state.dailyDate;
  } else if (state.mode === "campaign" && state.campaignId) {
    search.lvl = state.campaignId;
  } else if (state.mode === "forge") {
    search.b = encodeBoardHex(state.board);
  }
  const shouldEncodeReplay =
    state.mode !== "forge" &&
    state.moves.length > 0 &&
    state.moves.length <= MAX_URL_MOVES &&
    (options?.includeReplay === true || state.cursor < state.moves.length);
  if (shouldEncodeReplay) {
    search.mv = encodeMoves(state.moves);
    if (state.cursor < state.moves.length) {
      search.step = state.cursor;
    }
  }
  return search;
}

const SEARCH_PARAM_KEYS = [
  "m",
  "p",
  "r",
  "c",
  "t",
  "w",
  "s",
  "d",
  "lvl",
  "b",
  "mv",
  "step",
] as const;

export function buildLavaFountainShareUrl(state: LavaFountainState, currentHref: string): string {
  return buildSearchUrl(
    currentHref,
    stateToSearch(state, { includeReplay: true }),
    SEARCH_PARAM_KEYS,
  );
}

function buildBaseStateFromSearch(
  search: LavaFountainSearchParams,
  prefs: LavaFountainPreferences,
): LavaFountainState {
  const topology = search.t ?? prefs.topology;
  const wrap = search.w !== undefined ? search.w === 1 : prefs.wrap;
  const preset = search.p ?? prefs.preset;
  const rows = search.r ?? prefs.customRows;
  const cols = search.c ?? prefs.customCols;

  if (search.m === "daily") {
    return createDailyGame(search.d ?? getDailyDateString());
  }
  if (search.m === "campaign") {
    return createCampaignGame(search.lvl ?? CAMPAIGN_LEVELS[0].id);
  }
  if (search.m === "forge") {
    const config = configFromPreset(preset, rows, cols, topology, wrap);
    const decoded = search.b ? decodeBoardHex(search.b, config.rows * config.cols) : null;
    return createForgeGame(config, decoded ?? undefined);
  }
  if (search.b) {
    const config = configFromPreset(preset, rows, cols, topology, wrap);
    const decoded = decodeBoardHex(search.b, config.rows * config.cols);
    if (decoded && decoded.some((cell) => cell === 1)) {
      const forge = createForgeGame(config, decoded);
      return playFromForge(forge);
    }
  }
  return createRandomGame({
    preset,
    customRows: rows,
    customCols: cols,
    topology,
    wrap,
    seed: search.s,
  });
}

function buildStateFromSearch(
  search: LavaFountainSearchParams,
  prefs: LavaFountainPreferences,
): LavaFountainState {
  const baseState = buildBaseStateFromSearch(search, prefs);
  if (search.m !== "forge" && search.mv) {
    const decoded = decodeMoves(search.mv, baseState.config.rows * baseState.config.cols);
    if (decoded.length > 0) {
      return applyMoveIndices(baseState, decoded, { cursor: search.step });
    }
  }
  return baseState;
}

/** Builds state from raw/restored search params, validating every field first. */
export function gameFromSearch(search: LavaFountainSearchParams): LavaFountainState {
  const safe = parseLavaFountainSearch(search);
  return buildStateFromSearch(safe, DEFAULT_LAVA_FOUNTAIN_PREFS);
}

/** Builds a fresh game from persisted preferences (parsed before use). */
export function gameFromConfig(prefs: LavaFountainPreferences): LavaFountainState {
  return buildStateFromSearch({}, parseLavaFountainPreferences(prefs));
}
