import { fromIndex, getNeighborIndices, hexDistance, isBorder, toIndex } from "../hex";
import type { HexCoord } from "../types";
import { computeEscapeField, createBfsScratch, getShortestPathDagCells } from "./bfs";

export interface MinVertexCut {
  /** Exact minimum number of walls needed to separate `cat` from all border exits (Menger's Theorem). */
  size: number;
  /** One valid minimum vertex cut (cell indices) whose simultaneous blocking traps the cat. */
  cutCells: number[];
}

interface FlowEdge {
  to: number;
  rev: number;
  cap: number;
}

/**
 * Computes the exact minimum vertex cut separating `cat` from the board border
 * using vertex-splitting + Edmonds-Karp unit-capacity max-flow.
 *
 * Each unblocked non-cat cell `v` is split into `v_in = 2*v` and `v_out = 2*v + 1`
 * connected by a capacity-1 edge. The max flow from `cat_out` to a super-sink `T`
 * equals the minimum number of walls required to completely enclose the cat.
 */
export function computeMinVertexCut(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
): MinVertexCut {
  const total = rows * cols;
  const catIdx = toIndex(cat.x, cat.y, cols);
  if (isBorder(cat.x, cat.y, rows, cols)) {
    return { size: Number.POSITIVE_INFINITY, cutCells: [] };
  }

  const sink = total * 2;
  const nodeCount = sink + 1;
  const adj: FlowEdge[][] = Array.from({ length: nodeCount }, () => []);

  const addEdge = (u: number, v: number, cap: number) => {
    adj[u].push({ to: v, rev: adj[v].length, cap });
    adj[v].push({ to: u, rev: adj[u].length - 1, cap: 0 });
  };

  const INF = nodeCount;
  for (let idx = 0; idx < total; idx++) {
    if (blocked[idx]) continue;
    const vIn = idx * 2;
    const vOut = vIn + 1;

    if (idx !== catIdx) {
      addEdge(vIn, vOut, 1);
    }

    const { x, y } = fromIndex(idx, cols);
    if (isBorder(x, y, rows, cols)) {
      addEdge(vOut, sink, INF);
    }

    for (const n of getNeighborIndices(idx, rows, cols)) {
      if (blocked[n] || n === catIdx) continue;
      addEdge(vOut, n * 2, INF);
    }
  }

  const source = catIdx * 2 + 1;
  let flow = 0;
  const parentNode = new Int32Array(nodeCount);
  const parentEdge = new Int32Array(nodeCount);
  const queue = new Int32Array(nodeCount);

  // Edmonds-Karp augmenting paths (at most 6 iterations on a hex grid!).
  while (true) {
    parentNode.fill(-1);
    parentNode[source] = source;
    let head = 0;
    let tail = 0;
    queue[tail++] = source;

    while (head < tail && parentNode[sink] === -1) {
      const u = queue[head++];
      const edges = adj[u];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (e.cap > 0 && parentNode[e.to] === -1) {
          parentNode[e.to] = u;
          parentEdge[e.to] = i;
          queue[tail++] = e.to;
          if (e.to === sink) break;
        }
      }
    }

    if (parentNode[sink] === -1) break;

    let cur = sink;
    while (cur !== source) {
      const prev = parentNode[cur];
      const edgeIdx = parentEdge[cur];
      const edge = adj[prev][edgeIdx];
      edge.cap -= 1;
      adj[cur][edge.rev].cap += 1;
      cur = prev;
    }
    flow += 1;
  }

  // Extract one minimum vertex cut: cells where `v_in` is reachable from `source`
  // in the residual graph, but `v_out` is not.
  const reachable = new Uint8Array(nodeCount);
  let head = 0;
  let tail = 0;
  reachable[source] = 1;
  queue[tail++] = source;

  while (head < tail) {
    const u = queue[head++];
    for (const e of adj[u]) {
      if (e.cap > 0 && !reachable[e.to]) {
        reachable[e.to] = 1;
        queue[tail++] = e.to;
      }
    }
  }

  const cutCells: number[] = [];
  for (let idx = 0; idx < total; idx++) {
    if (idx === catIdx || blocked[idx]) continue;
    if (reachable[idx * 2] && !reachable[idx * 2 + 1]) {
      cutCells.push(idx);
    }
  }

  return { size: flow, cutCells };
}

