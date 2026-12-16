import type { MineSweeperActionKind, MineSweeperState } from "./types";

const MAX_LISTED_REVEALS = 12;

/** Human-readable 1-based coordinate for a cell index, e.g. "Row 3 Column 5". */
export function describeMineCellName(index: number, cols: number): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return `Row ${row} Column ${col}`;
}

function describeRevealedCell(state: MineSweeperState, index: number): string {
  if (state.mines[index] === 1) return "mine";
  const count = state.counts[index];
  if (count === 0) return "empty";
  return `${count} adjacent mine${count === 1 ? "" : "s"}`;
}

/**
 * Neutral readback of the visible board state (no solver deductions): a header line followed by
 * one line per row, e.g. "Row 1: hidden, flagged, 2 adjacent mines, empty".
 */
export function summarizeMineBoard(state: MineSweeperState): string {
  const { rows, cols, revealed, flagged, counts, mines } = state;
  const minesLeft = state.minesCount - state.flaggedCount;
  const parts: string[] = [
    `Mine Sweeper ${cols} by ${rows} board, ${state.minesCount} mines, ${minesLeft} flags remaining.`,
  ];
  parts.push("Row 1 is the top row, Column 1 is the leftmost column.");
  for (let y = 0; y < rows; y++) {
    const cells: string[] = [];
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (revealed[idx] === 1) {
        if (mines[idx] === 1) cells.push("mine");
        else cells.push(counts[idx] === 0 ? "empty" : `${counts[idx]} adjacent mines`);
      } else if (flagged[idx] === 1) {
        cells.push("flagged");
      } else {
        cells.push("hidden");
      }
    }
    parts.push(`Row ${y + 1}: ${cells.join(", ")}.`);
  }
  return parts.join(" ");
}

/**
 * Concise per-action consequence announcement: what changed, where, and the resulting counter.
 * Only reports observable board state (never solver deductions).
 */
export function buildMineActionAnnouncement(
  prev: MineSweeperState,
  next: MineSweeperState,
  idx: number,
  kind: MineSweeperActionKind,
): string {
  const cols = next.cols;
  const cellName = describeMineCellName(idx, cols);

  if (kind === "flag" || kind === "unflag") {
    const minesLeft = next.minesCount - next.flaggedCount;
    return `${kind === "flag" ? "Flagged" : "Unflagged"} ${cellName}. ${minesLeft} mines remaining.`;
  }

  if (next.status === "lose") {
    const exploded = next.explodedIdx >= 0 ? next.explodedIdx : idx;
    const prefix = `${describeMineCellName(exploded, cols)} was a mine.`;
    const diagnosis = next.lossDiagnosis?.summary ?? "Mine detonated.";
    return `${prefix} ${diagnosis}`;
  }

  const newlyRevealed: number[] = [];
  for (let i = 0; i < next.revealed.length; i++) {
    if (next.revealed[i] === 1 && prev.revealed[i] === 0) newlyRevealed.push(i);
  }
  if (newlyRevealed.length === 0) return "";
  if (newlyRevealed.length === 1 && kind === "reveal") {
    return `${cellName} shows ${describeRevealedCell(next, newlyRevealed[0])}.`;
  }

  const prefix = kind === "chord" ? `Chorded ${cellName}. ` : "";
  if (newlyRevealed.length === 1) {
    const only = newlyRevealed[0];
    return `${prefix}Revealed 1 cell: ${describeMineCellName(only, cols)} shows ${describeRevealedCell(next, only)}.`;
  }

  const numbered = newlyRevealed.filter((i) => next.mines[i] === 0 && next.counts[i] > 0);
  const listed = numbered
    .slice(0, MAX_LISTED_REVEALS)
    .map((i) => `${describeMineCellName(i, cols)} shows ${next.counts[i]}`);
  const remaining = numbered.length - listed.length;
  const details =
    listed.length > 0
      ? ` ${listed.join("; ")}${remaining > 0 ? `; and ${remaining} more numbered cells, press D to describe the board` : ""}.`
      : "";
  return `${prefix}Revealed ${newlyRevealed.length} cells.${details}`;
}

/** Plain-text win sentence shared with the game-over banner live region. */
export function buildMineWinAnnouncement(state: MineSweeperState): string {
  const seconds = (state.elapsedMs / 1000).toFixed(2);
  return `Board cleared in ${seconds} seconds.`;
}
