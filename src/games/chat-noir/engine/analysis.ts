import {
  chooseCatMove,
  computeEscapeField,
  computeHintCell,
  getShortestPathDagCells,
  tracePrimaryEscapePath,
} from "./ai";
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

  const nextCatIdx = chooseCatMove(
    state.cat,
    state.rows,
    state.cols,
    nextBlocked,
    state.difficulty,
    state.seed,
    state.cursor,
    nextField,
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
 * Computes a defensive hint cell for the player, falling back to blocking the cat's
 * immediate next move on very large boards where exact min-cut would be too expensive.
 */
export function computeBoardHint(state: ChatNoirState, field: EscapeField): number | null {
  if (state.status !== "playing") return null;
  if (state.rows * state.cols > DESKTOP_CANVAS_CELL_THRESHOLD) {
    return chooseCatMove(
      state.cat,
      state.rows,
      state.cols,
      state.blocked,
      state.difficulty,
      state.seed,
      state.cursor,
      field,
    );
  }
  return computeHintCell(state.cat, state.rows, state.cols, state.blocked);
}
