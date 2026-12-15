import { findCampaignLevel } from "./campaign";
import {
  applyMoveIndices,
  configFromPreset,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createRandomGame,
  playFromForge,
} from "./game";
import { decodeBoardHex } from "./serialization";
import type { LavaFountainHistoryRecord } from "./storage";
import type { LavaFountainState } from "./types";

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
