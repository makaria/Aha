import { describe, expect, it } from "vite-plus/test";
import {
  applyMoveIndices,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  playFromForge,
  resetSamePuzzle,
  resizeForgeBoard,
  seekStep,
  toggleTotem,
} from "../index";

describe("Lava Fountain game lifecycle", () => {
  it("supports reset, replay seek, forge resizing, and move branching", () => {
    const dailyA = createDailyGame("2026-12-10");

    const afterMove = toggleTotem(dailyA, 12);
    expect(afterMove.moves).toHaveLength(1);
    expect(afterMove.status).toBe("playing");

    const reset = resetSamePuzzle(afterMove);
    expect(reset.board).toEqual(dailyA.initialBoard);
    expect(reset.status).toBe("ready");

    let forge = createForgeGame({ rows: 4, cols: 4, topology: "cross", wrap: false });
    forge = toggleTotem(forge, 0);
    forge = toggleTotem(forge, 1);
    forge = toggleTotem(forge, 4);
    expect(forge.parMoves).toBeNull();
    const played = playFromForge(forge);
    expect(played.mode).toBe("random");
    expect(played.parMoves).toBe(1);

    // Resizing Forge board preserves overlapping cells and keeps mode === "forge"
    const expanded = resizeForgeBoard(forge, { rows: 5, cols: 5, topology: "cross", wrap: false });
    expect(expanded.mode).toBe("forge");
    expect(expanded.board).toHaveLength(25);
    expect(expanded.board[0]).toBe(1);
    expect(expanded.board[1]).toBe(1);
    expect(expanded.board[5]).toBe(1);

    const shrunk = resizeForgeBoard(expanded, { rows: 3, cols: 3, topology: "cross", wrap: false });
    expect(shrunk.mode).toBe("forge");
    expect(shrunk.board).toHaveLength(9);
    expect(shrunk.board[0]).toBe(1);
    expect(shrunk.board[1]).toBe(1);
    expect(shrunk.board[3]).toBe(1);

    // seekStep can scrub freely even after win
    const ember = createCampaignGame("spark-3x3");
    const wonEmber = toggleTotem(ember, 4, 1000);
    expect(wonEmber.status).toBe("won");

    const scrubbedZero = seekStep(wonEmber, 0);
    expect(scrubbedZero.cursor).toBe(0);
    expect(scrubbedZero.status).toBe("ready");
    expect(scrubbedZero.board).toEqual(ember.initialBoard);
    expect(scrubbedZero.elapsedMs).toBe(wonEmber.elapsedMs);

    const scrubbedBack = seekStep(scrubbedZero, 1);
    expect(scrubbedBack.cursor).toBe(1);
    expect(scrubbedBack.status).toBe("won");
    expect(scrubbedBack.elapsedMs).toBe(wonEmber.elapsedMs);

    // Branching via toggleTotem when cursor < moves.length truncates future moves
    const branched = toggleTotem(scrubbedZero, 0);
    expect(branched.cursor).toBe(1);
    expect(branched.moves.map((m) => m.index)).toEqual([0]);

    // applyMoveIndices replays moves and sets elapsedMs if solved
    const replayed = applyMoveIndices(ember, [4], { cursor: 0, elapsedMs: 2500 });
    expect(replayed.cursor).toBe(0);
    expect(replayed.moves).toHaveLength(1);
    expect(replayed.elapsedMs).toBe(2500);
    expect(seekStep(replayed, 1).status).toBe("won");
  });
});
