import type { Message, Translate } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { formatMessage, getEnglishTranslator } from "@/i18n/translate";
import { findCampaignLevel } from "./campaign";
import { rehydrateLavaFountainBoard } from "./board";
import { applyMoveIndices } from "./game";
import { solveLightsOutGF2 } from "./solver";
import { decodeBoardBits, decodeMoveIndices } from "./state";
import { MAX_SAVED_FORGED_BOARDS, type LavaFountainHistoryRecord } from "./storage";
import type { LavaFountainState, SavedForgedBoard } from "./types";

/**
 * Pure game-rule helpers for Lava Fountain. The session hook stays an adapter over these; the
 * rules live here so they can be tested without React.
 */

/** Recreates the board a history record refers to from its stored board snapshot + timeline. */
export function replayFromHistory(rec: LavaFountainHistoryRecord): LavaFountainState {
  const config = {
    rows: rec.rows,
    cols: rec.cols,
    topology: rec.topology,
    wrap: rec.wrap,
  };
  const totalCells = rec.rows * rec.cols;
  const board = rec.board ? decodeBoardBits(rec.board, totalCells) : null;
  const base = rehydrateLavaFountainBoard({
    mode: rec.mode,
    preset: rec.preset,
    config,
    board,
    seed: rec.seed,
    dailyDate: rec.dailyDate,
    campaignId: rec.campaignId,
  });

  const moveIndices = rec.mv ? decodeMoveIndices(rec.mv, totalCells) : [];
  if (moveIndices === null) throw new Error("Invalid lava history move encoding");
  if (moveIndices.length > 0) {
    return applyMoveIndices(base, moveIndices, { cursor: 0, elapsedMs: rec.elapsedMs });
  }
  return base;
}

/**
 * Validates and prepends the current board as a `SavedForgedBoard` entry, returning `null` if
 * the board is empty or unsolvable.
 */
export function buildSavedForgedBoardList(
  state: LavaFountainState,
  rawName: string,
  existing: readonly SavedForgedBoard[],
  options?: {
    maxBoards?: number;
    forgeSolverPar?: number | null;
    now?: number;
    id?: string;
  },
): { nextBoards: SavedForgedBoard[]; forgeBaseName: string | null } | null {
  const targetBoard =
    state.mode === "forge"
      ? state.board
      : state.status === "won"
        ? state.initialBoard
        : state.board;
  if (!targetBoard.some((cell) => cell === 1)) return null;

  let parMoves: number | null = null;
  if (state.mode === "forge") {
    if (options?.forgeSolverPar === undefined || options.forgeSolverPar === null) {
      const res = solveLightsOutGF2(targetBoard, state.config, { includeNullspaceBasis: false });
      if (!res.solvable) return null;
      parMoves = res.optimalMoves;
    } else {
      parMoves = options.forgeSolverPar;
    }
  } else if (targetBoard === state.initialBoard && state.parMoves !== null) {
    parMoves = state.parMoves;
  } else {
    const res = solveLightsOutGF2(targetBoard, state.config, { includeNullspaceBasis: false });
    if (!res.solvable) return null;
    parMoves = res.optimalMoves;
  }

  const name = rawName.trim();
  const timestamp = options?.now ?? Date.now();
  const entry: SavedForgedBoard = {
    id: options?.id ?? `forge-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    config: { ...state.config },
    board: targetBoard.slice(),
    parMoves,
    createdAt: timestamp,
  };
  const maxBoards = options?.maxBoards ?? MAX_SAVED_FORGED_BOARDS;
  return {
    nextBoards: [entry, ...existing].slice(0, maxBoards),
    forgeBaseName: name || null,
  };
}

/**
 * Derives the target board and localized forge-mode base name when opening the current board
 * in Forge mode (avoiding hardcoded English suffix checks).
 */
export function prepareEditInForge(
  state: LavaFountainState,
  currentForgeBaseName: string | null,
  translate: Translate = getEnglishTranslator(),
): { sourceBoard: number[]; forgeBaseName: string | undefined } {
  const sourceBoard = (state.status === "won" ? state.initialBoard : state.board).slice();
  if (currentForgeBaseName) {
    return { sourceBoard, forgeBaseName: currentForgeBaseName };
  }
  const campaignLevel =
    state.mode === "campaign" && state.campaignId ? findCampaignLevel(state.campaignId) : undefined;
  const baseName = campaignLevel
    ? translate.t(campaignLevel.nameKey)
    : state.mode === "daily" && state.dailyDate
      ? translate.t("game.lavaFountain.saveName.daily", { date: state.dailyDate })
      : null;
  const forgeBaseName = baseName
    ? translate.t("game.lavaFountain.saveName.forgedNamed", { name: baseName })
    : undefined;
  return { sourceBoard, forgeBaseName };
}

/** Descriptor for the default save name of the current board. */
export function suggestSaveNameMessage(
  state: LavaFountainState,
  forgeBaseName: string | null,
  savedCount: number,
): Message {
  if (forgeBaseName) {
    return msg("game.lavaFountain.saveName.custom", { name: forgeBaseName });
  }
  if (state.mode === "campaign" && state.campaignId) {
    const level = findCampaignLevel(state.campaignId);
    return level ? msg(level.nameKey) : msg("game.lavaFountain.saveName.fallback");
  }
  if (state.mode === "daily" && state.dailyDate) {
    return msg("game.lavaFountain.saveName.daily", { date: state.dailyDate });
  }
  if (state.mode === "random" && state.seed > 0) {
    return msg("game.lavaFountain.saveName.seeded", {
      r: state.config.rows,
      c: state.config.cols,
      n: state.seed,
    });
  }
  return msg("game.lavaFountain.saveName.forged", {
    r: state.config.rows,
    c: state.config.cols,
    n: savedCount + 1,
  });
}

/** Suggests a default save name for the current board (English by default). */
export function suggestSaveName(
  state: LavaFountainState,
  forgeBaseName: string | null,
  savedCount: number,
  translate: Translate = getEnglishTranslator(),
): string {
  return formatMessage(suggestSaveNameMessage(state, forgeBaseName, savedCount), translate);
}

/**
 * Display name for a saved forged board: the user-entered name when present, otherwise a
 * localized default derived from the board's dimensions and position. Stored records keep only
 * the raw user input so switching locales never leaves translated prose behind.
 */
export function savedForgedBoardDisplayName(
  saved: SavedForgedBoard,
  index: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const userGiven = saved.name.trim();
  if (userGiven) return userGiven;
  return translate.t("game.lavaFountain.saveName.forged", {
    r: saved.config.rows,
    c: saved.config.cols,
    n: index + 1,
  });
}
