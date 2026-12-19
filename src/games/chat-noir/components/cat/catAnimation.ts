import { EVEN_ROW_DX, EVEN_ROW_DY, ODD_ROW_DX, ODD_ROW_DY, isInBounds } from "../../engine/hex";
import { hexToPixel, type HexCoord } from "../../engine";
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

/** Active hop payload consumed by the SVG cat sprite. */
export interface CatHop {
  /** Changes on every fresh forward move so the hop replays. */
  key: string;
  dir: HopDir;
  fromCx: number;
  fromCy: number;
}

/** Minimal history entry shape needed to resolve cat facing / hop direction. */
export interface CatHistoryStep {
  readonly catBefore: HexCoord;
  readonly catAfter: HexCoord | null;
}

export interface CatFacing {
  readonly lastHopDir: HopDir | null;
  readonly facingLeft: boolean;
}

/** Resolves the board-space hop direction between two adjacent cat cells. */
export function hopDirBetween(from: HexCoord, to: HexCoord, radius: number, gap: number): HopDir {
  const fromPx = hexToPixel(from.x, from.y, radius, gap);
  const toPx = hexToPixel(to.x, to.y, radius, gap);
  return hopDirFromDelta(toPx.cx - fromPx.cx, toPx.cy - fromPx.cy);
}

/** Finds the cat's most recent hop direction and facing from the move history. */
export function resolveCatFacing(
  history: readonly CatHistoryStep[],
  cursor: number,
  radius: number,
  gap: number,
): CatFacing {
  for (let i = Math.min(cursor, history.length) - 1; i >= 0; i--) {
    const entry = history[i];
    if (entry?.catAfter) {
      const dir = hopDirBetween(entry.catBefore, entry.catAfter, radius, gap);
      return { lastHopDir: dir, facingLeft: isLeftward(dir) };
    }
  }
  return { lastHopDir: null, facingLeft: true };
}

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

/** Whether the cat jumps away from the viewer (back of head faces camera). */
export function isAwayDir(dir: HopDir): boolean {
  return dir === "NW" || dir === "NE";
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
 * Native SWF landing travel (in SWF px) for each sprite's final hop frame (`f5`/`f6`).
 * Note: the SWF `NW` sprite travels `(-13, -31)` rather than `(-17, -26)`, so calibrating
 * against its true landing offset prevents upward overshoot and snap-back onto `CAT_REST`.
 */
const NATIVE_SWF_TRAVEL: Record<NativeHopDir, { x: number; y: number }> = {
  W: { x: -SWF_COL_PITCH, y: 0 },
  SW: { x: -0.5 * SWF_COL_PITCH, y: SWF_ROW_PITCH },
  NW: { x: -13, y: -31 },
};

/** Subtle crouch-coil (f1) and mid-air apex lift (f3/f4) in SWF px for away-facing hops. */
const AWAY_ARC_DY = [0, 2.5, 0, -2.5, -2.5, 0, 0] as const;

/**
 * The SWF grid is squatter (34×26) than a regular hex grid, so scaling the sprite to the column
 * pitch leaves a small travel difference. Spread that difference over the hop so the cat lands
 * cleanly on the board's target cell without snapping onto `CAT_REST`.
 */
export function hopCorrection(
  dir: HopDir,
  frameIdx: number,
  pitch: GridPitch,
): { dx: number; dy: number } {
  const { native, mirror } = NATIVE[dir];
  const k = spriteScale(pitch);
  const t = FRAME_TRAVEL[frameIdx] ?? 1;
  const target = dirOffset(dir, pitch);
  const swfTravel = NATIVE_SWF_TRAVEL[native];
  const swfX = mirror ? -swfTravel.x : swfTravel.x;
  const swfY = swfTravel.y;
  const arcDy = isAwayDir(dir) ? (AWAY_ARC_DY[frameIdx] ?? 0) * k : 0;
  return {
    dx: (target.dx - swfX * k) * t,
    dy: (target.dy - swfY * k) * t + arcDy,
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
