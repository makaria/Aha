import { describe, expect, it } from "vite-plus/test";
import {
  createChatNoirGame,
  decodeMoves,
  parseChatNoirConfig,
  parseChatNoirHistoryPayload,
  parseChatNoirSearch,
  encodeMoves,
  gameFromSearch,
  playTurn,
  seekStep,
  stateToSearch,
  toIndex,
  undoTurn,
  parseChatNoirSearchParams,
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
    const encoded = encodeMoves(scrubbed.moves, 11 * 11);
    const validated = parseChatNoirSearchParams({
      d: scrubbed.difficulty,
      s: String(scrubbed.seed),
      m: encoded,
      t: String(scrubbed.cursor),
    });
    const restored = createChatNoirGame({
      difficulty: validated.d,
      seed: validated.s,
      moves: decodeMoves(validated.m ?? "", 11 * 11),
      cursor: validated.t,
    });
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
    const largeEncoded = encodeMoves(large.moves, 100 * 100);
    expect(decodeMoves(largeEncoded, 100 * 100)).toEqual([toIndex(80, 90, 100)]);
  });

  it("strictly parses restored search snapshots and rejects invalid fields", () => {
    expect(parseChatNoirSearch({ d: "hard", s: 12345, r: 9, c: 9 })).toEqual({
      d: "hard",
      s: 12345,
      r: 9,
      c: 9,
    });
    expect(() => parseChatNoirSearch({ d: "expert", s: 12345 })).toThrow();
    expect(() => parseChatNoirSearch({ d: "insane", s: 12345 })).toThrow();
    expect(() => parseChatNoirSearch({ s: -5 })).toThrow();
    expect(() => parseChatNoirSearch({ r: 999 })).toThrow();
    expect(() => parseChatNoirSearch({ m: 123 })).toThrow();
    expect(() => parseChatNoirSearch({ t: -3 })).toThrow();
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
    });
    expect(() => parseChatNoirConfig({ difficulty: "expert" })).toThrow();
    expect(() => parseChatNoirConfig({ difficulty: "bogus" })).toThrow();
    expect(() => parseChatNoirConfig({ rows: "999" })).toThrow();
    expect(() => parseChatNoirConfig({ rows: 3 })).toThrow();
    expect(() => parseChatNoirConfig({ showPaths: 1 })).toThrow();
    expect(() => parseChatNoirConfig({ showGenerationAnimation: 1 })).toThrow();

    const validHistory = {
      seed: 1,
      difficulty: "hard",
      rows: 9,
      cols: 9,
      outcome: "win",
      movesCount: 1,
      moves: [12],
    };
    expect(parseChatNoirHistoryPayload(validHistory)).toEqual(validHistory);
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, difficulty: "expert" })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, difficulty: "insane" })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, moves: [999] })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, rows: 3 })).toThrow();
    expect(() => parseChatNoirHistoryPayload({ ...validHistory, outcome: "playing" })).toThrow();
  });

  it("guards out-of-bounds playTurn and handles non-square 7x100 boards quickly", () => {
    const start = performance.now();
    const state = createChatNoirGame({ rows: 7, cols: 100, difficulty: "hard", seed: 314159 });
    expect(performance.now() - start).toBeLessThan(150);
    expect(playTurn(state, -1, 0)).toBe(state);
    expect(playTurn(state, 100, 0)).toBe(state);
    expect(playTurn(state, 0, 7)).toBe(state);
  });
});
