import { shuffle } from "@/lib/random";
import {
  canOptimalPlayerCatchCat,
  chooseCatMove,
  computeEscapeField,
  computeMinVertexCut,
  getShortestPathDagCells,
} from "./ai";
import {
  fromIndex,
  getNeighborIndices,
  hexDistance,
  hexToPixel,
  isBorder,
  isInBounds,
  toIndex,
} from "./hex";
import { createRng, randomSeed } from "@/lib/prng";
import type { ChatNoirState, Difficulty, HexCoord, HistoryEntry } from "./types";

export const MIN_GRID_SIZE = 7;
export const MAX_GRID_SIZE = 100;
export const DEFAULT_GRID_SIZE = 11;

export interface CreateGameOptions {
  rows?: number;
  cols?: number;
  seed?: number;
  difficulty?: Difficulty;
  moves?: number[];
  cursor?: number;
}

const WALL_DENSITY: Record<Difficulty, number> = {
  easy: 0.124, // ~15 walls on 11x11
  normal: 0.091, // ~11 walls on 11x11
  hard: 0.066, // ~8 walls on 11x11
};

export function clampGridSize(n: number): number {
  return Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, Math.round(n)));
}

export function getTargetWallCount(rows: number, cols: number, difficulty: Difficulty): number {
  const total = rows * cols;
  return Math.max(3, Math.round(total * WALL_DENSITY[difficulty]));
}

/**
 * Whether `generateStartBlocked` runs the `canOptimalPlayerCatchCat` winnability tightening
 * pass. When true, the final wall count is decided by that search and may exceed
 * `getTargetWallCount`; when false, the generated board always has exactly the target count.
 */
export function mayAddExtraWalls(rows: number, cols: number): boolean {
  return Math.max(rows, cols) <= 7;
}

/**
 * Carves a guaranteed loop-free outward escape corridor from `cat` to a border cell.
 * Every step strictly increases hex distance from the center, guaranteeing O(max(R, C))
 * termination and 100% valid escape path on any grid size (including 100x100).
 */
function carveEscapeCorridor(
  cat: HexCoord,
  rows: number,
  cols: number,
  rng: () => number,
): Set<number> {
  const corridor = new Set<number>();
  let curIdx = toIndex(cat.x, cat.y, cols);
  corridor.add(curIdx);

  // Pick a random target angle so the guaranteed corridor isn't directionally biased.
  const targetAngle = rng() * Math.PI * 2;
  const targetDirX = Math.cos(targetAngle);
  const targetDirY = Math.sin(targetAngle);
  const centerPx = hexToPixel(cat.x, cat.y, 10, 0);

  const maxSteps = rows + cols;
  for (let step = 0; step < maxSteps; step++) {
    const cur = fromIndex(curIdx, cols);
    if (isBorder(cur.x, cur.y, rows, cols)) break;

    const curDist = hexDistance(cat, cur);
    const neighbors = getNeighborIndices(curIdx, rows, cols);
    const outward = neighbors.filter((nIdx) => {
      if (corridor.has(nIdx)) return false;
      const nc = fromIndex(nIdx, cols);
      return hexDistance(cat, nc) > curDist;
    });

    const pool = outward.length > 0 ? outward : neighbors.filter((n) => !corridor.has(n));
    if (pool.length === 0) break;

    // Score neighbors by alignment with targetAngle + slight jitter for organic feel.
    let bestIdx = pool[0];
    let bestScore = -Infinity;
    for (const nIdx of pool) {
      const nc = fromIndex(nIdx, cols);
      const npx = hexToPixel(nc.x, nc.y, 10, 0);
      const dx = npx.cx - centerPx.cx;
      const dy = npx.cy - centerPx.cy;
      const mag = Math.hypot(dx, dy) || 1;
      const alignment = (dx * targetDirX + dy * targetDirY) / mag;
      const score = alignment + (rng() - 0.5) * 0.6;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = nIdx;
      }
    }

    curIdx = bestIdx;
    corridor.add(curIdx);
  }

  return corridor;
}

/**
 * Generates a balanced, stratified starting wall layout:
 * - Constructively protects a guaranteed escape corridor (works on any grid size, zero retries).
 * - Keeps the cat's immediate 6 neighbors clear (fair opening).
 * - Distributes ~70% of walls in the tactical mid-ring and ~30% in the outer ring,
 *   balanced across all 6 angular sectors to prevent clumping.
 */
