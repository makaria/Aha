import { describe, expect, it } from "vite-plus/test";
import { createDailyGame, createRandomGame, replayFromHistory, suggestSaveName } from "../index";

describe("Lava Fountain controller", () => {
  it("replays a history record from its seed, not a fresh random board", () => {
    const state = createRandomGame({ preset: "5x5", seed: 12345 });
    const rec = {
      id: 1,
      playedAt: 0,
      mode: state.mode,
      preset: state.preset,
      rows: state.config.rows,
      cols: state.config.cols,
      topology: state.config.topology,
      wrap: state.config.wrap,
      seed: state.seed,
      dailyDate: state.dailyDate,
      campaignId: state.campaignId,
      moves: 0,
      parMoves: state.parMoves,
      elapsedMs: 0,
      won: true,
    };
    const replayed = replayFromHistory(rec);
    expect(replayed.seed).toBe(12345);
    expect(replayed.initialBoard).toEqual(state.initialBoard);
  });

  it("suggests save names from mode, forge base, and seed", () => {
    expect(suggestSaveName(createRandomGame({ preset: "5x5", seed: 777 }), null, 0)).toBe(
      "5×5 #777",
    );
    expect(suggestSaveName(createDailyGame("2026-12-10"), null, 0)).toBe("Daily 2026-12-10");
    expect(suggestSaveName(createRandomGame({ preset: "5x5", seed: 777 }), "My Forge", 0)).toBe(
      "My Forge",
    );
  });
});
