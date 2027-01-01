import { describe, expect, it } from "vite-plus/test";
import {
  applyCatDir,
  createChatNoirGame,
  createChatNoirGameFromSnapshot,
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
  gameFromSearch,
  parseChatNoirConfig,
  parseChatNoirHistoryPayload,
  parseChatNoirSearch,
  parseChatNoirSearchParams,
  playTurn,
  restoreChatNoirHistoryEntry,
  seekStep,
  stateToSearch,
  toIndex,
  undoTurn,
} from "../index";

describe("chat-noir replay, undo, branching, and URL serialization", () => {
  it("round-trips stateToSearch and gameFromSearch cleanly", () => {
    const initial = createChatNoirGame({ rows: 15, cols: 15, difficulty: "hard", seed: 12345 });
    const s1 = playTurn(initial, 7, 6);
    const s2 = playTurn(s1, 8, 7);
    expect(stateToSearch(s2).m).toBeUndefined();

    const shareSearch = stateToSearch(s2, { includeReplay: true });
    expect(shareSearch.m).toBeTruthy();

    const scrubbed = seekStep(s2, 1);
    const search = stateToSearch(scrubbed);
    const restored = gameFromSearch(search);

    expect(restored.rows).toBe(15);
    expect(restored.cols).toBe(15);
    expect(restored.difficulty).toBe("hard");
    expect(restored.seed).toBe(12345);
    expect(restored.cursor).toBe(1);
    expect(restored.moves).toEqual(s2.moves);
    expect(restored.cat).toEqual(s1.cat);
  });

  it("encodes walls with adaptive bit width and strict validation", () => {
    const rows = 11;
    const cols = 11;
    const cells = rows * cols;
    const blocked = new Uint8Array(cells);
    for (const idx of [3, 17, 42, 90, 118]) blocked[idx] = 1;

    const encoded = encodeWalls(blocked);
    expect(encoded.length).toBeGreaterThan(0);
    expect(Array.from(decodeWalls(encoded, cells))).toEqual(Array.from(blocked));
    expect(Array.from(decodeWalls("", cells))).toEqual(Array.from(new Uint8Array(cells)));

    // Dense adaptive mode: mostly-filled board flips to bitmask and round-trips.
    const denseBlocked = new Uint8Array(cells);
    for (let i = 0; i < cells; i++) denseBlocked[i] = i % 3 === 0 ? 1 : 0;
    const dense = encodeWalls(denseBlocked);
    expect(Array.from(decodeWalls(dense, cells))).toEqual(Array.from(denseBlocked));

    // Strict decoder rejects invalid alphabet, out-of-range indices, and bad padding.
    expect(() => decodeWalls("bad!", cells)).toThrow();
    expect(() => decodeWalls("g", cells)).toThrow(); // dense mode bit 1, truncated bitmask
  });

  it("encodes user moves and cat direction paths including trapped sentinel", () => {
    const cells = 121;
    const moves = [5, 6, 7, 40, 80];
    const encodedMoves = encodeUserMoves(moves, cells);
    expect(decodeUserMoves(encodedMoves, cells)).toEqual(moves);
    expect(decodeUserMoves("", cells)).toEqual([]);
    expect(() => encodeUserMoves([999], cells)).toThrow();
    expect(() => decodeUserMoves("bad!", cells)).toThrow();

    // Cat path using engine neighbor order; last null means trapped (code 7).
    const start = 60;
    const step1 = applyCatDir(11, 11, start, 0);
    const step2 = applyCatDir(11, 11, step1, 5);
    expect(step1).toBeGreaterThanOrEqual(0);
    expect(step2).toBeGreaterThanOrEqual(0);
    const path = [start, step1, step2, null];
    const encodedCat = encodeCatMoves(11, path);
    expect(decodeCatMoves(encodedCat, 11, 11, start)).toEqual(path);
    expect(decodeCatMoves("", 11, 11, start)).toEqual([start]);
    expect(() => encodeCatMoves(11, [start, start])).toThrow();
    expect(() => decodeCatMoves("bad!", 11, 11, start)).toThrow();
  });

  it("restores the stored board snapshot independently of seed and engine regeneration", () => {
    const initial = createChatNoirGame({ rows: 9, cols: 9, difficulty: "hard", seed: 4242 });
    const firstOpen = initial.blocked.findIndex(
      (b, idx) => b === 0 && idx !== toIndex(initial.cat.x, initial.cat.y, initial.cols),
    );
    const s1 = playTurn(initial, firstOpen % initial.cols, Math.floor(firstOpen / initial.cols));
    const search = stateToSearch(s1, { includeReplay: true });
    expect(search.w).toBeTruthy();
    expect(search.m).toBeTruthy();
    expect(search.k).toBeTruthy();

    const restored = gameFromSearch(search);
    expect(restored.initialBlocked).toEqual(s1.initialBlocked);
    expect(restored.blocked).toEqual(s1.blocked);
    expect(restored.history).toEqual(s1.history);
    expect(restored.moves).toEqual(s1.moves);

    // Even if the seed/difficulty metadata changes, the snapshot keeps the exact board.
    const restoredWithOtherMeta = gameFromSearch({ ...search, s: 999999, d: "e" });
    expect(restoredWithOtherMeta.initialBlocked).toEqual(s1.initialBlocked);
    expect(restoredWithOtherMeta.blocked).toEqual(s1.blocked);
    expect(restoredWithOtherMeta.history).toEqual(s1.history);
    expect(restoredWithOtherMeta.moves).toEqual(s1.moves);
  });

  it("restores completed history entries from encoded snapshot fields", () => {
    let state = createChatNoirGame({ rows: 7, cols: 7, difficulty: "easy", seed: 12345 });
    for (let guard = 0; guard < 60 && state.status === "playing"; guard++) {
      const idx = state.blocked.findIndex(
        (b, i) => b === 0 && i !== toIndex(state.cat.x, state.cat.y, state.cols),
      );
      if (idx < 0) break;
      state = playTurn(state, idx % state.cols, Math.floor(idx / state.cols));
    }
    expect(state.status).not.toBe("playing");
    const startCoord = state.history[0].catBefore;
    const startCat = toIndex(startCoord.x, startCoord.y, state.cols);
    const catPath = [
      startCat,
      ...state.history.map((h) =>
        h.catAfter === null ? null : toIndex(h.catAfter.x, h.catAfter.y, state.cols),
      ),
    ];
    const walls = encodeWalls(state.initialBlocked);
    const payload = {
      seed: state.seed,
      difficulty: state.difficulty,
      rows: state.rows,
      cols: state.cols,
      outcome: state.status as "win" | "lose",
      movesCount: state.cursor,
      ...(walls ? { w: walls } : {}),
      m: encodeUserMoves(state.moves, state.rows * state.cols),
      k: encodeCatMoves(state.cols, catPath),
      cat: startCat,
    };
    const parsed = parseChatNoirHistoryPayload(payload);
    const restored = restoreChatNoirHistoryEntry(parsed);
    expect(restored.initialBlocked).toEqual(state.initialBlocked);
    expect(restored.moves).toEqual(state.moves);
    expect(restored.history).toEqual(state.history);
    expect(restored.cursor).toBe(0);
    expect(restored.status).toBe("playing");
  });

  it("supports undo, step scrubbing, branching, and share round-trip (1-byte & 2-byte)", () => {
    const initial = createChatNoirGame({ rows: 11, cols: 11, difficulty: "normal", seed: 777777 });
    const s1 = playTurn(initial, 5, 4);
    // Pick any still-open cell for the second move (the cat may have moved elsewhere).
    const secondIdx = s1.blocked.findIndex(
      (b, idx) =>
        b === 0 && idx !== toIndex(s1.cat.x, s1.cat.y, s1.cols) && idx !== toIndex(5, 4, s1.cols),
    );
    const s2 = playTurn(s1, secondIdx % s1.cols, Math.floor(secondIdx / s1.cols));
    expect(s2.moves).toHaveLength(2);
    expect(s2.cursor).toBe(2);

    // Scrub back to step 1 without losing move 2.
    const scrubbed = seekStep(s2, 1);
    expect(scrubbed.cursor).toBe(1);
    expect(scrubbed.moves).toHaveLength(2);
    expect(scrubbed.cat).toEqual(s1.cat);

    // Encode & validate search params at step 1 and restore cleanly.
    const search = stateToSearch(scrubbed);
    const stringParams = Object.fromEntries(
      Object.entries(search).map(([key, value]) => [key, String(value)]),
    );
    const validated = parseChatNoirSearchParams(stringParams);
    const restored = gameFromSearch(validated);
    expect(restored.seed).toBe(777777);
    expect(restored.cursor).toBe(1);
    expect(restored.moves).toEqual(s2.moves);
    expect(restored.cat).toEqual(s1.cat);

    // Branch from step 1 with a different move.
    const branched = playTurn(scrubbed, 4, 5);
    expect(branched.moves).toHaveLength(2);
    expect(branched.moves[1]).toBe(toIndex(4, 5, 11));

    // Undo back to step 1.
    const undone = undoTurn(branched);
    expect(undone.cursor).toBe(1);
    expect(undone.moves).toHaveLength(1);

    // 2-byte URL encoding for large 100x100 board.
    const large = playTurn(
      createChatNoirGame({ rows: 100, cols: 100, difficulty: "easy", seed: 999999 }),
      80,
      90,
    );
    const largeEncoded = encodeUserMoves(large.moves, 100 * 100);
    expect(decodeUserMoves(largeEncoded, 100 * 100)).toEqual([toIndex(80, 90, 100)]);
  });

  it("strictly parses restored search snapshots and rejects invalid fields", () => {
    expect(parseChatNoirSearch({ d: "h", s: 12345, r: 9, c: 9 })).toEqual({
      d: "h",
      s: 12345,
      r: 9,
      c: 9,
    });
    expect(() => parseChatNoirSearch({ d: "hard", s: 12345 })).toThrow();
    expect(() => parseChatNoirSearch({ d: "expert", s: 12345 })).toThrow();
    expect(() => parseChatNoirSearch({ d: "insane", s: 12345 })).toThrow();
    expect(() => parseChatNoirSearch({ s: -5 })).toThrow();
    expect(() => parseChatNoirSearch({ r: 999 })).toThrow();
    expect(() => parseChatNoirSearch({ m: 123 })).toThrow();
    expect(() => parseChatNoirSearch({ t: -3 })).toThrow();
    expect(() => parseChatNoirSearch({ r: 9, cat: 81 })).toThrow();
    expect(() => gameFromSearch({ d: "insane", s: 12345 } as never)).toThrow();
  });

  it("strictly parses config and history payloads", () => {
    expect(
      parseChatNoirConfig({
        difficulty: "hard",
        rows: 9,
        cols: 9,
        showHeatmap: true,
        showPaths: false,
        showWhatIf: false,
        showMindSteps: false,
        showCoords: true,
        showGenerationAnimation: false,
        showDailyButton: true,
        showActionBar: false,
        showHintButton: false,
        showReplayBar: true,
        showGameOverBanner: true,
        keyboardShortcuts: true,
      }),
    ).toMatchObject({ difficulty: "hard", rows: 9, cols: 9, showCoords: true });
    expect(parseChatNoirConfig({})).toMatchObject({
      difficulty: "normal",
      rows: 11,
      cols: 11,
      showGenerationAnimation: true,
      showDailyButton: false,
      showActionBar: true,
      showHintButton: false,
      showReplayBar: false,
      showGameOverBanner: true,
      showAutoTrap: false,
      showEditMode: false,
    });
    expect(parseChatNoirConfig({ showAutoTrap: true })).toMatchObject({ showAutoTrap: true });
    expect(() => parseChatNoirConfig({ showAutoTrap: 1 })).toThrow();
    expect(parseChatNoirConfig({ showEditMode: true })).toMatchObject({ showEditMode: true });
    expect(() => parseChatNoirConfig({ showEditMode: 1 })).toThrow();
    expect(() => parseChatNoirConfig({ difficulty: "expert" })).toThrow();
    expect(() => parseChatNoirConfig({ difficulty: "bogus" })).toThrow();
    expect(() => parseChatNoirConfig({ rows: "999" })).toThrow();
    expect(() => parseChatNoirConfig({ rows: 3 })).toThrow();
    expect(() => parseChatNoirConfig({ showPaths: 1 })).toThrow();
    expect(() => parseChatNoirConfig({ showGenerationAnimation: 1 })).toThrow();

    const wallBoard = new Uint8Array(81);
    wallBoard[12] = 1;
    const catNext = applyCatDir(9, 9, 40, 0);
    const validHistory = {
      seed: 1,
      difficulty: "hard",
      rows: 9,
      cols: 9,
      outcome: "win",
      movesCount: 1,
      w: encodeWalls(wallBoard),
      m: encodeUserMoves([12], 81),
      k: encodeCatMoves(9, [40, catNext]),
      cat: 40,
    };
    expect(parseChatNoirHistoryPayload(validHistory)).toEqual(validHistory);
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, difficulty: "expert" })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, difficulty: "insane" })).toThrow();
    expect(() =>
      parseChatNoirHistoryPayload({ ...validHistory, m: encodeUserMoves([999], 81) }),
    ).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, rows: 3 })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, outcome: "playing" })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, w: "bad!" })).toThrow();
    expect(() =>
      parseChatNoirHistoryPayload({
        ...validHistory,
        k: encodeCatMoves(9, [40, catNext, applyCatDir(9, 9, catNext, 1)]),
      }),
    ).toThrow();
  });

  it("throws in parseChatNoirSearchParams on invalid known params while ignoring unknown keys", () => {
    expect(() => parseChatNoirSearchParams({ r: "999" })).toThrow();
    expect(() => parseChatNoirSearchParams({ d: "hard", s: "123" })).toThrow();
    expect(() => parseChatNoirSearchParams({ r: "9", cat: "81" })).toThrow();
    expect(() => parseChatNoirSearchParams({ r: "abc", s: "123" })).toThrow();
    expect(() => parseChatNoirSearchParams({ w: "bad!" })).toThrow();
    expect(parseChatNoirSearchParams({ launch: "suite" })).toEqual({});
    expect(parseChatNoirSearchParams({ d: "h", s: "42", launch: "suite" })).toEqual({
      d: "h",
      s: 42,
    });
  });

  it("guards out-of-bounds playTurn and handles non-square 7x100 boards quickly", () => {
    const start = performance.now();
    const state = createChatNoirGame({ rows: 7, cols: 100, difficulty: "hard", seed: 314159 });
    expect(performance.now() - start).toBeLessThan(150);
    expect(playTurn(state, -1, 0)).toBe(state);
    expect(playTurn(state, 100, 0)).toBe(state);
    expect(playTurn(state, 0, 7)).toBe(state);
  });

  it("preserves non-center starting cat position when seeking or undoing to step 0", () => {
    const customCat = toIndex(2, 2, 9);
    const base = createChatNoirGameFromSnapshot({
      rows: 9,
      cols: 9,
      difficulty: "normal",
      seed: 123,
      catStart: customCat,
      initialBlocked: new Uint8Array(81),
      moves: [],
      catPath: [],
    });
    const played = playTurn(base, 0, 0);
    expect(played.cursor).toBe(1);

    const scrubbed = seekStep(played, 0);
    expect(scrubbed.cursor).toBe(0);
    expect(scrubbed.cat).toEqual({ x: 2, y: 2 });

    const undone = undoTurn(played);
    expect(undone.cursor).toBe(0);
    expect(undone.cat).toEqual({ x: 2, y: 2 });
  });
});
