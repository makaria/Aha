import { EVEN_ROW_DX, EVEN_ROW_DY, ODD_ROW_DX, ODD_ROW_DY, isInBounds } from "../../engine/hex";
import type { HexCoord } from "../../engine";
import {
  CAT_HOP_FRAMES,
  SWF_COL_PITCH,
  SWF_FPS,
  SWF_ROW_PITCH,
  type CatFrame,
  type NativeHopDir,
} from "./catFrames";

/** Six hex neighbours in odd-r layout, in the same order as `EVEN_ROW_DX` / `ODD_ROW_DX`. */
export const HOP_DIRS = ["NE", "E", "SE", "SW", "W", "NW"] as const;
export type HopDir = (typeof HOP_DIRS)[number];

export const FRAME_MS = 1000 / SWF_FPS;

/**
 * Hop timeline in SWF frames (24 fps), matching the original movie: turn toward the target,
 * crouch, launch, hold mid-air for two frames, then land and hold for two frames.
 */
export const HOP_SEQUENCE = [0, 1, 2, 3, 3, 5, 5] as const;
/** The escape run loops the hop without the turn frame, like the movie's `cat_move` loop. */
export const RUN_SEQUENCE = [1, 2, 3, 3, 5, 5] as const;
export const RUN_CYCLES = 3;

/** How far along the hop each sprite frame is (0 = start cell, 1 = target cell). */
const FRAME_TRAVEL = [0, 0.1, 0.45, 0.85, 0.85, 1, 1] as const;

export function frameTravel(frameIdx: number): number {
  return FRAME_TRAVEL[frameIdx] ?? 1;
}

const NATIVE: Record<HopDir, { native: NativeHopDir; mirror: boolean }> = {
  W: { native: "W", mirror: false },
  E: { native: "W", mirror: true },
  SW: { native: "SW", mirror: false },
  SE: { native: "SW", mirror: true },
  NW: { native: "NW", mirror: false },
  NE: { native: "NW", mirror: true },
};

/** Unit hop offsets measured in grid pitches (columns, rows). */
const DIR_UNIT: Record<HopDir, { x: number; y: number }> = {
  E: { x: 1, y: 0 },
  W: { x: -1, y: 0 },
  NE: { x: 0.5, y: -1 },
  NW: { x: -0.5, y: -1 },
  SE: { x: 0.5, y: 1 },
  SW: { x: -0.5, y: 1 },
};

export function hopDirFromDelta(dx: number, dy: number): HopDir {
  if (Math.abs(dy) < 1) return dx < 0 ? "W" : "E";
  if (dy < 0) return dx < 0 ? "NW" : "NE";
  return dx < 0 ? "SW" : "SE";
}

export function isLeftward(dir: HopDir): boolean {
  return dir === "W" || dir === "NW" || dir === "SW";
}

export function hopFrames(dir: HopDir): { frames: readonly CatFrame[]; mirror: boolean } {
  const { native, mirror } = NATIVE[dir];
  return { frames: CAT_HOP_FRAMES[native], mirror };
}

export interface GridPitch {
  /** Board pixels between neighbouring columns. */
  col: number;
  /** Board pixels between neighbouring rows. */
  row: number;
}

/** Uniform sprite scale so the SWF column pitch (34px) matches the board's column pitch. */
export function spriteScale(pitch: GridPitch): number {
  return pitch.col / SWF_COL_PITCH;
}

export function dirOffset(dir: HopDir, pitch: GridPitch): { dx: number; dy: number } {
  const u = DIR_UNIT[dir];
  return { dx: u.x * pitch.col, dy: u.y * pitch.row };
}

/**
 * The SWF grid is squatter (34×26) than a regular hex grid, so scaling the sprite to the column
 * pitch leaves a small vertical shortfall. Spread that shortfall over the hop so the cat lands
 * exactly on the board's target cell.
 */
export function hopCorrection(
  dir: HopDir,
  frameIdx: number,
  pitch: GridPitch,
): { dx: number; dy: number } {
  const k = spriteScale(pitch);
  const u = DIR_UNIT[dir];
  const t = FRAME_TRAVEL[frameIdx] ?? 1;
  const target = dirOffset(dir, pitch);
  return {
    dx: (target.dx - u.x * SWF_COL_PITCH * k) * t,
    dy: (target.dy - u.y * SWF_ROW_PITCH * k) * t,
  };
}

export type CatPhase =
  | { kind: "hop"; frameIdx: number }
  | { kind: "run"; cycle: number; frameIdx: number; opacity: number }
  | { kind: "done" };

/** Maps elapsed SWF frames to what the sprite should show. */
export function phaseAt(elapsedFrames: number, escaping: boolean): CatPhase {
  if (elapsedFrames < HOP_SEQUENCE.length) {
    return { kind: "hop", frameIdx: HOP_SEQUENCE[elapsedFrames] };
  }
  if (!escaping) return { kind: "done" };
  const m = elapsedFrames - HOP_SEQUENCE.length;
  const cycle = Math.floor(m / RUN_SEQUENCE.length);
  if (cycle >= RUN_CYCLES) return { kind: "done" };
  const total = RUN_CYCLES * RUN_SEQUENCE.length;
  const fadeStart = RUN_SEQUENCE.length;
  const opacity = m < fadeStart ? 1 : Math.max(0, 1 - (m - fadeStart) / (total - fadeStart));
  return { kind: "run", cycle, frameIdx: RUN_SEQUENCE[m % RUN_SEQUENCE.length], opacity };
}

export function totalFrames(escaping: boolean): number {
  return HOP_SEQUENCE.length + (escaping ? RUN_CYCLES * RUN_SEQUENCE.length : 0);
}

/**
 * Direction for the cat's victory run off the board: keep the last hop direction when it already
 * points off-grid, otherwise pick an off-grid neighbour, favouring the side the cat is facing.
 */
export function escapeDirFor(
  cat: HexCoord,
  rows: number,
  cols: number,
  lastHop: HopDir | null,
  facingLeft: boolean,
): HopDir {
  const odd = (cat.y & 1) === 1;
  const dxArr = odd ? ODD_ROW_DX : EVEN_ROW_DX;
  const dyArr = odd ? ODD_ROW_DY : EVEN_ROW_DY;
  const outward = HOP_DIRS.filter(
    (_, d) => !isInBounds(cat.x + dxArr[d], cat.y + dyArr[d], rows, cols),
  );
  if (lastHop && outward.includes(lastHop)) return lastHop;
  if (outward.length === 0) return lastHop ?? (facingLeft ? "W" : "E");
  const sameSide = outward.filter((dir) => isLeftward(dir) === facingLeft);
  const pool = sameSide.length > 0 ? sameSide : outward;
  // Prefer the straight W/E run over diagonals when available: it reads best as "running away".
  return pool.find((dir) => dir === "W" || dir === "E") ?? pool[0];
}
