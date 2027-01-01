import { describe, expect, it } from "vite-plus/test";
import {
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  decodeBoardBits,
  decodeMoveIndices,
  DEFAULT_LAVA_FOUNTAIN_PREFS,
  encodeBoardBits,
  encodeMoveIndices,
  gameFromConfig,
  gameFromSearch,
  loadSavedForgedBoards,
  parseLavaFountainHistoryPayload,
  parseLavaFountainPreferences,
  parseLavaFountainSearch,
  parseLavaFountainSearchParams,
  hasSearchParams,
  searchEquals,
  seekStep,
  stateToSearch,
  toggleTotem,
} from "../index";

describe("Lava Fountain serialization & URL codec", () => {
  it("round-trips bit-packed board serialization strictly", () => {
    const board = [1, 0, 1, 1, 0, 0, 1, 0, 1];
    const encoded = encodeBoardBits(board);
    expect(decodeBoardBits(encoded, board.length)).toEqual(board);
    expect(decodeBoardBits("zzz", board.length)).toBeNull();
    expect(decodeBoardBits("bad!", board.length)).toBeNull();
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

  it("defaults to Shaman Trial I. Ember Spark via gameFromConfig", () => {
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
    expect(state.mode).toBe("campaign");
    expect(state.campaignId).toBe("spark-3x3");
    expect(state.config.rows).toBe(3);
    expect(state.config.cols).toBe(3);
    expect(state.config.topology).toBe("cross");
    expect(state.config.wrap).toBe(false);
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

    const encoded = encodeMoveIndices(
      scrubbedRandom.moves.map((m) => m.index),
      25,
    );
    expect(decodeMoveIndices(encoded, 25)).toEqual([0, 12]);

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

  it("strictly parses restored search, config, history, and forged boards", async () => {
    expect(parseLavaFountainSearch({ m: "random", p: "6x6", t: "diagonal", s: 42 })).toEqual({
      m: "random",
      p: "6x6",
      t: "diagonal",
      s: 42,
    });
    expect(() => parseLavaFountainSearch({ m: "bogus" })).toThrow();
    expect(() => parseLavaFountainSearch({ r: 999 })).toThrow();
    expect(() => parseLavaFountainSearch({ w: 9 })).toThrow();
    expect(() => parseLavaFountainSearch({ d: "not-a-date" })).toThrow();
    expect(() => gameFromSearch({ m: "bogus" } as never)).toThrow();

    expect(
      parseLavaFountainPreferences({
        preset: "5x5",
        customRows: 5,
        customCols: 5,
        topology: "cross",
        wrap: false,
        showTotemMind: false,
        showHoverFootprint: false,
        showClickParity: false,
        showDailyButton: true,
        showActionBar: true,
        showHintButton: false,
        showReplayBar: false,
        showGameOverBanner: true,
        keyboardShortcuts: true,
      }),
    ).toMatchObject({ preset: "5x5", topology: "cross" });
    expect(parseLavaFountainPreferences({})).toMatchObject({
      preset: "5x5",
      showDailyButton: false,
      showActionBar: true,
      showHintButton: false,
      showReplayBar: false,
      showGameOverBanner: true,
    });
    expect(() => parseLavaFountainPreferences({ preset: "bogus" })).toThrow();
    expect(() => parseLavaFountainPreferences({ customRows: 999 })).toThrow();
    expect(() => parseLavaFountainPreferences({ wrap: "yes" })).toThrow();
    expect(() => gameFromConfig({ preset: "bogus" } as never)).toThrow();

    const historyBoard = Array.from<number>({ length: 25 }).fill(0);
    historyBoard[0] = 1;
    const validHistory = {
      mode: "random" as const,
      preset: "5x5" as const,
      rows: 5,
      cols: 5,
      topology: "cross" as const,
      wrap: false,
      seed: 42,
      dailyDate: null,
      campaignId: null,
      moves: 3,
      board: encodeBoardBits(historyBoard),
      mv: encodeMoveIndices([1, 2, 3], 25),
      parMoves: 2,
      elapsedMs: 1000,
      won: true,
    };
    expect(parseLavaFountainHistoryPayload(validHistory)).toEqual(validHistory);
    expect(() => parseLavaFountainHistoryPayload({ ...validHistory, mode: "bogus" })).toThrow();
    expect(() => parseLavaFountainHistoryPayload({ ...validHistory, mv: "bad!" })).toThrow();
    expect(() => parseLavaFountainHistoryPayload({ ...validHistory, board: "bad!" })).toThrow();
    expect(() => parseLavaFountainHistoryPayload({ ...validHistory, moves: 2 })).toThrow();
    expect(() => parseLavaFountainHistoryPayload({ ...validHistory, won: "yes" })).toThrow();

    const rawStore = new Map<string, unknown>([
      [
        "lava-fountain:forged-boards",
        [
          {
            id: "ok",
            name: "Good",
            config: { rows: 2, cols: 2, topology: "cross", wrap: false },
            board: [1, 0, 0, 1],
            parMoves: 1,
            createdAt: 123,
          },
          {
            id: "bad-config",
            name: "Bad",
            config: { rows: 2, cols: 2, topology: "bogus", wrap: false },
            board: [1, 0, 0, 1],
            parMoves: 1,
            createdAt: 123,
          },
          {
            id: "bad-board",
            name: "Bad board",
            config: { rows: 2, cols: 2, topology: "cross", wrap: false },
            board: [1, 2, 0, 1],
            parMoves: 1,
            createdAt: 123,
          },
          null,
        ],
      ],
    ]);
    const store = {
      get: async <T>(key: string) => (rawStore.get(key) as T | undefined) ?? null,
      set: async <T>(key: string, value: T) => {
        rawStore.set(key, value);
      },
    };
    // corrupt entries are excluded from app state but raw stored data is preserved
    const { resetRestoreIssuesForTests, getRestoreIssues } = await import("@/lib/restoreNotice");
    resetRestoreIssuesForTests();
    const rawBefore = rawStore.get("lava-fountain:forged-boards");
    const boards = await loadSavedForgedBoards(store);
    expect(boards).toHaveLength(1);
    expect(boards[0].id).toBe("ok");
    expect(getRestoreIssues().some((issue) => issue.source === "forged-boards")).toBe(true);
    expect(rawStore.get("lava-fountain:forged-boards")).toBe(rawBefore);
  });

  it("throws in parseLavaFountainSearchParams on invalid known params while ignoring unknown keys", () => {
    expect(() => parseLavaFountainSearchParams({ m: "bogus" })).toThrow();
    expect(() => parseLavaFountainSearchParams({ r: "999" })).toThrow();
    expect(() => parseLavaFountainSearchParams({ d: "not-a-date" })).toThrow();
    expect(() => parseLavaFountainSearchParams({ mv: "bad!" })).toThrow();
    expect(() => parseLavaFountainSearchParams({ w: "9" })).toThrow();
    expect(parseLavaFountainSearchParams({ launch: "suite" })).toEqual({});
    expect(
      parseLavaFountainSearchParams({ m: "random", p: "6x6", s: "42", launch: "suite" }),
    ).toEqual({ m: "random", p: "6x6", s: 42 });
  });
});
