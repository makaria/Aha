import { describe, expect, it } from "vite-plus/test";
import { getGridNavTarget } from "./rovingGrid";

describe("getGridNavTarget", () => {
  it("moves within a 3x3 grid and clamps at edges", () => {
    expect(getGridNavTarget("ArrowRight", 0, 3, 3)).toBe(1);
    expect(getGridNavTarget("ArrowRight", 2, 3, 3)).toBe(2);
    expect(getGridNavTarget("ArrowLeft", 0, 3, 3)).toBe(0);
    expect(getGridNavTarget("ArrowDown", 1, 3, 3)).toBe(4);
    expect(getGridNavTarget("ArrowDown", 7, 3, 3)).toBe(7);
    expect(getGridNavTarget("ArrowUp", 0, 3, 3)).toBe(0);
  });

  it("wraps at edges when requested", () => {
    expect(getGridNavTarget("ArrowRight", 2, 3, 3, { wrap: true })).toBe(0);
    expect(getGridNavTarget("ArrowLeft", 0, 3, 3, { wrap: true })).toBe(2);
    expect(getGridNavTarget("ArrowDown", 7, 3, 3, { wrap: true })).toBe(1);
    expect(getGridNavTarget("ArrowUp", 1, 3, 3, { wrap: true })).toBe(7);
  });

  it("handles Home/End per row and ctrl variants", () => {
    expect(getGridNavTarget("Home", 4, 3, 3)).toBe(3);
    expect(getGridNavTarget("End", 4, 3, 3)).toBe(5);
    expect(getGridNavTarget("Home", 4, 3, 3, { ctrlKey: true })).toBe(0);
    expect(getGridNavTarget("End", 4, 3, 3, { ctrlKey: true })).toBe(8);
  });

  it("pages by rows and ignores unknown keys", () => {
    expect(getGridNavTarget("PageDown", 1, 10, 3)).toBe(16);
    expect(getGridNavTarget("PageUp", 16, 10, 3)).toBe(1);
    expect(getGridNavTarget("PageDown", 1, 10, 3, { pageRows: 2 })).toBe(7);
    expect(getGridNavTarget("Enter", 1, 3, 3)).toBeNull();
  });
});
