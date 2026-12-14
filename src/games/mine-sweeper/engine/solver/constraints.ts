import { forEachNeighbor } from "../board";

export interface FrontierConstraint {
  clueIdx: number;
  cells: number[];
  mines: number;
}

export interface FrontierExtraction {
  constraints: FrontierConstraint[];
  frontierVars: Set<number>;
  interiorVars: number[];
  remainingMines: number;
}

/**
 * Extracts active numeric frontier equations from the current board state.
 * Note: Uses only player-visible state (revealed + flagged) — never peeks at hidden mines.
 */
export function extractFrontier(
  rows: number,
  cols: number,
  minesCount: number,
  counts: Uint8Array,
  revealed: Uint8Array,
  flagged: Uint8Array,
  knownSafe?: Set<number>,
  knownMines?: Set<number>,
): FrontierExtraction {
  const total = rows * cols;
  const constraints: FrontierConstraint[] = [];
  const frontierVars = new Set<number>();

  let totalFlaggedOrKnownMines = 0;
  for (let i = 0; i < total; i++) {
    if (flagged[i] === 1 || knownMines?.has(i)) {
      totalFlaggedOrKnownMines++;
    }
  }

  for (let i = 0; i < total; i++) {
    if (revealed[i] === 0) continue;
    const clue = counts[i];
    if (clue === 0) continue;

    let adjMines = 0;
    const unknown: number[] = [];
    forEachNeighbor(i, rows, cols, (nIdx) => {
      if (revealed[nIdx] === 1) return;
      if (flagged[nIdx] === 1 || knownMines?.has(nIdx)) {
        adjMines++;
      } else if (!knownSafe?.has(nIdx)) {
        unknown.push(nIdx);
      }
    });

    if (unknown.length > 0) {
      const rem = clue - adjMines;
      if (rem >= 0 && rem <= unknown.length) {
        constraints.push({ clueIdx: i, cells: unknown, mines: rem });
        for (const u of unknown) frontierVars.add(u);
      }
    }
  }

  const interiorVars: number[] = [];
  for (let i = 0; i < total; i++) {
    if (
      revealed[i] === 0 &&
      flagged[i] === 0 &&
      !knownSafe?.has(i) &&
      !knownMines?.has(i) &&
      !frontierVars.has(i)
    ) {
      interiorVars.push(i);
    }
  }

  return {
    constraints,
    frontierVars,
    interiorVars,
    remainingMines: Math.max(0, minesCount - totalFlaggedOrKnownMines),
  };
}

/**
 * Stage 1: Single-cell local deduction rules.
 */
export function runStage1Local(constraints: FrontierConstraint[]): {
  safe: Set<number>;
  mines: Set<number>;
} {
  const safe = new Set<number>();
  const mines = new Set<number>();

  for (const c of constraints) {
    if (c.mines === 0) {
      for (const cell of c.cells) safe.add(cell);
    } else if (c.mines === c.cells.length) {
      for (const cell of c.cells) mines.add(cell);
    }
  }

  return { safe, mines };
}

function isSubset(small: number[], bigSet: Set<number>): boolean {
  for (let i = 0; i < small.length; i++) {
    if (!bigSet.has(small[i])) return false;
  }
  return true;
}

/**
 * Stage 2: Pairwise subset reduction (solves 1-2-1, 1-2-2-1, wall patterns, etc.).
 */
export function runStage2Subset(constraints: FrontierConstraint[]): {
  safe: Set<number>;
  mines: Set<number>;
} {
  const safe = new Set<number>();
  const mines = new Set<number>();

  // Index constraints by cell so we only compare overlapping equations.
  const byCell = new Map<number, number[]>();
  const cellSets = constraints.map((c) => new Set(c.cells));

  for (let i = 0; i < constraints.length; i++) {
    for (const cell of constraints[i].cells) {
      let list = byCell.get(cell);
      if (!list) {
        list = [];
        byCell.set(cell, list);
      }
      list.push(i);
    }
  }

  const checkedPairs = new Set<number>();
  const n = constraints.length;

  for (let i = 0; i < n; i++) {
    const a = constraints[i];
    if (a.cells.length === 0) continue;
    const candidates = byCell.get(a.cells[0]);
    if (!candidates) continue;

    for (const j of candidates) {
      if (i === j) continue;
      const pairKey = i * n + j;
      if (checkedPairs.has(pairKey)) continue;
      checkedPairs.add(pairKey);

      const b = constraints[j];
      if (a.cells.length >= b.cells.length) continue;
      if (!isSubset(a.cells, cellSets[j])) continue;

      const diffMines = b.mines - a.mines;
      const diffCount = b.cells.length - a.cells.length;

      if (diffMines === 0) {
        for (const cell of b.cells) {
          if (!cellSets[i].has(cell)) safe.add(cell);
        }
      } else if (diffMines === diffCount) {
        for (const cell of b.cells) {
          if (!cellSets[i].has(cell)) mines.add(cell);
        }
      }
    }
  }

  return { safe, mines };
}

export interface FrontierComponent {
  vars: number[];
  constraints: FrontierConstraint[];
}

/**
 * Splits frontier constraints into independent connected components.
 */
export function splitComponents(constraints: FrontierConstraint[]): FrontierComponent[] {
  const n = constraints.length;
  if (n === 0) return [];

  const varToConstraints = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    for (const cell of constraints[i].cells) {
      let list = varToConstraints.get(cell);
      if (!list) {
        list = [];
        varToConstraints.set(cell, list);
      }
      list.push(i);
    }
  }

  const visited = new Uint8Array(n);
  const components: FrontierComponent[] = [];

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    const compConstraints: FrontierConstraint[] = [];
    const compVarsSet = new Set<number>();
    const queue = [i];
    visited[i] = 1;

    while (queue.length > 0) {
      const curIdx = queue.pop()!;
      const c = constraints[curIdx];
      compConstraints.push(c);
      for (const cell of c.cells) {
        compVarsSet.add(cell);
        const neighbors = varToConstraints.get(cell);
        if (!neighbors) continue;
        for (const nIdx of neighbors) {
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }

    components.push({
      vars: Array.from(compVarsSet),
      constraints: compConstraints,
    });
  }

  return components;
}
