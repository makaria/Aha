import {
  computeDailyStreakFromHistory,
  getDailyDateString,
  getDailySeed as dailySeedFromDate,
} from "@/lib/prng";
import { DEFAULT_GRID_SIZE } from "./game";
import type { ChatNoirHistoryEntry } from "./storage";

/**
 * Chat Noir daily challenge. The daily challenge has no per-game salt — the bare calendar date is
 * the seed — and always runs on the standard 11×11 board.
 */

export function getDailySeed(dateStr: string = getDailyDateString()): number {
  return dailySeedFromDate(dateStr);
}

export function isDailyState(
  seed: number,
  rows: number,
  cols: number,
  now: Date = new Date(),
): boolean {
  return (
    seed === getDailySeed(getDailyDateString(now)) &&
    rows === DEFAULT_GRID_SIZE &&
    cols === DEFAULT_GRID_SIZE
  );
}

export function computeDailyStreak(
  history: readonly ChatNoirHistoryEntry[],
  now: Date = new Date(),
): number {
  const standardEntries = history.filter(
    (e) => e.rows === DEFAULT_GRID_SIZE && e.cols === DEFAULT_GRID_SIZE,
  );
  return computeDailyStreakFromHistory(standardEntries, undefined, now);
}
