import {
  computeDailyStreakFromHistory,
  getDailyDateString,
  getDailySeed as dailySeedFromDate,
} from "@/lib/prng";
import type { MineSweeperHistoryEntry } from "./types";

/** Mine Sweeper daily challenge: seed derived from the calendar date plus a private salt. */
const SALT = "mine-sweeper";

export function getDailySeed(dateStr: string = getDailyDateString()): number {
  return dailySeedFromDate(dateStr, SALT);
}

export function isDailyState(seed: number, now: Date = new Date()): boolean {
  return seed === getDailySeed(getDailyDateString(now));
}

export function computeDailyStreak(
  history: readonly MineSweeperHistoryEntry[],
  now: Date = new Date(),
): number {
  return computeDailyStreakFromHistory(history, SALT, now);
}
