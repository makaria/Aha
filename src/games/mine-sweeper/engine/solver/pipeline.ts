import { extractFrontier, runStage1Local, runStage2Subset } from "./constraints";
import { runStage3Tank } from "./tank";

export interface DeductionBoardView {
  rows: number;
  cols: number;
  minesCount: number;
  counts: Uint8Array;
  revealed: Uint8Array;
  flagged: Uint8Array;
}

export interface DeductionOptions {
  /** Stop as soon as an earlier stage yields any safe/mine deduction (fast path for No-Guess). */
  stopAfterFirstProgress?: boolean;
  /** Maximum connected-component size for Stage 3 Tank backtracking. */
  maxComponentVars?: number;
}

export interface DeductionPassResult {
  safeCells: Set<number>;
  mineCells: Set<number>;
  stage1Safe: Set<number>;
  stage1Mines: Set<number>;
  stage2Safe: Set<number>;
  stage2Mines: Set<number>;
  stage3Safe: number[];
  stage3Mines: number[];
  probabilities: Map<number, number>;
  interiorProbability: number | null;
  budgetExceeded: boolean;
  frontierVars: Set<number>;
  interiorVars: number[];
}

/**
 * Single deep 3-stage CSP deduction pass shared by `analyzeBoard` and `generateNoGuessMines`.
 * Runs Stage 1 (Local) -> Stage 2 (Subset) -> Stage 3 (Tank Backtracking + interior coupling).
 */
export function runDeductionPass(
  view: DeductionBoardView,
  options: DeductionOptions = {},
): DeductionPassResult {
  const { stopAfterFirstProgress = false, maxComponentVars } = options;
  const { rows, cols, minesCount, counts, revealed, flagged } = view;

  const safeCells = new Set<number>();
  const mineCells = new Set<number>();
  const probabilities = new Map<number, number>();

  const ext1 = extractFrontier(rows, cols, minesCount, counts, revealed, flagged);
  const s1 = runStage1Local(ext1.constraints);
  for (const s of s1.safe) {
    safeCells.add(s);
    probabilities.set(s, 0);
  }
  for (const m of s1.mines) {
    mineCells.add(m);
    probabilities.set(m, 1);
  }

  if (stopAfterFirstProgress && (s1.safe.size > 0 || s1.mines.size > 0)) {
    return {
      safeCells,
      mineCells,
      stage1Safe: s1.safe,
      stage1Mines: s1.mines,
      stage2Safe: new Set(),
      stage2Mines: new Set(),
      stage3Safe: [],
      stage3Mines: [],
      probabilities,
      interiorProbability: null,
      budgetExceeded: false,
      frontierVars: ext1.frontierVars,
      interiorVars: ext1.interiorVars,
    };
  }

  // Stage 2: Subset reduction on remaining unresolved frontier
  const ext2 =
    s1.safe.size > 0 || s1.mines.size > 0
      ? extractFrontier(rows, cols, minesCount, counts, revealed, flagged, safeCells, mineCells)
      : ext1;
  const s2 = runStage2Subset(ext2.constraints);
  for (const s of s2.safe) {
    safeCells.add(s);
    probabilities.set(s, 0);
  }
  for (const m of s2.mines) {
    mineCells.add(m);
    probabilities.set(m, 1);
  }

  if (stopAfterFirstProgress && (s2.safe.size > 0 || s2.mines.size > 0)) {
    return {
      safeCells,
      mineCells,
      stage1Safe: s1.safe,
      stage1Mines: s1.mines,
      stage2Safe: s2.safe,
      stage2Mines: s2.mines,
      stage3Safe: [],
      stage3Mines: [],
      probabilities,
      interiorProbability: null,
      budgetExceeded: false,
      frontierVars: ext2.frontierVars,
      interiorVars: ext2.interiorVars,
    };
  }

  // Stage 3: Connected-Component Tank Solver + global remaining-mine interior coupling
  const ext3 =
    s2.safe.size > 0 || s2.mines.size > 0
      ? extractFrontier(rows, cols, minesCount, counts, revealed, flagged, safeCells, mineCells)
      : ext2;
  const s3 = runStage3Tank(
    ext3.constraints,
    ext3.interiorVars.length,
    ext3.remainingMines,
    maxComponentVars,
  );

  for (const [cell, p] of s3.probabilities) {
    probabilities.set(cell, p);
  }

  const stage3Safe: number[] = [];
  const stage3Mines: number[] = [];
  for (const s of s3.safe) {
    safeCells.add(s);
    stage3Safe.push(s);
  }
  for (const m of s3.mines) {
    mineCells.add(m);
    stage3Mines.push(m);
  }
  if (s3.interiorExact && s3.interiorProbability === 0) {
    for (const iv of ext3.interiorVars) {
      safeCells.add(iv);
      probabilities.set(iv, 0);
      stage3Safe.push(iv);
    }
  } else if (s3.interiorExact && s3.interiorProbability === 1) {
    for (const iv of ext3.interiorVars) {
      mineCells.add(iv);
      probabilities.set(iv, 1);
      stage3Mines.push(iv);
    }
  }

  return {
    safeCells,
    mineCells,
    stage1Safe: s1.safe,
    stage1Mines: s1.mines,
    stage2Safe: s2.safe,
    stage2Mines: s2.mines,
    stage3Safe,
    stage3Mines,
    probabilities,
    interiorProbability: s3.interiorProbability,
    budgetExceeded: s3.budgetExceeded,
    frontierVars: ext3.frontierVars,
    interiorVars: ext3.interiorVars,
  };
}
