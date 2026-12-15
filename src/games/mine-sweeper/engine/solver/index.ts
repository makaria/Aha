import { fromIndex } from "../board";
import type {
  LossDiagnosis,
  MineSweeperState,
  SolverAnalysis,
  SolverHint,
  SolverStep,
} from "../types";
import { runDeductionPass } from "./pipeline";

export { generateNoGuessMines } from "./noGuess";

function coordLabel(idx: number, cols: number): string {
  const { x, y } = fromIndex(idx, cols);
  return `(${x + 1}, ${y + 1})`;
}

/**
 * Runs the full 3-stage CSP Tank Solver on the current player-visible board state.
 * Never inspects hidden mine positions — 100% honest deduction.
 */
export function analyzeBoard(state: MineSweeperState): SolverAnalysis {
  if (state.status !== "playing" || !state.generated) {
    return {
      safeCells: new Set(),
      mineCells: new Set(),
      probabilities: new Map(),
      interiorProbability: null,
      budgetExceeded: false,
      hint: null,
      steps: [],
    };
  }

  const pass = runDeductionPass(state);
  const {
    safeCells,
    mineCells,
    stage1Safe,
    stage1Mines,
    stage2Safe,
    stage2Mines,
    stage3Safe,
    stage3Mines,
    probabilities,
    interiorProbability,
    budgetExceeded,
    interiorVars,
  } = pass;

  let s3Detail = "Enumerated valid frontier assignments to compute exact mine probabilities.";
  if (stage3Safe.length > 0 || stage3Mines.length > 0) {
    s3Detail = `Global backtracking deduced ${stage3Safe.length} guaranteed safe tile${stage3Safe.length === 1 ? "" : "s"} and ${stage3Mines.length} mine${stage3Mines.length === 1 ? "" : "s"}.`;
  } else if (budgetExceeded) {
    s3Detail = "Large frontier exceeded backtracking budget; showing local probability estimates.";
  }

  const steps: SolverStep[] = [
    {
      stage: 1,
      title: "Local Rules",
      detail:
        stage1Safe.size > 0 || stage1Mines.size > 0
          ? `Found ${stage1Safe.size} safe tile${stage1Safe.size === 1 ? "" : "s"} and ${stage1Mines.size} mine${stage1Mines.size === 1 ? "" : "s"} directly from satisfied clues.`
          : "No single-clue deductions available.",
      safeCells: Array.from(stage1Safe),
      mineCells: Array.from(stage1Mines),
    },
    {
      stage: 2,
      title: "Subset Equations",
      detail:
        stage2Safe.size > 0 || stage2Mines.size > 0
          ? `Coupled clue differences (e.g. 1-2-1) deduced ${stage2Safe.size} safe tile${stage2Safe.size === 1 ? "" : "s"} and ${stage2Mines.size} mine${stage2Mines.size === 1 ? "" : "s"}.`
          : "No subset-difference deductions on overlapping clues.",
      safeCells: Array.from(stage2Safe),
      mineCells: Array.from(stage2Mines),
    },
    {
      stage: 3,
      title: "Tank Backtracking",
      detail: s3Detail,
      safeCells: stage3Safe,
      mineCells: stage3Mines,
    },
  ];

  // Pick best Hint: guaranteed safe (earliest stage) > guaranteed mine > lowest-risk guess
  let hint: SolverHint | null = null;
  if (stage1Safe.size > 0) {
    const idx = stage1Safe.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "reveal",
      probability: 0,
      stage: 1,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% safe by local clue count.`,
    };
  } else if (stage2Safe.size > 0) {
    const idx = stage2Safe.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "reveal",
      probability: 0,
      stage: 2,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% safe by subset equation reduction.`,
    };
  } else if (stage3Safe.length > 0) {
    const idx = stage3Safe[0];
    hint = {
      cellIdx: idx,
      action: "reveal",
      probability: 0,
      stage: 3,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% safe by global mine-count backtracking.`,
    };
  } else if (stage1Mines.size > 0) {
    const idx = stage1Mines.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 1,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% a mine by local clue count.`,
    };
  } else if (stage2Mines.size > 0) {
    const idx = stage2Mines.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 2,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% a mine by subset reduction.`,
    };
  } else if (stage3Mines.length > 0) {
    const idx = stage3Mines[0];
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 3,
      reason: `Tile ${coordLabel(idx, state.cols)} is 100% a mine by global backtracking.`,
    };
  } else {
    let bestIdx: number | null = null;
    let bestProb = 1.1;

    for (const [cell, p] of probabilities) {
      if (state.revealed[cell] === 0 && state.flagged[cell] === 0 && p < bestProb) {
        bestProb = p;
        bestIdx = cell;
      }
    }
    if (interiorProbability !== null && interiorVars.length > 0 && interiorProbability < bestProb) {
      bestProb = interiorProbability;
      bestIdx = interiorVars[0];
    }

    if (bestIdx !== null) {
      const safePct = Math.round((1 - bestProb) * 100);
      hint = {
        cellIdx: bestIdx,
        action: "reveal",
        probability: bestProb,
        stage: 3,
        reason: `No guaranteed move — tile ${coordLabel(bestIdx, state.cols)} has the best survival odds (${safePct}%).`,
      };
    }
  }

  return {
    safeCells,
    mineCells,
    probabilities,
    interiorProbability,
    budgetExceeded,
    hint,
    steps,
  };
}

/**
 * Post-loss diagnosis: tells the player whether a guaranteed safe tile existed before their fatal click.
 */
export function diagnoseLoss(stateBeforeClick: MineSweeperState): LossDiagnosis {
  const analysis = analyzeBoard(stateBeforeClick);
  if (analysis.safeCells.size > 0) {
    const n = analysis.safeCells.size;
    return {
      wasLogicalMiss: true,
      safeCount: n,
      bestSurvivalPct: 100,
      summary: `Logical miss — ${n} guaranteed safe tile${n === 1 ? "" : "s"} ${n === 1 ? "was" : "were"} available.`,
    };
  }

  let bestMineProb = 1.1;
  for (const [cell, p] of analysis.probabilities) {
    if (
      stateBeforeClick.revealed[cell] === 0 &&
      stateBeforeClick.flagged[cell] === 0 &&
      p < bestMineProb
    ) {
      bestMineProb = p;
    }
  }
  if (analysis.interiorProbability !== null && analysis.interiorProbability < bestMineProb) {
    bestMineProb = analysis.interiorProbability;
  }
  const resolvedMineProb = bestMineProb <= 1 ? bestMineProb : 0.5;
  const bestSurvivalPct = Math.round((1 - resolvedMineProb) * 100);
  return {
    wasLogicalMiss: false,
    safeCount: 0,
    bestSurvivalPct,
    summary: `Forced guess — best available survival odds were ${bestSurvivalPct}%.`,
  };
}
