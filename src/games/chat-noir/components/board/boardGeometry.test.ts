import { describe, expect, it } from "vite-plus/test";
import { createBoardGeometry } from "./boardGeometry";

describe("chat-noir boardGeometry", () => {
  it("registers and clears cell-center resolvers", () => {
    const geometry = createBoardGeometry();
    expect(geometry.resolveCellCenter(1, 2)).toBeNull();

    const unregister = geometry.setCellCenterResolver((col, row) => ({
      x: col * 10,
      y: row * 20,
    }));
    expect(geometry.resolveCellCenter(1, 2)).toEqual({ x: 10, y: 40 });

    unregister();
    expect(geometry.resolveCellCenter(1, 2)).toBeNull();
  });

  it("only clears the resolver it registered", () => {
    const geometry = createBoardGeometry();
    const first = geometry.setCellCenterResolver(() => ({ x: 1, y: 1 }));
    const second = geometry.setCellCenterResolver(() => ({ x: 2, y: 2 }));

    first();
    expect(geometry.resolveCellCenter(0, 0)).toEqual({ x: 2, y: 2 });
    second();
    expect(geometry.resolveCellCenter(0, 0)).toBeNull();
  });
});
