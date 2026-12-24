import type { HexCoord } from "./types";

export const SQRT3 = Math.sqrt(3);

// Odd-r offset layout where odd rows (y % 2 === 1) are shifted right by half a hex width.
export const EVEN_ROW_DX = [0, 1, 0, -1, -1, -1] as const;
export const EVEN_ROW_DY = [-1, 0, 1, 1, 0, -1] as const;
export const ODD_ROW_DX = [1, 1, 1, 0, -1, 0] as const;
export const ODD_ROW_DY = [-1, 0, 1, 1, 0, -1] as const;

export function toIndex(x: number, y: number, cols: number): number {
  return y * cols + x;
}

export function fromIndex(index: number, cols: number): HexCoord {
  return { x: index % cols, y: Math.floor(index / cols) };
}

export function isInBounds(x: number, y: number, rows: number, cols: number): boolean {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

export function isBorder(x: number, y: number, rows: number, cols: number): boolean {
  return x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
}

export function getNeighborIndices(index: number, rows: number, cols: number): number[] {
  const x = index % cols;
  const y = Math.floor(index / cols);
  const dxArr = (y & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
  const dyArr = (y & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;
  const result: number[] = [];

  for (let d = 0; d < 6; d++) {
    const nx = x + dxArr[d];
    const ny = y + dyArr[d];
    if (isInBounds(nx, ny, rows, cols)) {
      result.push(ny * cols + nx);
    }
  }

  return result;
}

/**
 * Exact hex-grid step distance between two odd-r offset coordinates.
 */
export function hexDistance(a: HexCoord, b: HexCoord): number {
  const aq = a.x - ((a.y - (a.y & 1)) >> 1);
  const ar = a.y;
  const bq = b.x - ((b.y - (b.y & 1)) >> 1);
  const br = b.y;
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

/** Exact hex-grid step distance between two flat cell indices on a `cols`-wide grid. */
export function hexIndexDistance(cols: number, a: number, b: number): number {
  const ar = Math.floor(a / cols);
  const ac = a - ar * cols;
  const br = Math.floor(b / cols);
  const bc = b - br * cols;
  const aq = ac - ((ar - (ar & 1)) >> 1);
  const bq = bc - ((br - (br & 1)) >> 1);
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

/**
 * Center position of pointy-top hex (x, y) in pixel coordinates.
 */
export function hexToPixel(
  x: number,
  y: number,
  radius: number,
  gap = 2,
): { cx: number; cy: number } {
  const stepX = SQRT3 * radius + gap;
  const stepY = 1.5 * radius + gap * (SQRT3 / 2);
  const offsetX = (y & 1) === 1 ? stepX * 0.5 : 0;
  return {
    cx: radius * (SQRT3 / 2) + x * stepX + offsetX,
    cy: radius + y * stepY,
  };
}

/**
 * Computes total SVG/Canvas bounding box for a pointy-top odd-r hex grid.
 */
export function hexBoardSize(
  rows: number,
  cols: number,
  radius: number,
  gap = 2,
): { width: number; height: number } {
  const stepX = SQRT3 * radius + gap;
  const stepY = 1.5 * radius + gap * (SQRT3 / 2);
  const width = cols * stepX + (rows > 1 ? stepX * 0.5 : 0) + gap;
  const height = radius * 2 + (rows - 1) * stepY + gap;
  return { width, height };
}

/**
 * Converts a pixel position on the board to the nearest in-bounds hex coordinate.
 */
export function pixelToHex(
  px: number,
  py: number,
  rows: number,
  cols: number,
  radius: number,
  gap = 2,
): HexCoord | null {
  const stepX = SQRT3 * radius + gap;
  const stepY = 1.5 * radius + gap * (SQRT3 / 2);
  const approxY = Math.round((py - radius) / stepY);

  let best: HexCoord | null = null;
  let bestDistSq = radius * radius;

  for (let y = approxY - 1; y <= approxY + 1; y++) {
    if (y < 0 || y >= rows) continue;
    const offsetX = (y & 1) === 1 ? stepX * 0.5 : 0;
    const approxX = Math.round((px - radius * (SQRT3 / 2) - offsetX) / stepX);
    for (let x = approxX - 1; x <= approxX + 1; x++) {
      if (x < 0 || x >= cols) continue;
      const { cx, cy } = hexToPixel(x, y, radius, gap);
      const dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = { x, y };
      }
    }
  }

  return best;
}

/**
 * Pointy-top hexagon SVG polygon points centered at (0, 0).
 */
export function hexPolygonPoints(radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(" ");
}
