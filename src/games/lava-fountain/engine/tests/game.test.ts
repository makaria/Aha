import { describe, expect, it } from "vite-plus/test";
import {
  applyMoveIndices,
  CAMPAIGN_LEVELS,
  createCampaignGame,
  createDailyGame,
  createForgeGame,
  createGameFromSavedBoard,
  playFromForge,
  redoMove,
  resetSamePuzzle,
  resizeForgeBoard,
  seekStep,
  solveLightsOutGF2,
  toggleTotem,
  undoMove,
} from "../index";

describe("Lava Fountain game lifecycle", () => {
  it("supports undo, redo, reset, daily determinism, campaign levels, and forge", () => {
    const dailyA = createDailyGame("2026-12-10");
    const dailyB = createDailyGame("2026-12-10");
    expect(dailyA.initialBoard).toEqual(dailyB.initialBoard);
    expect(dailyA.parMoves).toBeGreaterThan(0);

    const afterMove = toggleTotem(dailyA, 12);
    expect(afterMove.moves).toHaveLength(1);
    expect(afterMove.status).toBe("playing");

    const undone = undoMove(afterMove);
    expect(undone.board).toEqual(dailyA.board);
    expect(undone.cursor).toBe(0);
    expect(undone.moves).toHaveLength(1);

    const redone = redoMove(undone);
    expect(redone.board).toEqual(afterMove.board);

    const reset = resetSamePuzzle(afterMove);
    expect(reset.board).toEqual(dailyA.initialBoard);
    expect(reset.status).toBe("ready");

    for (const level of CAMPAIGN_LEVELS) {
      const cg = createCampaignGame(level.id);
      const solved = solveLightsOutGF2(cg.board, cg.config);
      expect(solved.solvable).toBe(true);
    }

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

    const loadedSaved = createGameFromSavedBoard({
      id: "saved-1",
      name: "Test Saved",
      config: { rows: 4, cols: 4, topology: "cross", wrap: false },
      board: played.initialBoard,
      parMoves: 1,
      createdAt: 12345,
    });
    expect(loadedSaved.mode).toBe("random");
    expect(loadedSaved.parMoves).toBe(1);
    expect(loadedSaved.initialBoard).toEqual(played.initialBoard);

    // undoMove must be blocked once the puzzle is won, while seekStep can scrub freely
    const ember = createCampaignGame("spark-3x3");
    const wonEmber = toggleTotem(ember, 4, 1000);
    expect(wonEmber.status).toBe("won");
    expect(undoMove(wonEmber)).toBe(wonEmber);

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
