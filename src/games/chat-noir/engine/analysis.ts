import {
  buildBoardTopology,
  chooseCatMove,
  chooseStrongBlockerMove,
  computeBestHintCell,
  computeEscapeField,
  computeMinVertexCut,
  createFieldWorkspace,
  getShortestPathDagCells,
  tracePrimaryEscapePath,
} from "./cat";
import { getPrevCatIdx, playTurn } from "./game";
import { fromIndex, isBorder, toIndex } from "./hex";
import type { ChatNoirState, EscapeField, HexCoord } from "./types";

export const DESKTOP_CANVAS_CELL_THRESHOLD = 400;

export interface WhatIfPreview {
  hoverIdx: number;
  nextCatIdx: number | null;
  mindSteps: number[];
  dagCells: Set<number>;
  nextDist: number;
  nextRoutes: number;
  trapsCat: boolean;
  catEscapes: boolean;
}

/**
 * Pure simulation of what happens if the player blocks `hoverCoord` on the current turn.
 */
export function computeWhatIfPreview(
  state: ChatNoirState,
  hoverCoord: HexCoord | null,
): WhatIfPreview | null {
  if (!hoverCoord || state.status !== "playing") return null;

  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  const hoverIdx = toIndex(hoverCoord.x, hoverCoord.y, state.cols);
  if (hoverIdx === catIdx || state.blocked[hoverIdx]) return null;

  const nextBlocked = state.blocked.slice();
  nextBlocked[hoverIdx] = 1;
  const nextField = computeEscapeField(state.rows, state.cols, nextBlocked);

  if (!Number.isFinite(nextField.dist[catIdx])) {
    return {
      hoverIdx,
      nextCatIdx: null,
      mindSteps: [],
      dagCells: new Set<number>(),
      nextDist: Number.POSITIVE_INFINITY,
      nextRoutes: 0,
      trapsCat: true,
      catEscapes: false,
    };
  }

  const prevCatIdx = getPrevCatIdx(state);

  const nextCatIdx = chooseCatMove(
    state.cat,
    state.rows,
    state.cols,
    nextBlocked,
    state.difficulty,
    state.seed,
    state.cursor,
    nextField,
    prevCatIdx,
  );

  if (nextCatIdx === null) {
    return {
      hoverIdx,
      nextCatIdx: null,
      mindSteps: [],
      dagCells: new Set<number>(),
      nextDist: Number.POSITIVE_INFINITY,
      nextRoutes: 0,
      trapsCat: true,
      catEscapes: false,
    };
  }

  const nextCatCoord = fromIndex(nextCatIdx, state.cols);
  const catEscapes = isBorder(nextCatCoord.x, nextCatCoord.y, state.rows, state.cols);
  const dagCells = getShortestPathDagCells(nextCatIdx, nextField, nextBlocked);
  const mindSteps = tracePrimaryEscapePath(nextCatIdx, nextField, nextBlocked);

  return {
    hoverIdx,
    nextCatIdx,
    mindSteps,
    dagCells,
    nextDist: nextField.dist[nextCatIdx],
    nextRoutes: nextField.routes[nextCatIdx],
    trapsCat: false,
    catEscapes,
  };
}

/**
 * Computes a defensive hint cell for the player using adversarial lookahead,
 * forward escape potential, and Menger's min-cut.
 */
export function computeBoardHint(state: ChatNoirState, field: EscapeField): number | null {
  if (state.mode !== "play" || state.status !== "playing") return null;
  if (state.rows * state.cols <= 225) {
    const topo = buildBoardTopology(state.rows, state.cols);
    const ws = createFieldWorkspace(topo.size);
    const evalWs = createFieldWorkspace(topo.size);
    const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
    const move = chooseStrongBlockerMove(topo, state.blocked, catIdx, ws, evalWs, {
      getMinCutCells: (cIdx, blk) =>
        computeMinVertexCut(fromIndex(cIdx, state.cols), state.rows, state.cols, blk).cutCells,
    });
    if (move >= 0) return move;
  }

  const prevCatIdx = getPrevCatIdx(state);

  return computeBestHintCell({
    cat: state.cat,
    rows: state.rows,
    cols: state.cols,
    blocked: state.blocked,
    difficulty: state.difficulty,
    seed: state.seed,
    step: state.cursor,
    field,
    prevCatIdx,
  });
}

/**
 * Advances the game by one algorithmic blocker move using the Hint engine.
 * Returns `null` when not actively playing or no legal move exists.
 */
export function stepAutoTrap(
  state: ChatNoirState,
  field?: EscapeField,
): { next: ChatNoirState; moveIdx: number } | null {
  if (state.mode !== "play" || state.status !== "playing") return null;
  const escapeField = field ?? computeEscapeField(state.rows, state.cols, state.blocked);
  const moveIdx = computeBoardHint(state, escapeField);
  if (moveIdx === null) return null;
  const coord = fromIndex(moveIdx, state.cols);
  const next = playTurn(state, coord.x, coord.y);
  if (next === state) return null;
  return { next, moveIdx };
}
