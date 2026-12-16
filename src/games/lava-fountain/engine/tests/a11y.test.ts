import { describe, expect, it } from "vite-plus/test";
import {
  buildTotemPressAnnouncement,
  createForgeGame,
  describeTotemCellName,
  describeTotemFootprint,
  describeTotemHintSolution,
  summarizeTotemBoard,
  toggleTotem,
  type LavaFountainState,
} from "../index";

const CONFIG = { rows: 3, cols: 3, topology: "cross" as const, wrap: false };

function playState(board: number[], config = CONFIG): LavaFountainState {
  const forge = createForgeGame(config, board);
  return {
    ...forge,
    mode: "random",
    seed: 1,
    status: board.every((cell) => cell === 0) ? "ready" : "playing",
  };
}

describe("lava fountain a11y helpers", () => {
  it("formats 1-based coordinates", () => {
    expect(describeTotemCellName(0, 5)).toBe("Row 1 Column 1");
    expect(describeTotemCellName(12, 5)).toBe("Row 3 Column 3");
  });

  it("summarizes neutral board state row by row", () => {
    const state = playState([1, 0, 1, 0, 0, 0, 0, 0, 1]);
    const summary = summarizeTotemBoard(state);
    expect(summary).toContain("Lava Fountain 3 by 3 board");
    expect(summary).toContain("3 fire totems, 6 water totems.");
    expect(summary).toContain("Row 1: fire, water, fire.");
    expect(summary).toContain("Row 3: water, water, fire.");
    expect(summary).not.toMatch(/recommended|optimal|parity/i);
  });

  it("announces the pressed cell, toggled neighbours, and remaining count", () => {
    const prev = playState([1, 1, 0, 0, 0, 0, 0, 0, 0]);
    const next = toggleTotem(prev, 0);
    const msg = buildTotemPressAnnouncement(prev, next, 0);
    expect(msg).toContain("Pressed Row 1 Column 1.");
    expect(msg).toContain("Toggled 3 totems:");
    expect(msg).toContain("Row 1 Column 1 now water");
    expect(msg).toContain("Row 1 Column 2 now water");
    expect(msg).toContain("Row 2 Column 1 now fire");
    expect(msg).toContain("1 fire totem remaining.");
  });

  it("announces the win when all totems are calmed", () => {
    const prev = playState([1, 1, 0, 1, 0, 0, 0, 0, 0]);
    const next = toggleTotem(prev, 0);
    expect(next.status).toBe("won");
    const msg = buildTotemPressAnnouncement(prev, next, 0);
    expect(msg).toContain("All totems calmed in 1 moves!");
  });

  it("describes footprints per topology and wrap", () => {
    expect(describeTotemFootprint(4, CONFIG)).toBe(
      "Row 2 Column 2 toggles 5 totems: Row 2 Column 2, Row 1 Column 2, Row 3 Column 2, Row 2 Column 1, Row 2 Column 3.",
    );
    const wrapped = { ...CONFIG, wrap: true };
    expect(describeTotemFootprint(0, wrapped)).toContain("toggles 5 totems");
    expect(describeTotemFootprint(0, wrapped)).toContain("Row 3 Column 1");
  });

  it("describes optimal hint press coordinates", () => {
    expect(describeTotemHintSolution([1, 0, 1, 0], 2)).toBe(
      "Optimal hint: press Row 1 Column 1, Row 2 Column 1.",
    );
    expect(describeTotemHintSolution([0, 0, 0, 0], 2)).toContain("already calm");
  });
});
