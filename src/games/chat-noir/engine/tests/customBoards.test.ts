import { describe, expect, it } from "vite-plus/test";
import type { KeyValueStore } from "@/lib/kvStore";
import {
  buildSavedCustomBoardList,
  clearForgeBoard,
  countWalls,
  createChatNoirGame,
  createChatNoirGameFromBlocked,
  createForgeGame,
  EMPTY_WALLS_TOKEN,
  gameFromSearch,
  isPlayableCustomBoard,
  loadSavedCustomBoards,
  moveForgeCat,
  parseChatNoirSearch,
  parseChatNoirSearchParams,
  parseSavedCustomBoard,
  persistSavedCustomBoards,
  playFromForge,
  playTurn,
  resizeForgeBoard,
  savedCustomBoardDisplayName,
  stateFromSavedCustomBoard,
  stateToSearch,
  stepAutoTrap,
  toggleForgeWall,
  toIndex,
} from "../index";

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => (map.has(key) ? (map.get(key) as T) : null),
    set: async (key: string, value: unknown) => {
      map.set(key, value);
    },
  };
}

describe("chat-noir custom board (forge) mode", () => {
  it("toggles walls, moves cat to interior cells, clears, and resizes", () => {
    const start = createForgeGame({ rows: 9, cols: 9, difficulty: "normal" });
    expect(start.mode).toBe("forge");
    expect(start.seed).toBe(0);
    expect(start.cat).toEqual({ x: 4, y: 4 });
    expect(countWalls(start.blocked)).toBe(0);

    // Refuses to place a wall on the cat.
    expect(toggleForgeWall(start, 4, 4)).toBe(start);

    // Toggles a wall on and off.
    const withWall = toggleForgeWall(start, 2, 2);
    expect(withWall.blocked[toIndex(2, 2, 9)]).toBe(1);
    expect(withWall.initialBlocked[toIndex(2, 2, 9)]).toBe(1);
    expect(toggleForgeWall(withWall, 2, 2).blocked[toIndex(2, 2, 9)]).toBe(0);

    // Refuses to move cat to border; clears wall under destination.
    expect(moveForgeCat(withWall, 0, 2)).toBe(withWall);
    expect(moveForgeCat(withWall, 2, 0)).toBe(withWall);
    const moved = moveForgeCat(withWall, 2, 2);
    expect(moved.cat).toEqual({ x: 2, y: 2 });
    expect(moved.blocked[toIndex(2, 2, 9)]).toBe(0);

    // Resizing preserves overlapping walls and valid interior cat.
    const withExtra = toggleForgeWall(moved, 6, 6);
    const shrunk = resizeForgeBoard(withExtra, 7, 7);
    expect(shrunk.mode).toBe("forge");
    expect(shrunk.rows).toBe(7);
    expect(shrunk.cols).toBe(7);
    expect(shrunk.cat).toEqual({ x: 2, y: 2 });
    expect(shrunk.blocked[toIndex(6, 6, 7)]).toBe(1);

    // Moving cat out of shrunk bounds recenters it.
    const farCat = moveForgeCat(
      createForgeGame({ rows: 11, cols: 11, difficulty: "normal" }),
      9,
      9,
    );
    const resized = resizeForgeBoard(farCat, 7, 7);
    expect(resized.cat).toEqual({ x: 3, y: 3 });

    // Clear removes all walls while keeping cat.
    const cleared = clearForgeBoard(withExtra);
    expect(countWalls(cleared.blocked)).toBe(0);
    expect(cleared.cat).toEqual({ x: 2, y: 2 });
  });

  it("validates playability and rejects moves while in forge mode", () => {
    let forge = createForgeGame({ rows: 7, cols: 7, difficulty: "easy" });
    expect(isPlayableCustomBoard(forge)).toEqual({ playable: true, reason: "ok" });
    expect(playTurn(forge, 1, 1)).toBe(forge);

    // Surround cat at (3, 3) on odd row 3: neighbors are (2,3), (4,3), (3,2), (4,2), (3,4), (4,4).
    for (const [x, y] of [
      [2, 3],
      [4, 3],
      [3, 2],
      [4, 2],
      [3, 4],
      [4, 4],
    ]) {
      forge = toggleForgeWall(forge, x, y);
    }
    expect(isPlayableCustomBoard(forge)).toEqual({ playable: false, reason: "cat-trapped" });
    expect(playFromForge(forge)).toBe(forge);

    // Cat placed on border via snapshot is flagged.
    const borderForge = createForgeGame({
      rows: 7,
      cols: 7,
      difficulty: "easy",
      cat: { x: 0, y: 0 },
    });
    expect(isPlayableCustomBoard(borderForge)).toEqual({
      playable: false,
      reason: "cat-on-border",
    });
  });

  it("round-trips custom boards, empty walls token, and forge flag through URL search", () => {
    // 0-wall custom board in forge mode keeps f=1 for URL sync and omits f=1 for sharing.
    const emptyForge = createForgeGame({ rows: 9, cols: 9, difficulty: "normal" });
    const syncSearch = stateToSearch(emptyForge);
    expect(syncSearch.f).toBe(1);
    expect(syncSearch.w).toBe(EMPTY_WALLS_TOKEN);
    expect(syncSearch.s).toBeUndefined();

    const restoredForge = gameFromSearch(
      parseChatNoirSearchParams({ r: "9", d: "n", w: "A", f: "1" }),
    );
    expect(restoredForge.mode).toBe("forge");
    expect(countWalls(restoredForge.blocked)).toBe(0);

    const shareSearch = stateToSearch(emptyForge, { includeReplay: true });
    expect(shareSearch.f).toBeUndefined();
    expect(shareSearch.w).toBe(EMPTY_WALLS_TOKEN);
    const restoredShared = gameFromSearch(shareSearch);
    expect(restoredShared.mode).toBe("play");
    expect(restoredShared.seed).toBe(0);
    expect(countWalls(restoredShared.blocked)).toBe(0);

    // Custom walls + non-center cat round-trips cleanly.
    let custom = createForgeGame({ rows: 9, cols: 9, difficulty: "hard" });
    custom = toggleForgeWall(custom, 1, 1);
    custom = toggleForgeWall(custom, 5, 3);
    custom = moveForgeCat(custom, 2, 3);
    const playable = playFromForge(custom);
    const playSearch = stateToSearch(playable, { includeReplay: true });
    expect(playSearch.f).toBeUndefined();
    expect(playSearch.s).toBeUndefined();
    expect(playSearch.cat).toBe(toIndex(2, 3, 9));

    const roundTripped = gameFromSearch(playSearch);
    expect(roundTripped.mode).toBe("play");
    expect(roundTripped.cat).toEqual({ x: 2, y: 3 });
    expect(roundTripped.initialBlocked).toEqual(playable.initialBlocked);

    // Rejects invalid f param.
    expect(() => parseChatNoirSearch({ f: 2 })).toThrow();
    expect(() => parseChatNoirSearchParams({ f: "0" })).toThrow();

    // Retry via createChatNoirGameFromBlocked preserves non-centered custom cat.
    const retried = createChatNoirGameFromBlocked(
      roundTripped.rows,
      roundTripped.cols,
      roundTripped.difficulty,
      roundTripped.seed,
      roundTripped.initialBlocked,
      [],
      0,
      { x: 2, y: 3 },
    );
    expect(retried.cat).toEqual({ x: 2, y: 3 });
  });

  it("persists, validates, and formats saved custom boards in IndexedDB store", async () => {
    let forge = createForgeGame({ rows: 9, cols: 9, difficulty: "normal" });
    forge = toggleForgeWall(forge, 1, 2);
    forge = moveForgeCat(forge, 3, 3);

    const saved = buildSavedCustomBoardList(forge, "  My Trap  ", [], {
      now: 1000,
      id: "test-1",
    });
    expect(saved).not.toBeNull();
    expect(saved!.nextBoards[0]).toMatchObject({
      id: "test-1",
      name: "My Trap",
      rows: 9,
      cols: 9,
      difficulty: "normal",
      cat: toIndex(3, 3, 9),
      wallCount: 1,
      createdAt: 1000,
    });

    const store = createMemoryStore();
    await persistSavedCustomBoards(saved!.nextBoards, store);
    const loaded = await loadSavedCustomBoards(store);
    expect(loaded).toEqual(saved!.nextBoards);

    const playState = stateFromSavedCustomBoard(loaded[0], "play");
    expect(playState.mode).toBe("play");
    expect(playState.cat).toEqual({ x: 3, y: 3 });
    expect(playState.blocked[toIndex(1, 2, 9)]).toBe(1);

    const forgeState = stateFromSavedCustomBoard(loaded[0], "forge");
    expect(forgeState.mode).toBe("forge");
    expect(forgeState.cat).toEqual({ x: 3, y: 3 });

    // Unnamed board derives fallback display name dynamically.
    const unnamed = buildSavedCustomBoardList(forge, "   ", [], { now: 1000, id: "test-2" })!;
    expect(unnamed.nextBoards[0].name).toBe("");
    expect(savedCustomBoardDisplayName(unnamed.nextBoards[0], 0)).toBe("Custom 9×9 #1");

    // Strict validator rejects bad wallCount, border cat, or cat on wall.
    expect(() => parseSavedCustomBoard({ ...loaded[0], wallCount: 99 })).toThrow();
    expect(() => parseSavedCustomBoard({ ...loaded[0], cat: 0 })).toThrow();
    expect(() => parseSavedCustomBoard({ ...loaded[0], cat: toIndex(1, 2, 9) })).toThrow();
  });

  it("steps Auto-Trap to catch Neko on verified boards and returns null once finished", () => {
    let state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "normal", seed: 12345 });
    for (let turn = 0; turn < 60 && state.status === "playing"; turn++) {
      const step = stepAutoTrap(state);
      expect(step).not.toBeNull();
      state = step!.next;
    }
    expect(state.status).toBe("win");
    expect(stepAutoTrap(state)).toBeNull();
    expect(stepAutoTrap(createForgeGame({ rows: 9, cols: 9, difficulty: "normal" }))).toBeNull();
  });
});
