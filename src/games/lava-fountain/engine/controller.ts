import type { Message, Translate } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { formatMessage, getEnglishTranslator } from "@/i18n/translate";
import { findCampaignLevel } from "./campaign";
import {
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createGameFromBoardSnapshot,
  createRandomGame,
} from "./board";
import { applyMoveIndices } from "./game";
import { decodeBoardBits, decodeMoveIndices } from "./state";
import type { LavaFountainHistoryRecord } from "./storage";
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
  let base: LavaFountainState;

  if (rec.mode === "forge") {
    base = createForgeGame(config, board ?? undefined);
  } else if (board && board.some((cell) => cell === 1)) {
    base = createGameFromBoardSnapshot(config, board, {
      mode: rec.mode,
      preset: rec.preset,
      seed: rec.seed,
      dailyDate: rec.dailyDate,
      campaignId: rec.campaignId,
    });
  } else if (rec.mode === "daily") {
    base = createDailyGame(rec.dailyDate ?? undefined);
  } else if (rec.mode === "campaign" && rec.campaignId) {
    base = createCampaignGame(rec.campaignId);
  } else {
    base = createRandomGame({
      preset: rec.preset,
      customRows: rec.rows,
      customCols: rec.cols,
      topology: rec.topology,
      wrap: rec.wrap,
      seed: rec.seed > 0 ? rec.seed : undefined,
    });
  }

  const moveIndices = rec.mv ? decodeMoveIndices(rec.mv, totalCells) : [];
  if (moveIndices === null) throw new Error("Invalid lava history move encoding");
  if (moveIndices.length > 0) {
    return applyMoveIndices(base, moveIndices, { cursor: 0, elapsedMs: rec.elapsedMs });
  }
  return base;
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
