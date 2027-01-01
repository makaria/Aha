import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { ParseError } from "@/lib/parse";
import { buildSearchUrl, hasAnySearchParam, searchParamsEqual } from "@/lib/searchParams";
import { configFromPreset, createCampaignGame, rehydrateLavaFountainBoard } from "./board";
import { applyMoveIndices } from "./game";
import { decodeBoardBits, decodeMoveIndices, encodeBoardBits, encodeMoveIndices } from "./state";
import { LAVA_FOUNTAIN_SEARCH_KEYS, parseLavaFountainSearch } from "../search";
import { DEFAULT_LAVA_FOUNTAIN_PREFS, parseLavaFountainPreferences } from "./storage";
import type { LavaFountainPreferences, LavaFountainSearchParams, LavaFountainState } from "./types";

const MAX_URL_MOVES = 256;

export { decodeBoardBits, decodeMoveIndices, encodeBoardBits, encodeMoveIndices } from "./state";

/**
 * Pure URL↔state codec for Lava Fountain. Moves the mapping out of the session hook so it can be
 * tested without React and so the hook can build on the shared `useGameSession` seam.
 */
export function hasSearchParams(search: LavaFountainSearchParams): boolean {
  return hasAnySearchParam(search, LAVA_FOUNTAIN_SEARCH_KEYS);
}

export function hasReplayParams(search: LavaFountainSearchParams): boolean {
  return search.mv !== undefined || search.step !== undefined;
}

export function searchEquals(a: LavaFountainSearchParams, b: LavaFountainSearchParams): boolean {
  return searchParamsEqual(a, b, LAVA_FOUNTAIN_SEARCH_KEYS);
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

export function buildLavaFountainShareUrl(state: LavaFountainState, currentHref: string): string {
  return buildSearchUrl(
    currentHref,
    stateToSearch(state, { includeReplay: true }),
    LAVA_FOUNTAIN_SEARCH_KEYS,
  );
}

export function formatLavaFountainShareSummary(
  state: LavaFountainState,
  currentHref: string,
  translate: Translate = getEnglishTranslator(),
): string {
  const shareUrl = buildLavaFountainShareUrl(state, currentHref);
  const parPart =
    state.parMoves !== null
      ? translate.t("game.lavaFountain.share.parPart", { par: state.parMoves })
      : "";
  return translate
    .t("game.lavaFountain.share.summary", {
      title: translate.t("game.lavaFountain.meta.title"),
      rows: state.config.rows,
      cols: state.config.cols,
      moves: state.cursor,
      parPart,
      url: shareUrl,
    })
    .trim();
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

  return rehydrateLavaFountainBoard({
    mode,
    preset,
    config,
    board: decodedBoard,
    seed: search.s,
    dailyDate: search.d,
    campaignId: search.lvl,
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
    if (decoded === null) throw new ParseError("search.mv", "Invalid move encoding");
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

const DEFAULT_CAMPAIGN_LEVEL_ID = "spark-3x3";

/** Builds the default initial game (Shaman Trial `I. Ember Spark`) after validating saved prefs. */
export function gameFromConfig(prefs: LavaFountainPreferences): LavaFountainState {
  parseLavaFountainPreferences(prefs);
  return createCampaignGame(DEFAULT_CAMPAIGN_LEVEL_ID);
}