export function generateStartBlocked(
  rows: number,
  cols: number,
  cat: HexCoord,
  difficulty: Difficulty,
  seed: number,
): Uint8Array {
  const rng = createRng(seed);
  const total = rows * cols;
  const blocked = new Uint8Array(total);
  const targetWalls = getTargetWallCount(rows, cols, difficulty);

  const protectedCells = carveEscapeCorridor(cat, rows, cols, rng);
  const catIdx = toIndex(cat.x, cat.y, cols);
  protectedCells.add(catIdx);

  const catNeighbors = getNeighborIndices(catIdx, rows, cols);
  if (Math.min(rows, cols) <= 8) {
    // On tiny grids (e.g. 7x7), keep at least 3 immediate neighbors open (including the
    // escape corridor) while allowing a few inner-ring walls so the board is winnable.
    const extraOpen = shuffle(
      catNeighbors.filter((n) => !protectedCells.has(n)),
      2,
      rng,
    );
    for (const adj of extraOpen) {
      protectedCells.add(adj);
    }
  } else {
    for (const adj of catNeighbors) {
      protectedCells.add(adj);
    }
  }

  const maxRadius = Math.max(2, Math.floor(Math.min(rows, cols) / 2));
  const outerThreshold = Math.max(2, Math.floor(maxRadius * 0.78));
  const centerPx = hexToPixel(cat.x, cat.y, 10, 0);

  const midSectors: number[][] = Array.from({ length: 6 }, () => []);
  const outerSectors: number[][] = Array.from({ length: 6 }, () => []);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = toIndex(x, y, cols);
      if (protectedCells.has(idx)) continue;

      const d = hexDistance(cat, { x, y });
      const px = hexToPixel(x, y, 10, 0);
      const angle = Math.atan2(px.cy - centerPx.cy, px.cx - centerPx.cx);
      const sector = Math.floor((((angle + Math.PI) / (Math.PI * 2)) * 6) % 6);

      if (d <= outerThreshold) {
        midSectors[sector].push(idx);
      } else {
        outerSectors[sector].push(idx);
      }
    }
  }

  // Shuffle each sector bucket deterministically.
  for (let s = 0; s < 6; s++) {
    midSectors[s] = shuffle(midSectors[s], midSectors[s].length, rng);
    outerSectors[s] = shuffle(outerSectors[s], outerSectors[s].length, rng);
  }

  const midTarget = Math.round(targetWalls * 0.7);
  const outerTarget = targetWalls - midTarget;

  const pickAcrossSectors = (buckets: number[][], count: number) => {
    let placed = 0;
    const order = shuffle([0, 1, 2, 3, 4, 5], 6, rng);
    let madeProgress = true;
    while (placed < count && madeProgress) {
      madeProgress = false;
      for (const s of order) {
        if (placed >= count) break;
        const candidate = buckets[s].pop();
        if (candidate !== undefined) {
          blocked[candidate] = 1;
          placed++;
          madeProgress = true;
        }
      }
    }
    return placed;
  };

  const midPlaced = pickAcrossSectors(midSectors, midTarget);
  const outerPlaced = pickAcrossSectors(outerSectors, outerTarget + (midTarget - midPlaced));
  const remaining = targetWalls - midPlaced - outerPlaced;
  if (remaining > 0) {
    pickAcrossSectors(midSectors, remaining);
  }

  // On 7x7 boards (radius 3), verify with Maker-Breaker game-tree search that an optimal
  // player can provably catch even a perfect cat. If not, tighten non-protected min-cut
  // cells (preferring closer cells) until the board is guaranteed winnable.
  if (mayAddExtraWalls(rows, cols)) {
    for (let guard = 0; guard < total; guard++) {
      if (canOptimalPlayerCatchCat(cat, rows, cols, blocked, 5)) break;
      const minCut = computeMinVertexCut(cat, rows, cols, blocked);
      let tightenCandidates = minCut.cutCells
        .filter((idx) => !protectedCells.has(idx) && !blocked[idx])
        .sort(
          (a, b) => hexDistance(cat, fromIndex(a, cols)) - hexDistance(cat, fromIndex(b, cols)),
        );

      // Fallback 1: non-protected cells on the shortest-path DAG.
      if (tightenCandidates.length === 0) {
        const field = computeEscapeField(rows, cols, blocked);
        tightenCandidates = Array.from(getShortestPathDagCells(catIdx, field, blocked))
          .filter((idx) => !protectedCells.has(idx) && !blocked[idx])
          .sort(
            (a, b) => hexDistance(cat, fromIndex(a, cols)) - hexDistance(cat, fromIndex(b, cols)),
          );
      }

      // Fallback 2: any remaining non-protected cell that can still reach the border.
      if (tightenCandidates.length === 0) {
        const field = computeEscapeField(rows, cols, blocked);
        for (let idx = 0; idx < total; idx++) {
          if (!protectedCells.has(idx) && !blocked[idx] && Number.isFinite(field.dist[idx])) {
            tightenCandidates.push(idx);
          }
        }
        tightenCandidates.sort(
          (a, b) => hexDistance(cat, fromIndex(a, cols)) - hexDistance(cat, fromIndex(b, cols)),
        );
      }

      if (tightenCandidates.length === 0) break;
      blocked[tightenCandidates[0]] = 1;
    }
  }

  return blocked;
}

