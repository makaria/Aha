import { EVEN_ROW_DX, EVEN_ROW_DY, isBorder, ODD_ROW_DX, ODD_ROW_DY, toIndex } from "../hex";
import type { EscapeField } from "../types";

const MAX_ROUTES = 1_000_000;

export interface BfsScratch {
  dist: Float64Array;
  routes: Float64Array;
  queue: Int32Array;
}

/**
 * Allocates reusable typed-array buffers for repeated BFS evaluations (e.g. minimax lookahead),
 * avoiding garbage collection spikes on large boards like 100x100.
 */
export function createBfsScratch(totalCells: number): BfsScratch {
  return {
    dist: new Float64Array(totalCells),
    routes: new Float64Array(totalCells),
    queue: new Int32Array(totalCells),
  };
}

/**
 * Multi-source reverse BFS starting from every unblocked border cell simultaneously.
 *
 * Why reverse multi-source BFS?
 * Instead of running a separate BFS for every border exit (O(B * V)), seeding the queue
 * with all border cells at distance 0 computes in a single O(V) pass:
 *   1. `dist[cell]`   — exact minimum steps to reach any border exit (Infinity if enclosed).
 *   2. `routes[cell]` — number of distinct shortest paths from `cell` to the border on the
 *                       shortest-path DAG (dynamic programming along BFS layers).
 */
export function computeEscapeField(
  rows: number,
  cols: number,
  blocked: Uint8Array,
  scratch?: BfsScratch,
): EscapeField {
  const total = rows * cols;
  const dist = scratch ? scratch.dist : new Float64Array(total);
  const routes = scratch ? scratch.routes : new Float64Array(total);
  const queue = scratch ? scratch.queue : new Int32Array(total);

  dist.fill(Number.POSITIVE_INFINITY);
  routes.fill(0);

  let head = 0;
  let tail = 0;

  // Seed layer 0 with every unblocked border cell.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isBorder(x, y, rows, cols)) continue;
      const idx = toIndex(x, y, cols);
      if (blocked[idx]) continue;
      dist[idx] = 0;
      routes[idx] = 1;
      queue[tail++] = idx;
    }
  }

  // Expand inward layer by layer with zero per-cell array allocations.
  while (head < tail) {
    const cur = queue[head++];
    const curX = cur % cols;
    const curY = (cur - curX) / cols;
    const nextDist = dist[cur] + 1;
    const curRoutes = routes[cur];
    const dxArr = (curY & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
    const dyArr = (curY & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;

    for (let d = 0; d < 6; d++) {
      const nx = curX + dxArr[d];
      const ny = curY + dyArr[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;

      const neighbor = ny * cols + nx;
      if (blocked[neighbor]) continue;

      const prevDist = dist[neighbor];
      if (prevDist === Number.POSITIVE_INFINITY) {
        dist[neighbor] = nextDist;
        routes[neighbor] = curRoutes;
        queue[tail++] = neighbor;
      } else if (prevDist === nextDist) {
        // Another equally short escape path merges here — accumulate route count.
        const sum = routes[neighbor] + curRoutes;
        routes[neighbor] = sum > MAX_ROUTES ? MAX_ROUTES : sum;
      }
    }
  }

  return { rows, cols, dist, routes };
}

/**
 * Extracts all cells lying on any shortest escape path from `startIndex`
 * (the shortest-path DAG), up to `maxDepth` hops away.
 */
export function getShortestPathDagCells(
  startIndex: number,
  field: EscapeField,
  blocked: Uint8Array,
  maxDepth = Number.POSITIVE_INFINITY,
): Set<number> {
  const dag = new Set<number>();
  if (!Number.isFinite(field.dist[startIndex])) return dag;

  const { rows, cols, dist } = field;
  const queue: Array<[number, number]> = [[startIndex, 0]];
  const visited = new Set<number>([startIndex]);

  for (let i = 0; i < queue.length; i++) {
    const [cur, depth] = queue[i];
    if (depth >= maxDepth) continue;

    const targetDist = dist[cur] - 1;
    if (targetDist < 0) continue;

    const curX = cur % cols;
    const curY = (cur - curX) / cols;
    const dxArr = (curY & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
    const dyArr = (curY & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;

    for (let d = 0; d < 6; d++) {
      const nx = curX + dxArr[d];
      const ny = curY + dyArr[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;

      const neighbor = ny * cols + nx;
      if (blocked[neighbor] || dist[neighbor] !== targetDist) continue;
      dag.add(neighbor);
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([neighbor, depth + 1]);
      }
    }
  }

  return dag;
}

export function countOpenNeighbors(
  index: number,
  rows: number,
  cols: number,
  blocked: Uint8Array,
): number {
  const curX = index % cols;
  const curY = (index - curX) / cols;
  const dxArr = (curY & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
  const dyArr = (curY & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;

  let count = 0;
  for (let d = 0; d < 6; d++) {
    const nx = curX + dxArr[d];
    const ny = curY + dyArr[d];
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!blocked[ny * cols + nx]) count++;
  }
  return count;
}

/**
 * Traces Neko's primary predicted escape path cell-by-cell from `startIndex` to a border exit,
 * following the shortest-distance neighbor with the most escape routes at each hop.
 * Used by the "What-If" Cat's Mind visualizer to show beginners how the cat plans its escape.
 */
export function tracePrimaryEscapePath(
  startIndex: number,
  field: EscapeField,
  blocked: Uint8Array,
): number[] {
  if (!Number.isFinite(field.dist[startIndex])) return [];

  const { rows, cols, dist, routes } = field;
  const path: number[] = [startIndex];
  let cur = startIndex;
  const maxSteps = rows * cols;

  for (let step = 0; step < maxSteps; step++) {
    const curDist = dist[cur];
    if (curDist <= 0) break;

    const curX = cur % cols;
    const curY = (cur - curX) / cols;
    const dxArr = (curY & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
    const dyArr = (curY & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;

    let bestNext = -1;
    let bestRoutes = -1;
    for (let d = 0; d < 6; d++) {
      const nx = curX + dxArr[d];
      const ny = curY + dyArr[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const neighbor = ny * cols + nx;
      if (blocked[neighbor] || dist[neighbor] !== curDist - 1) continue;
      if (routes[neighbor] > bestRoutes) {
        bestRoutes = routes[neighbor];
        bestNext = neighbor;
      }
    }

    if (bestNext === -1) break;
    path.push(bestNext);
    cur = bestNext;
  }

  return path;
}
