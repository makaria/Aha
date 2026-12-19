import { describe, expect, it } from "vite-plus/test";
import { computeBestMoves, computeDailyStreak, getDailyDateString, getDailySeed } from "../index";

describe("chat-noir history & daily streaks", () => {
  it("computes best moves and daily streaks accurately", () => {
    const today = getDailyDateString();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = getDailyDateString(yesterdayDate);

    const history = [
      {
        id: 1,
        playedAt: Date.now(),
        seed: getDailySeed(today),
        rows: 11,
        cols: 11,
        difficulty: "normal" as const,
        outcome: "win" as const,
        movesCount: 12,
        m: "",
        k: "",
        cat: 0,
        dailyDate: today,
      },
      {
        id: 2,
        playedAt: Date.now() - 86_400_000,
        seed: getDailySeed(yesterday),
        rows: 11,
        cols: 11,
        difficulty: "normal" as const,
        outcome: "win" as const,
        movesCount: 9,
        m: "",
        k: "",
        cat: 0,
        dailyDate: yesterday,
      },
      {
        id: 3,
        playedAt: Date.now() - 10_000,
        seed: 99,
        rows: 11,
        cols: 11,
        difficulty: "normal" as const,
        outcome: "lose" as const,
        movesCount: 5,
        m: "",
        k: "",
        cat: 0,
      },
    ];

    expect(computeBestMoves(history, "normal", 11, 11)).toBe(9);
    expect(computeBestMoves(history, "hard", 11, 11)).toBeUndefined();
    expect(computeDailyStreak(history)).toBe(2);
  });

  it("injects the clock so the daily streak is deterministic across midnight", () => {
    const now = new Date(2026, 11, 10, 12, 0, 0);
    const today = getDailyDateString(now);
    const yesterday = getDailyDateString(new Date(2026, 11, 9, 12, 0, 0));

    const won = (seed: number, rows = 11, cols = 11) => ({
      id: 1,
      playedAt: 0,
      seed,
      rows,
      cols,
      difficulty: "normal" as const,
      outcome: "win" as const,
      movesCount: 5,
      m: "",
      k: "",
      cat: 0,
    });

    const history = [won(getDailySeed(today)), won(getDailySeed(yesterday))];
    expect(computeDailyStreak(history, now)).toBe(2);

    // Three days later the same two wins fall outside the streak window.
    const later = new Date(2026, 11, 13, 12, 0, 0);
    expect(computeDailyStreak(history, later)).toBe(0);
  });
});
