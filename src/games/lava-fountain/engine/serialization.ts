import { getDailyDateString } from "@/lib/prng";
import { buildSearchUrl } from "@/lib/searchParams";
import { CAMPAIGN_LEVELS } from "./campaign";
import {
  configFromPreset,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createGameFromBoardSnapshot,
  createRandomGame,
} from "./board";
import { applyMoveIndices } from "./game";
import { decodeBoardBits, decodeMoveIndices, encodeBoardBits, encodeMoveIndices } from "./state";
import { parseLavaFountainSearch } from "../search";
import { DEFAULT_LAVA_FOUNTAIN_PREFS, parseLavaFountainPreferences } from "./storage";
import type { LavaFountainPreferences, LavaFountainSearchParams, LavaFountainState } from "./types";

const MAX_URL_MOVES = 256;

export { decodeBoardBits, decodeMoveIndices, encodeBoardBits, encodeMoveIndices } from "./state";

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
    if (state.seed > 0) search.s = state.seed;
  } else if (state.mode === "daily" && state.dailyDate) {
    search.d = state.dailyDate;
  } else if (state.mode === "campaign" && state.campaignId) {
    search.lvl = state.campaignId;
  }
  // Always snapshot the board itself so history/share restore never depends on the generator.
  const snapshotBoard = state.mode === "forge" ? state.board : state.initialBoard;
  search.b = encodeBoardBits(snapshotBoard);
  const totalCells = state.config.rows * state.config.cols;
  const shouldEncodeReplay =
    state.mode !== "forge" &&
    state.moves.length > 0 &&
    state.moves.length <= MAX_URL_MOVES &&
    (options?.includeReplay === true || state.cursor < state.moves.length);
  if (shouldEncodeReplay) {
    search.mv = encodeMoveIndices(
      state.moves.map((m) => m.index),
      totalCells,
    );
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
  const config = configFromPreset(preset, rows, cols, topology, wrap);
  const totalCells = config.rows * config.cols;
  const decodedBoard = search.b ? decodeBoardBits(search.b, totalCells) : null;
  const mode = search.m ?? "random";

  if (mode === "forge") {
    return createForgeGame(config, decodedBoard ?? undefined);
  }

  if (decodedBoard && decodedBoard.some((cell) => cell === 1)) {
    return createGameFromBoardSnapshot(config, decodedBoard, {
      mode,
      preset,
      seed: mode === "random" ? (search.s ?? 0) : 0,
      dailyDate: mode === "daily" ? (search.d ?? getDailyDateString()) : null,
      campaignId: mode === "campaign" ? (search.lvl ?? CAMPAIGN_LEVELS[0].id) : null,
    });
  }

  // Fallback for seed-only/mode-only links without a wall snapshot.
  if (mode === "daily") {
    return createDailyGame(search.d ?? getDailyDateString());
  }
  if (mode === "campaign") {
    return createCampaignGame(search.lvl ?? CAMPAIGN_LEVELS[0].id);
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
    const totalCells = baseState.config.rows * baseState.config.cols;
    const decoded = decodeMoveIndices(search.mv, totalCells);
    if (decoded === null) throw new Error("Invalid move encoding");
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
