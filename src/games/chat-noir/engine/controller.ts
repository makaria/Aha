import { computeEscapeField } from "./ai";
import { toIndex } from "./hex";
import type { ChatNoirState } from "./types";

/** Spoken direction word for a hex hop delta. */
function directionWord(dx: number, dy: number): string {
  if (dx === 0 && dy === 0) return "";
  const vertical = dy < 0 ? "up" : dy > 0 ? "down" : "";
  const horizontal = dx < 0 ? "left" : dx > 0 ? "right" : "";
  if (vertical && horizontal) return `${vertical}-${horizontal}`;
  return vertical || horizontal;
}

/** Builds the aria-live announcement for a wall placement, so the phrasing lives in pure code. */
export function buildMoveAnnouncement(next: ChatNoirState, x: number, y: number): string {
  const placed = `Placed wall at row ${y + 1} column ${x + 1}.`;
  if (next.status === "win") {
    return `${placed} Neko is trapped! You won in ${next.cursor} moves.`;
  }
  const lastEntry = next.cursor > 0 ? next.history[next.cursor - 1] : undefined;
  if (next.status === "lose") {
    return `${placed} Neko escaped to row ${next.cat.y + 1} column ${next.cat.x + 1}.`;
  }
  const dist = computeEscapeField(next.rows, next.cols, next.blocked).dist[
    toIndex(next.cat.x, next.cat.y, next.cols)
  ];
  const dir = lastEntry
    ? directionWord(next.cat.x - lastEntry.catBefore.x, next.cat.y - lastEntry.catBefore.y)
    : "";
  const dirPart = dir ? ` ${dir}` : "";
  const distPart = Number.isFinite(dist) ? `, ${dist} steps from edge` : ", enclosed";
  return `${placed} Neko hopped${dirPart} to row ${next.cat.y + 1} column ${next.cat.x + 1}${distPart}.`;
}
