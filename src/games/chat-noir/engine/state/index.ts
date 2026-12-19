import { toIndex } from "../hex";
import type { ChatNoirState } from "../types";

export * from "./codec";
export {
  applyCatDir,
  bitsPerCell,
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
  stepToCatDir,
} from "./codec";

/** Returns the index of the starting cat cell (history[0].catBefore, or current cat at cursor 0). */
export function getStateStartCatIndex(state: ChatNoirState): number {
  const first = state.history[0];
  const coord = first ? first.catBefore : state.cat;
  return toIndex(coord.x, coord.y, state.cols);
}

/** Alias kept for callers that only need the start cell. */
export function getInitialCatIndex(state: ChatNoirState): number {
  return getStateStartCatIndex(state);
}

/** Returns [startCat, ...catAfter per history step] where null marks a trapped cat. */
export function getStateCatPath(state: ChatNoirState): (number | null)[] {
  const path: (number | null)[] = [getStateStartCatIndex(state)];
  for (const entry of state.history) {
    path.push(entry.catAfter ? toIndex(entry.catAfter.x, entry.catAfter.y, state.cols) : null);
  }
  return path;
}
