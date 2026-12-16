import { computeEscapeField } from "./ai";
import { toIndex } from "./hex";
import type { ChatNoirState, EscapeField, HexCoord } from "./types";

export function describeHexCellName(index: number, cols: number): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return `Row ${row} Column ${col}`;
}

/** Spoken direction word for a hex hop delta (screen rows increase downward). */
export function describeHexDirection(before: HexCoord, after: HexCoord): string {
  const dx = after.x - before.x;
  const dy = after.y - before.y;
  if (dx === 0 && dy === 0) return "in place";
  const vertical = dy < 0 ? "up" : dy > 0 ? "down" : "";
  const horizontal = dx < 0 ? "left" : dx > 0 ? "right" : "";
  if (vertical && horizontal) return `${vertical}-${horizontal}`;
  return vertical || horizontal;
}

function describeEdgeDistance(dist: number): string {
  return Number.isFinite(dist) ? `${dist} steps from edge` : "enclosed";
}

/**
 * Neutral readback of the visible board: dimensions, cat location and edge distance, wall list,
 * and a row-by-row map of each hex's steps to the nearest edge. No solver/hint information.
 */
export function summarizeHexBoard(state: ChatNoirState, field?: EscapeField): string {
  const { rows, cols, cat, blocked, difficulty } = state;
  const escapeField = field ?? computeEscapeField(rows, cols, blocked);
  const catIdx = toIndex(cat.x, cat.y, cols);
  const catDist = escapeField.dist[catIdx];
  const walls: string[] = [];
  for (let i = 0; i < blocked.length; i++) {
    if (blocked[i] === 1) walls.push(describeHexCellName(i, cols));
  }
  const parts: string[] = [
    `Chat Noir ${rows} by ${cols} hexagonal board, ${difficulty} difficulty.`,
    "Row 1 is the top row, Column 1 is the leftmost column; odd rows are offset by half a hex.",
    `Neko the cat is at ${describeHexCellName(catIdx, cols)}, ${describeEdgeDistance(catDist)}.`,
    walls.length > 0 ? `${walls.length} walls: ${walls.join(", ")}.` : "No walls placed yet.",
    "Each row below lists steps from edge for open hexes, or wall, or cat.",
  ];
  for (let y = 0; y < rows; y++) {
    const cells: string[] = [];
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (idx === catIdx) cells.push("cat");
      else if (blocked[idx] === 1) cells.push("wall");
      else {
        const d = escapeField.dist[idx];
        cells.push(Number.isFinite(d) ? String(d) : "enclosed");
      }
    }
    parts.push(`Row ${y + 1}: ${cells.join(", ")}.`);
  }
  return parts.join(" ");
}
