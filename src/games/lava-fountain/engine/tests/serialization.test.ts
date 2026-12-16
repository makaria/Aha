import { describe, expect, it } from "vite-plus/test";
import {
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  decodeBoardHex,
  decodeMoves,
  DEFAULT_LAVA_FOUNTAIN_PREFS,
  encodeBoardHex,
  encodeMoves,
  gameFromConfig,
  gameFromSearch,
  hasSearchParams,
  searchEquals,
  seekStep,
  stateToSearch,
  toggleTotem,
} from "../index";

describe("Lava Fountain serialization & URL codec", () => {
  it("round-trips board hex serialization", () => {
    const board = [1, 0, 1, 1, 0, 0, 1, 0, 1];
    const hex = encodeBoardHex(board);
    expect(decodeBoardHex(hex, board.length)).toEqual(board);
    expect(decodeBoardHex("zzz", board.length)).toBeNull();
  });

  it("round-trips every mode through stateToSearch → gameFromSearch", () => {
    const random = gameFromSearch({ m: "random", p: "6x6", t: "diagonal", s: 4242 });
    const randomRt = gameFromSearch(stateToSearch(random));
    expect(randomRt.mode).toBe("random");
    expect(randomRt.seed).toBe(4242);
    expect(randomRt.initialBoard).toEqual(random.initialBoard);

    const daily = gameFromSearch({ m: "daily", d: "2026-12-10" });
    const dailyRt = gameFromSearch(stateToSearch(daily));
    expect(dailyRt.mode).toBe("daily");
    expect(dailyRt.dailyDate).toBe("2026-12-10");
    expect(dailyRt.initialBoard).toEqual(daily.initialBoard);

    const campaign = gameFromSearch({ m: "campaign", lvl: "spark-3x3" });
    const campaignRt = gameFromSearch(stateToSearch(campaign));
    expect(campaignRt.mode).toBe("campaign");
    expect(campaignRt.campaignId).toBe("spark-3x3");
    expect(campaignRt.initialBoard).toEqual(campaign.initialBoard);

    const forge = createForgeGame(
      { rows: 4, cols: 4, topology: "cross", wrap: false },
      [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0],
    );
    const forgeRt = gameFromSearch(stateToSearch(forge));
    expect(forgeRt.mode).toBe("forge");
    expect(forgeRt.board).toEqual(forge.board);
  });

  it("keeps a lone ?t=&w= override instead of falling back to saved prefs", () => {
    expect(hasSearchParams({ t: "burst", w: 1 })).toBe(true);
    const state = gameFromSearch({ t: "burst", w: 1 });
    expect(state.config.topology).toBe("burst");
    expect(state.config.wrap).toBe(true);
  });

  it("builds a fresh game from saved prefs via gameFromConfig", () => {
    const state = gameFromConfig({
      ...DEFAULT_LAVA_FOUNTAIN_PREFS,
      preset: "custom",
      customRows: 4,
      customCols: 6,
      topology: "diagonal",
      wrap: true,
      showTotemMind: true,
      showHoverFootprint: false,
      showClickParity: false,
    });
    expect(state.mode).toBe("random");
    expect(state.config.rows).toBe(4);
    expect(state.config.cols).toBe(6);
    expect(state.config.topology).toBe("diagonal");
    expect(state.config.wrap).toBe(true);
  });

  it("compares search params field-wise", () => {
    expect(searchEquals({ t: "burst", w: 1 }, { t: "burst", w: 1 })).toBe(true);
    expect(searchEquals({ t: "burst", w: 1 }, { t: "burst", w: 0 })).toBe(false);
    expect(searchEquals({ s: 7 }, { s: 7, d: undefined })).toBe(true);
  });

  it("does not load an all-zero ?b= URL as a 0-move won game in play mode", () => {
    const state = gameFromSearch({ m: "random", p: "5x5", b: "0000000" });
    expect(state.status).toBe("ready");
    expect(state.initialBoard.some((cell) => cell === 1)).toBe(true);
  });

  it("round-trips move timelines (mv & step) across random, daily, and campaign modes", () => {
    const baseRandom = gameFromSearch({ m: "random", p: "5x5", s: 9876 });
    const afterTwo = toggleTotem(toggleTotem(baseRandom, 0), 12);
    const scrubbedRandom = seekStep(afterTwo, 1);

    const encoded = encodeMoves(scrubbedRandom.moves);
    expect(decodeMoves(encoded, 25)).toEqual([0, 12]);

    const randomSearch = stateToSearch(scrubbedRandom);
    expect(randomSearch.mv).toBe(encoded);
    expect(randomSearch.step).toBe(1);

    const randomRt = gameFromSearch(randomSearch);
    expect(randomRt.cursor).toBe(1);
    expect(randomRt.moves.map((m) => m.index)).toEqual([0, 12]);
    expect(randomRt.board).toEqual(scrubbedRandom.board);

    const daily = toggleTotem(createDailyGame("2026-12-10"), 6);
    expect(stateToSearch(daily).mv).toBeUndefined();
    const dailyRt = gameFromSearch(stateToSearch(daily, { includeReplay: true }));
    expect(dailyRt.mode).toBe("daily");
    expect(dailyRt.cursor).toBe(1);
    expect(dailyRt.board).toEqual(daily.board);

    const campaign = seekStep(toggleTotem(createCampaignGame("spark-3x3"), 4), 0);
    const campaignRt = gameFromSearch(stateToSearch(campaign));
    expect(campaignRt.mode).toBe("campaign");
    expect(campaignRt.cursor).toBe(0);
    expect(campaignRt.moves.map((m) => m.index)).toEqual([4]);
    expect(seekStep(campaignRt, 1).status).toBe("won");
  });
});
