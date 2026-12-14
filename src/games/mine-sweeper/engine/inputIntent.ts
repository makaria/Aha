import type { InteractionMode, MineSweeperState } from "./types";

export type CellAction = "reveal" | "flag" | "chord" | null;

type CellView = Pick<MineSweeperState, "status" | "revealed" | "flagged" | "counts">;

/**
 * Single source of truth for pointer/tap → intent rules. Both the DOM grid and the canvas renderer
 * hit-test to a cell index, then ask this module what the input should do, so the game-over guard,
 * flag-only-covered, chord-only-numbered, and flagged-can't-reveal rules live in one place.
 */
export function resolveTapIntent(state: CellView, mode: InteractionMode, idx: number): CellAction {
  if (state.status === "win" || state.status === "lose") return null;
  const revealed = state.revealed[idx] === 1;
  const flagged = state.flagged[idx] === 1;
  const count = state.counts[idx];

  if (revealed) return count > 0 ? "chord" : null;
  if (mode === "flag") return "flag";
  return flagged ? null : "reveal";
}

/** Whether a right-click / long-press / "f" key should toggle the flag on this cell. */
export function resolveFlagIntent(
  state: Pick<MineSweeperState, "status" | "revealed">,
  idx: number,
): boolean {
  return state.status !== "win" && state.status !== "lose" && state.revealed[idx] === 0;
}
