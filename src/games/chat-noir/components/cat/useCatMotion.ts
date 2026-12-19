import { useMemo, useState } from "react";
import { SQRT3, hexToPixel, type ChatNoirState } from "../../engine";
import {
  escapeDirFor,
  hopDirBetween,
  resolveCatFacing,
  type CatHop,
  type GridPitch,
  type HopDir,
} from "./catAnimation";

export interface CatMotion {
  readonly pitch: GridPitch;
  readonly facingLeft: boolean;
  readonly escapeDir: HopDir;
  readonly activeHop: CatHop | null;
}

/**
 * Shared cat motion state for board renderers: grid pitch, facing direction,
 * escape-run direction, and the one-shot hop payload for a fresh forward move.
 */
export function useCatMotion(state: ChatNoirState, radius: number, gap: number): CatMotion {
  const { rows, cols, cat, history, cursor, seed, difficulty } = state;

  const pitch = useMemo<GridPitch>(
    () => ({ col: SQRT3 * radius + gap, row: 1.5 * radius + gap * (SQRT3 / 2) }),
    [radius, gap],
  );

  const { lastHopDir, facingLeft } = useMemo(
    () => resolveCatFacing(history, cursor, radius, gap),
    [history, cursor, radius, gap],
  );

  const escapeDir = useMemo(
    () => escapeDirFor(cat, rows, cols, lastHopDir, facingLeft),
    [cat, rows, cols, lastHopDir, facingLeft],
  );

  const boardKey = `${seed}:${difficulty}:${rows}x${cols}`;
  const [moveTrack, setMoveTrack] = useState<{
    boardKey: string;
    cursor: number;
    hop: CatHop | null;
  }>(() => ({ boardKey, cursor, hop: null }));

  let activeHop = moveTrack.boardKey === boardKey ? moveTrack.hop : null;
  if (moveTrack.boardKey !== boardKey || moveTrack.cursor !== cursor) {
    let nextHop: CatHop | null = null;
    const lastEntry = cursor > 0 ? history[cursor - 1] : undefined;
    if (moveTrack.boardKey === boardKey && cursor === moveTrack.cursor + 1 && lastEntry?.catAfter) {
      const fromPx = hexToPixel(lastEntry.catBefore.x, lastEntry.catBefore.y, radius, gap);
      nextHop = {
        key: `${boardKey}-${cursor}-${lastEntry.blockedCell}`,
        dir: hopDirBetween(lastEntry.catBefore, lastEntry.catAfter, radius, gap),
        fromCx: fromPx.cx,
        fromCy: fromPx.cy,
      };
    }
    activeHop = nextHop;
    setMoveTrack({ boardKey, cursor, hop: nextHop });
  }

  return { pitch, facingLeft, escapeDir, activeHop };
}
