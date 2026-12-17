import { createRng } from "@/lib/prng";
import type { PresetId, PresetSpec } from "./types";

export const MIN_DIM = 5;
export const MAX_DIM = 50;
export const CANVAS_CELL_THRESHOLD = 600;

export const PRESETS: Record<Exclude<PresetId, "custom">, PresetSpec> = {
  beginner: {
    id: "beginner",
    labelKey: "game.mineSweeper.preset.beginner",
    shortLabelKey: "game.mineSweeper.preset.beginnerShort",
    rows: 9,
    cols: 9,
    mines: 10,
  },
  intermediate: {
    id: "intermediate",
    labelKey: "game.mineSweeper.preset.intermediate",
    shortLabelKey: "game.mineSweeper.preset.intermediateShort",
    rows: 16,
    cols: 16,
    mines: 40,
  },
  expert: {
    id: "expert",
    labelKey: "game.mineSweeper.preset.expert",
    shortLabelKey: "game.mineSweeper.preset.expertShort",
    rows: 16,
    cols: 30,
    mines: 99,
  },
};

export const PRESET_LIST: readonly PresetSpec[] = [
  PRESETS.beginner,
  PRESETS.intermediate,
  PRESETS.expert,
];

export function clampDim(n: number): number {
  if (!Number.isFinite(n)) return PRESETS.beginner.rows;
  return Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(n)));
}

/**
 * Maximum mines that still allow a safe 3x3 opening zone around any first click.
 */
export function maxMinesForBoard(rows: number, cols: number): number {
  const total = rows * cols;
  return Math.max(1, Math.min(total - 9, Math.floor(total * 0.35)));
}

export function clampMines(mines: number, rows: number, cols: number): number {
  if (!Number.isFinite(mines)) return PRESETS.beginner.mines;
  return Math.max(1, Math.min(maxMinesForBoard(rows, cols), Math.round(mines)));
}

export function detectPreset(rows: number, cols: number, mines: number): PresetId {
  for (const spec of PRESET_LIST) {
    if (spec.rows === rows && spec.cols === cols && spec.mines === mines) {
      return spec.id;
    }
  }
  return "custom";
}

export function toIndex(x: number, y: number, cols: number): number {
  return y * cols + x;
}

export function fromIndex(idx: number, cols: number): { x: number; y: number } {
  return { x: idx % cols, y: Math.floor(idx / cols) };
}

export function forEachNeighbor(
  idx: number,
  rows: number,
  cols: number,
  fn: (nIdx: number) => void,
): void {
  const x = idx % cols;
  const y = Math.floor(idx / cols);
  const yMin = y > 0 ? y - 1 : 0;
  const yMax = y + 1 < rows ? y + 1 : rows - 1;
  const xMin = x > 0 ? x - 1 : 0;
  const xMax = x + 1 < cols ? x + 1 : cols - 1;

  for (let ny = yMin; ny <= yMax; ny++) {
    const rowOff = ny * cols;
    for (let nx = xMin; nx <= xMax; nx++) {
      if (nx === x && ny === y) continue;
      fn(rowOff + nx);
    }
  }
}

export function getNeighbors(idx: number, rows: number, cols: number): number[] {
  const out: number[] = [];
  forEachNeighbor(idx, rows, cols, (nIdx) => out.push(nIdx));
  return out;
}

export function computeCounts(mines: Uint8Array, rows: number, cols: number): Uint8Array {
  const counts = new Uint8Array(rows * cols);
  for (let i = 0; i < mines.length; i++) {
    if (mines[i] === 0) continue;
    forEachNeighbor(i, rows, cols, (nIdx) => {
      counts[nIdx]++;
    });
  }
  return counts;
}

/**
 * Generates a minefield with a guaranteed safe 3x3 zone centered on `safeIdx`.
 */
export function generateRandomMines(
  rows: number,
  cols: number,
  minesCount: number,
  seed: number,
  safeIdx: number,
): Uint8Array {
  const total = rows * cols;
  const excluded = new Uint8Array(total);
  if (safeIdx >= 0 && safeIdx < total) {
    excluded[safeIdx] = 1;
    forEachNeighbor(safeIdx, rows, cols, (nIdx) => {
      excluded[nIdx] = 1;
    });
  }

  const pool: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!excluded[i]) pool.push(i);
  }

  const rng = createRng(seed);
  const target = Math.min(minesCount, pool.length);
  // Partial Fisher-Yates shuffle for O(minesCount) deterministic selection
  for (let i = 0; i < target; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const mines = new Uint8Array(total);
  for (let i = 0; i < target; i++) {
    mines[pool[i]] = 1;
  }
  return mines;
}

/**
 * Computes Bechtel's Board Benchmark Value (3BV):
 * minimum left-clicks needed to solve the board without flags.
 */
export function compute3BV(
  mines: Uint8Array,
  counts: Uint8Array,
  rows: number,
  cols: number,
): number {
  const total = rows * cols;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let threeBv = 0;

  // 1. Count each connected zero-opening (including its numbered border) as 1 click.
  for (let i = 0; i < total; i++) {
    if (mines[i] === 1 || counts[i] !== 0 || visited[i] === 1) continue;
    threeBv++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;

    while (head < tail) {
      const cur = queue[head++];
      forEachNeighbor(cur, rows, cols, (nIdx) => {
        if (mines[nIdx] === 1 || visited[nIdx] === 1) return;
        visited[nIdx] = 1;
        if (counts[nIdx] === 0) {
          queue[tail++] = nIdx;
        }
      });
    }
  }

  // 2. Count every remaining unvisited non-mine numbered cell as 1 click.
  for (let i = 0; i < total; i++) {
    if (mines[i] === 0 && visited[i] === 0) {
      threeBv++;
    }
  }

  return threeBv;
}

/**
 * Iterative BFS flood-reveal starting from `startIdx`, mutating `revealed` in place
 * and returning the number of newly revealed cells.
 */
export function floodReveal(
  startIdx: number,
  rows: number,
  cols: number,
  counts: Uint8Array,
  revealed: Uint8Array,
  flagged?: Uint8Array,
  mines?: Uint8Array,
): number {
  if (
    revealed[startIdx] === 1 ||
    (flagged && flagged[startIdx] === 1) ||
    (mines && mines[startIdx] === 1)
  ) {
    return 0;
  }

  const queue = new Int32Array(rows * cols);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  revealed[startIdx] = 1;
  let newlyRevealed = 1;

  while (head < tail) {
    const cur = queue[head++];
    if (counts[cur] !== 0) continue;
    forEachNeighbor(cur, rows, cols, (nIdx) => {
      if (
        revealed[nIdx] === 1 ||
        (flagged && flagged[nIdx] === 1) ||
        (mines && mines[nIdx] === 1)
      ) {
        return;
      }
      revealed[nIdx] = 1;
      newlyRevealed++;
      if (counts[nIdx] === 0) {
        queue[tail++] = nIdx;
      }
    });
  }

  return newlyRevealed;
}
