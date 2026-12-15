import type { MineSweeperState } from "../../engine";
import type { BoardStepSnapshot, BoardStepTransition } from "./boardAnimation.types";

export type { BoardStepSnapshot, BoardStepTransition };

/**
 * Stable key for identifying a board across step transitions.
 * Intentionally excludes `firstClickIdx` so the 0 -> 1 opening move animates cleanly.
 */
export function getAnimationBoardKey(state: MineSweeperState): string {
  return `${state.seed}:${state.rows}x${state.cols}:${state.minesCount}:${state.noGuess}`;
}

export function createBoardStepSnapshot(state: MineSweeperState): BoardStepSnapshot {
  return {
    boardKey: getAnimationBoardKey(state),
    cursor: state.cursor,
    movesRef: state.moves,
    revealed: state.revealed,
    flagged: state.flagged,
    explodedIdx: state.explodedIdx,
  };
}

export function createInitialBoardStepTransition(state: MineSweeperState): BoardStepTransition {
  return {
    seq: 0,
    revealedDelays: new Map(),
    newlyFlagged: new Set(),
    newlyUnflagged: new Set(),
    chordOriginIdx: -1,
    justExplodedIdx: -1,
    actionIdx: state.lastAction?.idx ?? -1,
    actionKind: state.lastAction?.kind ?? null,
    isForwardStep: false,
  };
}

export function computeBoardStepTransition(
  prev: BoardStepSnapshot,
  next: MineSweeperState,
  nextSeq: number,
): BoardStepTransition {
  const nextKey = getAnimationBoardKey(next);
  const revealedDelays = new Map<number, number>();
  const newlyFlagged = new Set<number>();
  const newlyUnflagged = new Set<number>();

  const isForwardStep = prev.boardKey === nextKey && next.cursor === prev.cursor + 1;
  let chordOriginIdx = -1;
  let justExplodedIdx = -1;

  if (isForwardStep) {
    const total = next.rows * next.cols;
    const originIdx = next.lastAction?.idx ?? -1;
    const originX = originIdx >= 0 ? originIdx % next.cols : -1;
    const originY = originIdx >= 0 ? Math.floor(originIdx / next.cols) : -1;

    for (let i = 0; i < total; i++) {
      if (prev.revealed[i] === 0 && next.revealed[i] === 1) {
        let delay = 0;
        if (originIdx >= 0) {
          const x = i % next.cols;
          const y = Math.floor(i / next.cols);
          const dist = Math.max(Math.abs(x - originX), Math.abs(y - originY));
          delay = Math.min(dist * 10, 70);
        }
        revealedDelays.set(i, delay);
      }
      if (prev.flagged[i] === 0 && next.flagged[i] === 1) {
        newlyFlagged.add(i);
      } else if (prev.flagged[i] === 1 && next.flagged[i] === 0) {
        newlyUnflagged.add(i);
      }
    }

    chordOriginIdx = next.lastAction?.kind === "chord" ? next.lastAction.idx : -1;
    justExplodedIdx = prev.explodedIdx === -1 && next.explodedIdx !== -1 ? next.explodedIdx : -1;
  }

  return {
    seq: nextSeq,
    revealedDelays,
    newlyFlagged,
    newlyUnflagged,
    chordOriginIdx,
    justExplodedIdx,
    actionIdx: next.lastAction?.idx ?? -1,
    actionKind: next.lastAction?.kind ?? null,
    isForwardStep,
  };
}
