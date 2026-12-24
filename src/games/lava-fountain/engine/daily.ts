import {
  computeDailyStreakFromHistory,
  getDailyDateString,
  getDailySeed as dailySeedFromDate,
} from "@/lib/prng";
import type { LavaFountainHistoryRecord } from "./storage";
import type { LavaFountainState } from "./types";

/** Lava Fountain daily challenge: seed derived from the calendar date plus a private salt. */
const SALT = "lava-fountain-daily";

export function isDailyLavaFountainState(state: Pick<LavaFountainState, "mode">): boolean {
  return state.mode === "daily";
}

export function getDailySeed(dateStr: string = getDailyDateString()): number {
  return dailySeedFromDate(dateStr, SALT);
}

export function computeDailyStreak(
  history: readonly LavaFountainHistoryRecord[],
  now: Date = new Date(),
): number {
  const dailyWins = history
    .filter((h) => h.mode === "daily" && h.won)
    .map((h) => ({ outcome: "win" as const, seed: h.seed }));
  return computeDailyStreakFromHistory(dailyWins, SALT, now);
}
