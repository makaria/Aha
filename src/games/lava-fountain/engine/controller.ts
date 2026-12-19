import type { Message, Translate } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { formatMessage, getEnglishTranslator } from "@/i18n/translate";
import { findCampaignLevel } from "./campaign";
import {
  configFromPreset,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createRandomGame,
} from "./board";
import { applyMoveIndices, playFromForge } from "./game";
import { decodeBoardHex } from "./serialization";
import type { LavaFountainHistoryRecord } from "./storage";
import type { LavaFountainState, SavedForgedBoard } from "./types";

/**
 * Pure game-rule helpers for Lava Fountain. The session hook stays an adapter over these; the
 * rules live here so they can be tested without React.
 */

/** Recreates the board a history record refers to, preserving seed/mode identity and move timeline. */
export function replayFromHistory(rec: LavaFountainHistoryRecord): LavaFountainState {
  let base: LavaFountainState;
  if (rec.mode === "daily") {
    base = createDailyGame(rec.dailyDate ?? undefined);
  } else if (rec.mode === "campaign" && rec.campaignId) {
    base = createCampaignGame(rec.campaignId);
  } else if (rec.mode === "random" && rec.seed === 0 && rec.boardHex) {
    const config = configFromPreset(rec.preset, rec.rows, rec.cols, rec.topology, rec.wrap);
    const decoded = decodeBoardHex(rec.boardHex, config.rows * config.cols);
    base =
      decoded && decoded.some((cell) => cell === 1)
        ? playFromForge(createForgeGame(config, decoded))
        : createRandomGame({
            preset: rec.preset,
            customRows: rec.rows,
            customCols: rec.cols,
            topology: rec.topology,
            wrap: rec.wrap,
          });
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

  if (rec.moveIndices && rec.moveIndices.length > 0) {
    return applyMoveIndices(base, rec.moveIndices, { cursor: 0, elapsedMs: rec.elapsedMs });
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
