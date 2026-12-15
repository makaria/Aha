import type { MineSweeperActionKind } from "../../engine";

export interface BoardStepSnapshot {
  boardKey: string;
  cursor: number;
  movesRef: readonly number[];
  revealed: Uint8Array;
  flagged: Uint8Array;
  explodedIdx: number;
}

export interface BoardStepTransition {
  seq: number;
  revealedDelays: Map<number, number>;
  newlyFlagged: Set<number>;
  newlyUnflagged: Set<number>;
  chordOriginIdx: number;
  justExplodedIdx: number;
  actionIdx: number;
  actionKind: MineSweeperActionKind | null;
  isForwardStep: boolean;
}
