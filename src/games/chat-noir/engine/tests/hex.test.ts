import { describe, expect, it } from "vite-plus/test";
import {
  fromIndex,
  getNeighborIndices,
  hexDistance,
  hexToPixel,
  pixelToHex,
  toIndex,
} from "../index";

describe("chat-noir hex math", () => {
  it("computes symmetric hex distances and pixel round-trips", () => {
    expect(hexDistance({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(0);
    for (const nIdx of getNeighborIndices(toIndex(5, 5, 11), 11, 11)) {
      expect(hexDistance({ x: 5, y: 5 }, fromIndex(nIdx, 11))).toBe(1);
    }

    const { cx, cy } = hexToPixel(4, 7, 20, 2);
    expect(pixelToHex(cx, cy, 11, 11, 20, 2)).toEqual({ x: 4, y: 7 });
  });
});
