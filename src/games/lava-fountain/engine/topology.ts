import type { Topology, TotemBoardConfig } from "./types";

const CROSS_DELTAS: readonly [number, number][] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAGONAL_DELTAS: readonly [number, number][] = [
  [0, 0],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const BURST_DELTAS: readonly [number, number][] = [
  [0, 0],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const MAX_TOPOLOGY_CACHE = 16;
const neighborTableCache = new Map<string, readonly (readonly number[])[]>();

function configKey(config: TotemBoardConfig): string {
  return `${config.rows}x${config.cols}:${config.topology}:${config.wrap ? 1 : 0}`;
}

export function getTopologyDeltas(topology: Topology): readonly [number, number][] {
  switch (topology) {
    case "cross":
      return CROSS_DELTAS;
    case "diagonal":
      return DIAGONAL_DELTAS;
    case "burst":
      return BURST_DELTAS;
  }
}

export function getAffectedIndices(index: number, config: TotemBoardConfig): number[] {
  const { rows, cols, topology, wrap } = config;
  const r = Math.floor(index / cols);
  const c = index % cols;
  const deltas = getTopologyDeltas(topology);
  const result: number[] = [];

  if (!wrap) {
    for (let i = 0; i < deltas.length; i++) {
      const nr = r + deltas[i][0];
      const nc = c + deltas[i][1];
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        result.push(nr * cols + nc);
      }
    }
    return result;
  }

  for (let i = 0; i < deltas.length; i++) {
    const nr = (((r + deltas[i][0]) % rows) + rows) % rows;
    const nc = (((c + deltas[i][1]) % cols) + cols) % cols;
    const ni = nr * cols + nc;
    if (!result.includes(ni)) {
      result.push(ni);
    }
  }

  return result;
}

/**
 * Zero-allocation neighbor iteration for hot gameplay and matrix-building paths.
 */
export function forEachAffectedIndex(
  index: number,
  config: TotemBoardConfig,
  visit: (ni: number) => void,
): void {
  const { rows, cols, topology, wrap } = config;
  const r = Math.floor(index / cols);
  const c = index % cols;
  const deltas = getTopologyDeltas(topology);

  if (!wrap) {
    for (let i = 0; i < deltas.length; i++) {
      const nr = r + deltas[i][0];
      const nc = c + deltas[i][1];
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        visit(nr * cols + nc);
      }
    }
    return;
  }

  // For rows >= 3 && cols >= 3, all 9 BURST_DELTAS produce distinct wrapped coordinates.
  if (rows >= 3 && cols >= 3) {
    for (let i = 0; i < deltas.length; i++) {
      const nr = (((r + deltas[i][0]) % rows) + rows) % rows;
      const nc = (((c + deltas[i][1]) % cols) + cols) % cols;
      visit(nr * cols + nc);
    }
    return;
  }

  // Tiny boards (rows <= 2 or cols <= 2) with wrap can collide; track up to 9 seen indices.
  let seenMask = 0;
  for (let i = 0; i < deltas.length; i++) {
    const nr = (((r + deltas[i][0]) % rows) + rows) % rows;
    const nc = (((c + deltas[i][1]) % cols) + cols) % cols;
    const ni = nr * cols + nc;
    const bit = 1 << ni;
    if ((seenMask & bit) === 0) {
      seenMask |= bit;
      visit(ni);
    }
  }
}

export function buildNeighborTable(config: TotemBoardConfig): number[][] {
  const total = config.rows * config.cols;
  const table: number[][] = Array.from({ length: total });
  for (let i = 0; i < total; i++) {
    table[i] = getAffectedIndices(i, config);
  }
  return table;
}

/**
 * Returns a cached immutable neighbor table for the given board configuration
 * using a bounded 16-entry LRU cache.
 */
export function getCachedNeighborTable(config: TotemBoardConfig): readonly (readonly number[])[] {
  const key = configKey(config);
  const cached = neighborTableCache.get(key);
  if (cached) {
    neighborTableCache.delete(key);
    neighborTableCache.set(key, cached);
    return cached;
  }
  const table = buildNeighborTable(config);
  if (neighborTableCache.size >= MAX_TOPOLOGY_CACHE) {
    const oldestKey = neighborTableCache.keys().next().value;
    if (oldestKey !== undefined) neighborTableCache.delete(oldestKey);
  }
  neighborTableCache.set(key, table);
  return table;
}