function applyTimelineAtCursor(
  rows: number,
  cols: number,
  seed: number,
  difficulty: Difficulty,
  initialBlocked: Uint8Array,
  moves: number[],
  history: HistoryEntry[],
  cursor: number,
): ChatNoirState {
  const startCat: HexCoord = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };
  const clampedCursor = Math.max(0, Math.min(cursor, history.length));
  const blocked = initialBlocked.slice();

  for (let i = 0; i < clampedCursor; i++) {
    blocked[history[i].blockedCell] = 1;
  }

  if (clampedCursor === 0) {
    return {
      rows,
      cols,
      seed,
      difficulty,
      cat: startCat,
      initialBlocked,
      blocked,
      status: "playing",
      moves,
      cursor: 0,
      history,
    };
  }

  const last = history[clampedCursor - 1];
  if (last.catAfter === null) {
    return {
      rows,
      cols,
      seed,
      difficulty,
      cat: last.catBefore,
      initialBlocked,
      blocked,
      status: "win",
      moves,
      cursor: clampedCursor,
      history,
    };
  }

  const escaped = isBorder(last.catAfter.x, last.catAfter.y, rows, cols);
  return {
    rows,
    cols,
    seed,
    difficulty,
    cat: last.catAfter,
    initialBlocked,
    blocked,
    status: escaped ? "lose" : "playing",
    moves,
    cursor: clampedCursor,
    history,
  };
}

function replayMoves(
  rows: number,
  cols: number,
  seed: number,
  difficulty: Difficulty,
  initialBlocked: Uint8Array,
  moves: number[],
  cursor: number,
): ChatNoirState {
  const startCat: HexCoord = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };
  const blocked = initialBlocked.slice();
  let cat = startCat;
  let status: ChatNoirState["status"] = "playing";
  const history: HistoryEntry[] = [];
  const validMoves: number[] = [];

  for (let step = 0; step < moves.length; step++) {
    if (status !== "playing") break;
    const moveIdx = moves[step];
    if (
      moveIdx < 0 ||
      moveIdx >= rows * cols ||
      blocked[moveIdx] ||
      moveIdx === toIndex(cat.x, cat.y, cols)
    ) {
      break;
    }

    validMoves.push(moveIdx);
    blocked[moveIdx] = 1;

    const fieldAfterBlock = computeEscapeField(rows, cols, blocked);
    const curCatIdx = toIndex(cat.x, cat.y, cols);
    if (!Number.isFinite(fieldAfterBlock.dist[curCatIdx])) {
      history.push({ catBefore: cat, catAfter: null, blockedCell: moveIdx });
      status = "win";
      continue;
    }

    const prevCatIdx =
      history.length > 0
        ? toIndex(
            history[history.length - 1].catBefore.x,
            history[history.length - 1].catBefore.y,
            cols,
          )
        : undefined;
    const nextCatIdx = chooseCatMove(
      cat,
      rows,
      cols,
      blocked,
      difficulty,
      seed,
      step,
      fieldAfterBlock,
      prevCatIdx,
    );
    if (nextCatIdx === null) {
      history.push({ catBefore: cat, catAfter: null, blockedCell: moveIdx });
      status = "win";
    } else {
      const nextCat = fromIndex(nextCatIdx, cols);
      history.push({ catBefore: cat, catAfter: nextCat, blockedCell: moveIdx });
      cat = nextCat;
      if (isBorder(cat.x, cat.y, rows, cols)) {
        status = "lose";
      }
    }
  }

  return applyTimelineAtCursor(
    rows,
    cols,
    seed,
    difficulty,
    initialBlocked,
    validMoves,
    history,
    cursor,
  );
}

