import { findCampaignLevel } from "./campaign";
import { createCampaignGame, createDailyGame, createRandomGame } from "./game";
import type { LavaFountainHistoryRecord } from "./storage";
import type { LavaFountainState } from "./types";

/**
 * Pure game-rule helpers for Lava Fountain. The session hook stays an adapter over these; the
 * rules live here so they can be tested without React.
 */

/** Recreates the board a history record refers to, preserving seed/mode identity. */
export function replayFromHistory(rec: LavaFountainHistoryRecord): LavaFountainState {
  if (rec.mode === "daily") {
    return createDailyGame(rec.dailyDate ?? undefined);
  }
  if (rec.mode === "campaign" && rec.campaignId) {
    return createCampaignGame(rec.campaignId);
  }
  // seed === 0 means a forged board played as "random" — the board itself isn't stored in the
  // history payload, so fall back to a fresh random board with the recorded dimensions.
  return createRandomGame({
    preset: rec.preset,
    customRows: rec.rows,
    customCols: rec.cols,
    topology: rec.topology,
    wrap: rec.wrap,
    seed: rec.seed > 0 ? rec.seed : undefined,
  });
}

/** Suggests a default save name for the current board, mirroring the in-app naming rules. */
export function suggestSaveName(
  state: LavaFountainState,
  forgeBaseName: string | null,
  savedCount: number,
): string {
  if (forgeBaseName) return forgeBaseName;
  if (state.mode === "campaign" && state.campaignId) {
    return findCampaignLevel(state.campaignId)?.name ?? "Shaman Trial";
  }
  if (state.mode === "daily" && state.dailyDate) {
    return `Daily ${state.dailyDate}`;
  }
  if (state.mode === "random" && state.seed > 0) {
    return `${state.config.rows}×${state.config.cols} #${state.seed}`;
  }
  return `Forged ${state.config.rows}×${state.config.cols} #${savedCount + 1}`;
}