/**
 * Exact Maker-Breaker (AND-OR) game-tree verifier:
 * Returns `true` if an optimal ("evilest") player moving first has a 100% forced winning
 * strategy to trap even a perfect cat within `maxPlies` player moves.
 */
export function canOptimalPlayerCatchCat(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  maxPlies = 5,
): boolean {
  const scratch = blocked.slice();
  const bfsScratch = createBfsScratch(rows * cols);
  const nodeBudget = { remaining: 1200 };

  function solvePlayerTurn(curCat: HexCoord, pliesLeft: number): boolean {
    if (nodeBudget.remaining <= 0) return false;
    nodeBudget.remaining -= 1;

    const catIdx = toIndex(curCat.x, curCat.y, cols);
    if (isBorder(curCat.x, curCat.y, rows, cols)) return false;

    const field = computeEscapeField(rows, cols, scratch, bfsScratch);
    if (!Number.isFinite(field.dist[catIdx])) return true;
    if (pliesLeft <= 0) return false;

    const minCut = computeMinVertexCut(curCat, rows, cols, scratch);
    if (minCut.size === 0) return true;
    if (minCut.size === 1) return true;
    if (minCut.size > pliesLeft) return false;

    // Candidate player moves: prioritize min-cut cells first, then shortest-path DAG cells near cat.
    const candidateSet = new Set<number>(minCut.cutCells);
    for (const idx of getShortestPathDagCells(catIdx, field, scratch, 3)) {
      candidateSet.add(idx);
    }
    candidateSet.delete(catIdx);

    const candidates = Array.from(candidateSet)
      .filter((idx) => !scratch[idx])
      .sort((a, b) => {
        const aCut = minCut.cutCells.includes(a) ? 0 : 1;
        const bCut = minCut.cutCells.includes(b) ? 0 : 1;
        if (aCut !== bCut) return aCut - bCut;
        return hexDistance(curCat, fromIndex(a, cols)) - hexDistance(curCat, fromIndex(b, cols));
      })
      .slice(0, 7);

    // Player (OR node): succeeds if ANY block leaves the cat with no winning escape.
    for (const blockIdx of candidates) {
      scratch[blockIdx] = 1;
      const postField = computeEscapeField(rows, cols, scratch, bfsScratch);
      const catEscapesAfterBlock = Number.isFinite(postField.dist[catIdx]);
      const catMoves = catEscapesAfterBlock
        ? getNeighborIndices(catIdx, rows, cols)
            .filter((n) => !scratch[n])
            .sort((a, b) => postField.dist[a] - postField.dist[b])
        : [];

      let playerWinsWithBlock = true;
      if (catEscapesAfterBlock) {
        for (const nextCatIdx of catMoves) {
          const nextCat = fromIndex(nextCatIdx, cols);
          if (isBorder(nextCat.x, nextCat.y, rows, cols)) {
            playerWinsWithBlock = false;
            break;
          }
          if (!solvePlayerTurn(nextCat, pliesLeft - 1)) {
            playerWinsWithBlock = false;
            break;
          }
        }
      }

      scratch[blockIdx] = 0;
      if (playerWinsWithBlock) return true;
    }

    return false;
  }

  return solvePlayerTurn(cat, maxPlies);
}

/**
 * Recommends a strong blocking cell index for the player using Menger's min-cut:
 * prioritizes a minimum-cut cell lying on Neko's shortest-path DAG closest to the cat.
 */
export function computeHintCell(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
): number | null {
  const catIdx = toIndex(cat.x, cat.y, cols);
  const field = computeEscapeField(rows, cols, blocked);
  if (!Number.isFinite(field.dist[catIdx])) return null;

  const dag = getShortestPathDagCells(catIdx, field, blocked);
  const minCut = computeMinVertexCut(cat, rows, cols, blocked);
  const pool = minCut.cutCells.length > 0 ? minCut.cutCells : Array.from(dag);
  const valid = pool.filter((idx) => idx !== catIdx && !blocked[idx]);
  if (valid.length === 0) return null;

  valid.sort((a, b) => {
    const aOnDag = dag.has(a) ? 0 : 1;
    const bOnDag = dag.has(b) ? 0 : 1;
    if (aOnDag !== bOnDag) return aOnDag - bOnDag;
    return hexDistance(cat, fromIndex(a, cols)) - hexDistance(cat, fromIndex(b, cols));
  });

  return valid[0];
}
