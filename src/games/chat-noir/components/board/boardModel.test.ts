import { describe, expect, it } from "vite-plus/test";
import { heatmapFill, resolveCellStyle, shouldUseCanvas } from "./boardModel";

describe("chat-noir boardModel", () => {
  it("applies mobile and desktop Canvas cutoff thresholds", () => {
    expect(shouldUseCanvas(11, 11, false)).toBe(false);
    expect(shouldUseCanvas(20, 20, false)).toBe(false);
    expect(shouldUseCanvas(21, 21, false)).toBe(true);

    expect(shouldUseCanvas(13, 13, true)).toBe(false);
    expect(shouldUseCanvas(14, 14, true)).toBe(true);
  });

  it("resolves cell style priority consistently", () => {
    const base = {
      idx: 5,
      isBlocked: false,
      isCat: false,
      isLastMove: false,
      isPath: false,
      showHeatmap: false,
      status: "playing" as const,
      dist: 3,
      maxDist: 5,
    };

    expect(resolveCellStyle(base)).toEqual({ fill: "#bef264", stroke: "#84cc16" });
    expect(resolveCellStyle({ ...base, isBlocked: true, isLastMove: true })).toEqual({
      fill: "#334155",
      stroke: "#f59e0b",
    });
    expect(resolveCellStyle({ ...base, isCat: true, status: "win" })).toEqual({
      fill: "#bbf7d0",
      stroke: "#16a34a",
    });
    expect(resolveCellStyle({ ...base, isHint: true })).toEqual({
      fill: "#ede9fe",
      stroke: "#7c3aed",
    });
    expect(resolveCellStyle({ ...base, isPath: true })).toEqual({
      fill: "#ffffff",
      stroke: "#0284c7",
    });
    expect(resolveCellStyle({ ...base, showHeatmap: true }).fill).toBe(heatmapFill(3, 5));
    expect(heatmapFill(Number.POSITIVE_INFINITY, 5)).toBe("#e2e8f0");

    // Dark mode palette checks
    expect(resolveCellStyle({ ...base, isDark: true })).toEqual({
      fill: "#3f6212",
      stroke: "#65a30d",
    });
    expect(resolveCellStyle({ ...base, isCat: true, isDark: true })).toEqual({
      fill: "#eab308",
      stroke: "#fde047",
    });
    expect(heatmapFill(Number.POSITIVE_INFINITY, 5, true)).toBe("#1e293b");
  });
});
