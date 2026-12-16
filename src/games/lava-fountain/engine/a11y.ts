import { countLitTotems } from "./game";
import { getAffectedIndices } from "./topology";
import type { LavaFountainState, TotemBoardConfig } from "./types";

export function describeTotemCellName(index: number, cols: number): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return `Row ${row} Column ${col}`;
}

const TOPOLOGY_WORD: Record<TotemBoardConfig["topology"], string> = {
  cross: "cross (plus-shaped) neighbourhood",
  diagonal: "diagonal neighbourhood",
  burst: "burst 3 by 3 neighbourhood",
};

/** Neutral readback of the visible board (fire/water per cell), tile by tile, row by row. */
export function summarizeTotemBoard(state: LavaFountainState): string {
  const { rows, cols, topology, wrap } = state.config;
  const lit = countLitTotems(state.board);
  const parts: string[] = [
    `Lava Fountain ${rows} by ${cols} board, ${TOPOLOGY_WORD[topology]}${wrap ? ", with toroidal wrap-around" : ""}.`,
    `${lit} fire totems, ${state.board.length - lit} water totems.`,
    "Row 1 is the top row, Column 1 is the leftmost column.",
  ];
  for (let r = 0; r < rows; r++) {
    const cells: string[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push(state.board[r * cols + c] === 1 ? "fire" : "water");
    }
    parts.push(`Row ${r + 1}: ${cells.join(", ")}.`);
  }
  return parts.join(" ");
}

/** Neutral description of which cells a press toggles, for the footprint preview. */
export function describeTotemFootprint(index: number, config: TotemBoardConfig): string {
  const affected = getAffectedIndices(index, config);
  const names = affected.map((i) => describeTotemCellName(i, config.cols));
  return `${describeTotemCellName(index, config.cols)} toggles ${names.length} totems: ${names.join(", ")}.`;
}

/**
 * Per-press consequence announcement: pressed cell, which totems flipped and their new state,
 * and the resulting fire count / win state. Reports only observable board state.
 */
export function buildTotemPressAnnouncement(
  prev: LavaFountainState,
  next: LavaFountainState,
  index: number,
): string {
  const cols = next.config.cols;
  const parts: string[] = [`Pressed ${describeTotemCellName(index, cols)}.`];
  const changed: string[] = [];
  for (let i = 0; i < next.board.length; i++) {
    if (prev.board[i] !== next.board[i]) {
      changed.push(
        `${describeTotemCellName(i, cols)} now ${next.board[i] === 1 ? "fire" : "water"}`,
      );
    }
  }
  if (changed.length > 0) {
    parts.push(
      `Toggled ${changed.length} totem${changed.length === 1 ? "" : "s"}: ${changed.join("; ")}.`,
    );
  }
  const lit = countLitTotems(next.board);
  if (next.status === "won" && next.mode !== "forge") {
    parts.push(`All totems calmed in ${next.cursor} moves!`);
  } else {
    parts.push(`${lit} fire totem${lit === 1 ? "" : "s"} remaining.`);
  }
  return parts.join(" ");
}

/** Coordinates of a GF(2) optimal solution's presses. */
export function describeTotemHintSolution(solution: readonly number[], cols: number): string {
  const presses: number[] = [];
  for (let i = 0; i < solution.length; i++) {
    if (solution[i] === 1) presses.push(i);
  }
  if (presses.length === 0) return "Optimal hint: press no totems; the board is already calm.";
  return `Optimal hint: press ${presses.map((i) => describeTotemCellName(i, cols)).join(", ")}.`;
}
