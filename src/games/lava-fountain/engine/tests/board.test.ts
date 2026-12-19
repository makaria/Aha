import { describe, expect, it } from "vite-plus/test";
import {
  CAMPAIGN_LEVELS,
  createCampaignGame,
  createDailyGame,
  createGameFromSavedBoard,
  solveLightsOutGF2,
} from "../index";

describe("Lava Fountain board generator", () => {
  it("creates deterministic daily boards with a valid par solution", () => {
    const dailyA = createDailyGame("2026-12-10");
    const dailyB = createDailyGame("2026-12-10");
    expect(dailyA.initialBoard).toEqual(dailyB.initialBoard);
    expect(dailyA.parMoves).toBeGreaterThan(0);

    const solved = solveLightsOutGF2(dailyA.board, dailyA.config);
    expect(solved.solvable).toBe(true);
  });

  it("keeps every campaign level solvable", () => {
    for (const level of CAMPAIGN_LEVELS) {
      const cg = createCampaignGame(level.id);
      const solved = solveLightsOutGF2(cg.board, cg.config);
      expect(solved.solvable).toBe(true);
    }
  });

  it("restores saved forged boards as playable random-mode puzzles", () => {
    const daily = createDailyGame("2026-12-10");
    const loadedSaved = createGameFromSavedBoard({
      id: "saved-1",
      name: "Test Saved",
      config: daily.config,
      board: daily.initialBoard,
      parMoves: 1,
      createdAt: 12345,
    });
    expect(loadedSaved.mode).toBe("random");
    expect(loadedSaved.parMoves).toBe(1);
    expect(loadedSaved.initialBoard).toEqual(daily.initialBoard);
  });
});
