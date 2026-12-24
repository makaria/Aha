import { describe, expect, it } from "vite-plus/test";
import {
  buildSavedForgedBoardList,
  createCampaignGame,
  createDailyGame,
  createRandomGame,
  detectGridPreset,
  encodeBoardBits,
  encodeMoveIndices,
  prepareEditInForge,
  replayFromHistory,
  savedForgedBoardDisplayName,
  seekStep,
  suggestSaveName,
} from "../index";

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
      board: encodeBoardBits(state.initialBoard),
      mv: encodeMoveIndices([], 25),
      parMoves: state.parMoves,
      elapsedMs: 0,
      won: true,
    };
    const replayed = replayFromHistory(rec);
    expect(replayed.seed).toBe(12345);
    expect(replayed.initialBoard).toEqual(state.initialBoard);
  });

  it("replays recorded moveIndices at cursor 0 and preserves elapsedMs", () => {
    const ember = createCampaignGame("spark-3x3");
    const rec = {
      id: 2,
      playedAt: 0,
      mode: ember.mode,
      preset: ember.preset,
      rows: ember.config.rows,
      cols: ember.config.cols,
      topology: ember.config.topology,
      wrap: ember.config.wrap,
      seed: ember.seed,
      dailyDate: ember.dailyDate,
      campaignId: ember.campaignId,
      moves: 1,
      board: encodeBoardBits(ember.initialBoard),
      mv: encodeMoveIndices([4], 9),
      parMoves: ember.parMoves,
      elapsedMs: 4200,
      won: true,
    };
    const replayed = replayFromHistory(rec);
    expect(replayed.cursor).toBe(0);
    expect(replayed.moves).toHaveLength(1);
    expect(replayed.elapsedMs).toBe(4200);
    expect(replayed.status).toBe("ready");
    expect(seekStep(replayed, 1).status).toBe("won");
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

  it("renders a localized default for unnamed forged boards and keeps user names verbatim", () => {
    const board = {
      id: "forge-1",
      name: "",
      config: { rows: 5, cols: 5, topology: "cross" as const, wrap: false },
      board: [],
      parMoves: 0,
      createdAt: 0,
    };
    expect(savedForgedBoardDisplayName(board, 0)).toBe("Forged 5×5 #1");
    expect(savedForgedBoardDisplayName({ ...board, name: "我的棋盘 (★)" }, 0)).toBe("我的棋盘 (★)");
  });

  it("detects square presets and builds/edits forged board records cleanly", () => {
    expect(detectGridPreset(5, 5)).toBe("5x5");
    expect(detectGridPreset(4, 6)).toBe("custom");

    const ember = createCampaignGame("spark-3x3");
    const saved = buildSavedForgedBoardList(ember, "  My Ember  ", [], {
      maxBoards: 2,
      now: 1000,
      id: "forge-test-1",
    });
    expect(saved).not.toBeNull();
    expect(saved!.forgeBaseName).toBe("My Ember");
    expect(saved!.nextBoards[0]).toMatchObject({
      id: "forge-test-1",
      name: "My Ember",
      parMoves: ember.parMoves,
    });

    const editFromCampaign = prepareEditInForge(ember, null);
    expect(editFromCampaign.forgeBaseName).toBe("I. Ember Spark (Forged)");
    const editExisting = prepareEditInForge(ember, "Custom Name");
    expect(editExisting.forgeBaseName).toBe("Custom Name");
  });
});
