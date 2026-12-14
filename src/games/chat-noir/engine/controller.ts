import type { ChatNoirState } from "./types";

/** Builds the aria-live announcement for a wall placement, so the phrasing lives in pure code. */
export function buildMoveAnnouncement(next: ChatNoirState, x: number, y: number): string {
  const placed = `Placed wall at row ${y + 1} column ${x + 1}.`;
  if (next.status === "win") {
    return `${placed} Neko is trapped! You won in ${next.cursor} moves.`;
  }
  if (next.status === "lose") {
    return `${placed} Neko escaped to row ${next.cat.y + 1} column ${next.cat.x + 1}.`;
  }
  return `${placed} Neko hopped to row ${next.cat.y + 1} column ${next.cat.x + 1}.`;
}
