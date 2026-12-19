import { describe, expect, it } from "vite-plus/test";
import { EVEN_ROW_DX, EVEN_ROW_DY, ODD_ROW_DX, ODD_ROW_DY, SQRT3, hexToPixel } from "../../engine";
import {
  HOP_DIRS,
  HOP_SEQUENCE,
  RUN_CYCLES,
  RUN_SEQUENCE,
  dirOffset,
  escapeDirFor,
  frameTravel,
  hopCorrection,
  hopDirFromDelta,
  hopFrames,
  isAwayDir,
  phaseAt,
  spriteScale,
  totalFrames,
} from "./catAnimation";
import { eyePositions } from "./catDraw";
import { CAT_HOP_FRAMES, CAT_REST, CAT_TRAPPED, SWF_COL_PITCH, SWF_ROW_PITCH } from "./catFrames";

const SAMPLE_PITCH = { col: SQRT3 * 22 + 2.2, row: 1.5 * 22 + 2.2 * (SQRT3 / 2) };

describe("chat-noir catAnimation", () => {
  it("maps all 6 hex neighbor pixel deltas to the matching HopDir", () => {
    for (const [y, dxArr, dyArr] of [
      [4, EVEN_ROW_DX, EVEN_ROW_DY],
      [5, ODD_ROW_DX, ODD_ROW_DY],
    ] as const) {
      const from = hexToPixel(5, y, 22, 2.2);
      for (let d = 0; d < 6; d++) {
        const to = hexToPixel(5 + dxArr[d], y + dyArr[d], 22, 2.2);
        expect(hopDirFromDelta(to.cx - from.cx, to.cy - from.cy)).toBe(HOP_DIRS[d]);
      }
    }
  });

  it("extracts non-empty SWF silhouettes and mirrors eastward hops", () => {
    for (const frame of [CAT_REST, CAT_TRAPPED]) {
      expect(frame.fill.length).toBeGreaterThan(0);
      expect(frame.stroke.length).toBeGreaterThan(0);
    }

    expect(hopFrames("W")).toEqual({ frames: CAT_HOP_FRAMES.W, mirror: false });
    expect(hopFrames("E")).toEqual({ frames: CAT_HOP_FRAMES.W, mirror: true });
    expect(hopFrames("SW")).toEqual({ frames: CAT_HOP_FRAMES.SW, mirror: false });
    expect(hopFrames("SE")).toEqual({ frames: CAT_HOP_FRAMES.SW, mirror: true });
    expect(hopFrames("NW")).toEqual({ frames: CAT_HOP_FRAMES.NW, mirror: false });
    expect(hopFrames("NE")).toEqual({ frames: CAT_HOP_FRAMES.NW, mirror: true });
  });

  it("aligns hopCorrection and frameTravel at start and landing frames", () => {
    const k = spriteScale(SAMPLE_PITCH);
    expect(k).toBeCloseTo(SAMPLE_PITCH.col / SWF_COL_PITCH, 6);
    expect(frameTravel(0)).toBe(0);
    expect(frameTravel(5)).toBe(1);
    expect(frameTravel(6)).toBe(1);

    expect(isAwayDir("NW")).toBe(true);
    expect(isAwayDir("NE")).toBe(true);
    for (const dir of ["W", "E", "SW", "SE"] as const) {
      expect(isAwayDir(dir)).toBe(false);
    }

    for (const dir of HOP_DIRS) {
      const start = hopCorrection(dir, 0, SAMPLE_PITCH);
      expect(start.dx).toBeCloseTo(0, 6);
      expect(start.dy).toBeCloseTo(0, 6);
      const land = hopCorrection(dir, 5, SAMPLE_PITCH);
      const target = dirOffset(dir, SAMPLE_PITCH);

      if (isAwayDir(dir)) {
        const swfX = dir === "NW" ? -13 : 13;
        expect(land.dx).toBeCloseTo(target.dx - swfX * k, 6);
        expect(land.dy).toBeCloseTo(target.dy - -31 * k, 6);
        expect(land.dy).toBeGreaterThan(0);
        expect(hopCorrection(dir, 1, SAMPLE_PITCH).dy).toBeGreaterThan(0);
        expect(hopCorrection(dir, 3, SAMPLE_PITCH).dy).toBeLessThan(land.dy * frameTravel(3));
      } else {
        const unitY = dir === "E" || dir === "W" ? 0 : 1;
        expect(land.dx).toBeCloseTo(0, 6);
        expect(land.dy).toBeCloseTo(target.dy - unitY * SWF_ROW_PITCH * k, 6);
      }
    }
  });

  it("steps through hop frames and escape run cycles with fade-out", () => {
    expect(totalFrames(false)).toBe(HOP_SEQUENCE.length);
    expect(totalFrames(true)).toBe(HOP_SEQUENCE.length + RUN_CYCLES * RUN_SEQUENCE.length);

    expect(phaseAt(0, false)).toEqual({ kind: "hop", frameIdx: HOP_SEQUENCE[0] });
    expect(phaseAt(HOP_SEQUENCE.length - 1, false)).toEqual({
      kind: "hop",
      frameIdx: HOP_SEQUENCE[HOP_SEQUENCE.length - 1],
    });
    expect(phaseAt(HOP_SEQUENCE.length, false)).toEqual({ kind: "done" });

    const runStart = phaseAt(HOP_SEQUENCE.length, true);
    expect(runStart).toEqual({ kind: "run", cycle: 0, frameIdx: RUN_SEQUENCE[0], opacity: 1 });

    const runLast = phaseAt(totalFrames(true) - 1, true);
    expect(runLast.kind).toBe("run");
    if (runLast.kind === "run") {
      expect(runLast.cycle).toBe(RUN_CYCLES - 1);
      expect(runLast.opacity).toBeLessThan(1);
      expect(runLast.opacity).toBeGreaterThan(0);
    }

    expect(phaseAt(totalFrames(true), true)).toEqual({ kind: "done" });
  });

  it("picks outward escape directions along borders and corners", () => {
    expect(escapeDirFor({ x: 0, y: 5 }, 11, 11, null, true)).toBe("W");
    expect(escapeDirFor({ x: 10, y: 5 }, 11, 11, null, false)).toBe("E");
    expect(["NW", "NE"]).toContain(escapeDirFor({ x: 5, y: 0 }, 11, 11, null, true));
    expect(["SW", "SE"]).toContain(escapeDirFor({ x: 5, y: 10 }, 11, 11, null, false));
    expect(escapeDirFor({ x: 0, y: 0 }, 11, 11, "NW", true)).toBe("NW");
  });

  it("anchors two eyes on front head frames and one eye on side head frames", () => {
    expect(eyePositions(CAT_REST)).toHaveLength(2);
    expect(eyePositions(CAT_TRAPPED)).toHaveLength(2);
    expect(eyePositions(CAT_HOP_FRAMES.W[0])).toHaveLength(1);
  });
});