export function createChatNoirGame(options: CreateGameOptions = {}): ChatNoirState {
  const rows = clampGridSize(options.rows ?? DEFAULT_GRID_SIZE);
  const cols = clampGridSize(options.cols ?? DEFAULT_GRID_SIZE);
  const difficulty = options.difficulty ?? "normal";
  const seed = options.seed ?? randomSeed();
  const cat: HexCoord = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) };

  const initialBlocked = generateStartBlocked(rows, cols, cat, difficulty, seed);
  const moves = options.moves ?? [];
  const cursor = options.cursor ?? moves.length;

  return replayMoves(rows, cols, seed, difficulty, initialBlocked, moves, cursor);
}

/**
 * Places a wall at (x, y). If currently viewing an earlier step in a replay,
 * branches from that step (truncating future moves).
 */
export function playTurn(state: ChatNoirState, x: number, y: number): ChatNoirState {
  if (state.status !== "playing") return state;
  if (!isInBounds(x, y, state.rows, state.cols)) return state;

  const targetIdx = toIndex(x, y, state.cols);
  const catIdx = toIndex(state.cat.x, state.cat.y, state.cols);
  if (targetIdx === catIdx || state.blocked[targetIdx]) return state;

  const baseMoves = state.moves.slice(0, state.cursor);
  const baseHistory = state.history.slice(0, state.cursor);
  const nextMoves = [...baseMoves, targetIdx];
  const nextBlocked = state.blocked.slice();
  nextBlocked[targetIdx] = 1;

  const fieldAfterBlock = computeEscapeField(state.rows, state.cols, nextBlocked);
  if (!Number.isFinite(fieldAfterBlock.dist[catIdx])) {
    return {
      ...state,
      blocked: nextBlocked,
      status: "win",
      moves: nextMoves,
      cursor: nextMoves.length,
      history: [...baseHistory, { catBefore: state.cat, catAfter: null, blockedCell: targetIdx }],
    };
  }

  const prevCatIdx =
    baseHistory.length > 0
      ? toIndex(
          baseHistory[baseHistory.length - 1].catBefore.x,
          baseHistory[baseHistory.length - 1].catBefore.y,
          state.cols,
        )
      : undefined;
  const nextCatIdx = chooseCatMove(
    state.cat,
    state.rows,
    state.cols,
    nextBlocked,
    state.difficulty,
    state.seed,
    baseMoves.length,
    fieldAfterBlock,
    prevCatIdx,
  );

  if (nextCatIdx === null) {
    return {
      ...state,
      blocked: nextBlocked,
      status: "win",
      moves: nextMoves,
      cursor: nextMoves.length,
      history: [...baseHistory, { catBefore: state.cat, catAfter: null, blockedCell: targetIdx }],
    };
  }

  const nextCat = fromIndex(nextCatIdx, state.cols);
  const escaped = isBorder(nextCat.x, nextCat.y, state.rows, state.cols);

  return {
    ...state,
    cat: nextCat,
    blocked: nextBlocked,
    status: escaped ? "lose" : "playing",
    moves: nextMoves,
    cursor: nextMoves.length,
    history: [...baseHistory, { catBefore: state.cat, catAfter: nextCat, blockedCell: targetIdx }],
  };
}

/**
 * Scrubs to any step `0..state.moves.length` in O(cursor) without re-running the AI.
 */
export function seekStep(state: ChatNoirState, step: number): ChatNoirState {
  const target = Math.max(0, Math.min(step, state.moves.length));
  if (target === state.cursor) return state;
  return applyTimelineAtCursor(
    state.rows,
    state.cols,
    state.seed,
    state.difficulty,
    state.initialBlocked,
    state.moves,
    state.history,
    target,
  );
}

/**
 * Removes the last played move (relative to current cursor) without re-running the AI.
 */
export function undoTurn(state: ChatNoirState): ChatNoirState {
  if (state.cursor === 0) return state;
  const nextCursor = state.cursor - 1;
  return applyTimelineAtCursor(
    state.rows,
    state.cols,
    state.seed,
    state.difficulty,
    state.initialBlocked,
    state.moves.slice(0, nextCursor),
    state.history.slice(0, nextCursor),
    nextCursor,
  );
}
