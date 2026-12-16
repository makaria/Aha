import { describe, expect, it } from "vite-plus/test";
import {
  buildMoveAnnouncement,
  createChatNoirGame,
  describeHexCellName,
  describeHexDirection,
  playTurn,
  summarizeHexBoard,
  toIndex,
} from "../index";

describe("chat noir a11y helpers", () => {
  it("formats 1-based coordinates", () => {
    expect(describeHexCellName(0, 7)).toBe("Row 1 Column 1");
    expect(describeHexCellName(15, 7)).toBe("Row 3 Column 2");
  });

  it("names hex hop directions", () => {
    expect(describeHexDirection({ x: 3, y: 3 }, { x: 3, y: 2 })).toBe("up");
    expect(describeHexDirection({ x: 3, y: 3 }, { x: 4, y: 4 })).toBe("down-right");
    expect(describeHexDirection({ x: 3, y: 3 }, { x: 2, y: 3 })).toBe("left");
    expect(describeHexDirection({ x: 3, y: 3 }, { x: 3, y: 3 })).toBe("in place");
  });

  it("summarizes neutral board state with cat, walls, and edge distances", () => {
    const state = createChatNoirGame({ rows: 7, cols: 7, difficulty: "normal", seed: 1 });
    const summary = summarizeHexBoard(state);
    expect(summary).toContain("Chat Noir 7 by 7 hexagonal board");
    expect(summary).toContain(
      `Neko the cat is at ${describeHexCellName(toIndex(state.cat.x, state.cat.y, 7), 7)}`,
    );
    expect(summary).toContain("Row 1:");
    expect(summary).not.toMatch(/hint|recommend|what-if/i);
  });

  it("announces wall placement, cat hop direction, and distance from edge", () => {
    const state = createChatNoirGame({ rows: 7, cols: 7, difficulty: "normal", seed: 7 });
    let played = false;
    for (let y = 0; y < 7 && !played; y++) {
      for (let x = 0; x < 7 && !played; x++) {
        const idx = toIndex(x, y, 7);
        if (idx === toIndex(state.cat.x, state.cat.y, 7) || state.blocked[idx] === 1) continue;
        const next = playTurn(state, x, y);
        if (next === state) continue;
        const msg = buildMoveAnnouncement(next, x, y);
        expect(msg).toContain(`Placed wall at row ${y + 1} column ${x + 1}.`);
        if (next.status === "playing") {
          expect(msg).toMatch(/Neko hopped/);
          expect(msg).toMatch(/steps from edge|enclosed/);
        }
        played = true;
      }
    }
    expect(played).toBe(true);
  });
});
