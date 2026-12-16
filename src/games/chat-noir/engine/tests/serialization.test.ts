import { describe, expect, it } from "vite-plus/test";
import {
  createChatNoirGame,
  decodeMoves,
  encodeMoves,
  gameFromSearch,
  playTurn,
  seekStep,
  stateToSearch,
  toIndex,
  undoTurn,
  validateChatNoirSearch,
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
    const s2 = playTurn(s1, 6, 5);
    expect(s2.moves).toHaveLength(2);
    expect(s2.cursor).toBe(2);

    // Scrub back to step 1 without losing move 2.
    const scrubbed = seekStep(s2, 1);
    expect(scrubbed.cursor).toBe(1);
    expect(scrubbed.moves).toHaveLength(2);
    expect(scrubbed.cat).toEqual(s1.cat);

    // Encode & validate search params at step 1 and restore cleanly.
    const encoded = encodeMoves(scrubbed.moves, 11 * 11);
    const validated = validateChatNoirSearch({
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

  it("guards out-of-bounds playTurn and handles non-square 7x100 boards quickly", () => {
    const start = performance.now();
    const state = createChatNoirGame({ rows: 7, cols: 100, difficulty: "hard", seed: 314159 });
    expect(performance.now() - start).toBeLessThan(150);
    expect(playTurn(state, -1, 0)).toBe(state);
    expect(playTurn(state, 100, 0)).toBe(state);
    expect(playTurn(state, 0, 7)).toBe(state);
  });
});
