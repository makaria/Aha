import type { Message } from "@/i18n/catalog.types";
import { msg, plural } from "@/i18n/messages";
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

const PAIR_DETAIL_KEYS = {
  stage1: {
    oneOne: "game.mineSweeper.solver.stage1.found.safeOneMineOne",
    oneOther: "game.mineSweeper.solver.stage1.found.safeOneMineOther",
    otherOne: "game.mineSweeper.solver.stage1.found.safeOtherMineOne",
    otherOther: "game.mineSweeper.solver.stage1.found.safeOtherMineOther",
  },
  stage2: {
    oneOne: "game.mineSweeper.solver.stage2.found.safeOneMineOne",
    oneOther: "game.mineSweeper.solver.stage2.found.safeOneMineOther",
    otherOne: "game.mineSweeper.solver.stage2.found.safeOtherMineOne",
    otherOther: "game.mineSweeper.solver.stage2.found.safeOtherMineOther",
  },
  stage3: {
    oneOne: "game.mineSweeper.solver.stage3.deduced.safeOneMineOne",
    oneOther: "game.mineSweeper.solver.stage3.deduced.safeOneMineOther",
    otherOne: "game.mineSweeper.solver.stage3.deduced.safeOtherMineOne",
    otherOther: "game.mineSweeper.solver.stage3.deduced.safeOtherMineOther",
  },
} as const;

type PairDetailBucket = (typeof PAIR_DETAIL_KEYS)[keyof typeof PAIR_DETAIL_KEYS];
type PairDetailKey = PairDetailBucket[keyof PairDetailBucket];

function pairDetailKey(
  stage: keyof typeof PAIR_DETAIL_KEYS,
  safe: number,
  mine: number,
): PairDetailKey {
  const bucket = PAIR_DETAIL_KEYS[stage];
  if (safe === 1) return mine === 1 ? bucket.oneOne : bucket.oneOther;
  return mine === 1 ? bucket.otherOne : bucket.otherOther;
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

  let s3Detail: Message = msg("game.mineSweeper.solver.stage3.enumerated");
  if (stage3Safe.length > 0 || stage3Mines.length > 0) {
    s3Detail = msg(pairDetailKey("stage3", stage3Safe.length, stage3Mines.length), {
      safe: stage3Safe.length,
      mine: stage3Mines.length,
    });
  } else if (budgetExceeded) {
    s3Detail = msg("game.mineSweeper.solver.stage3.exceeded");
  }

  const steps: SolverStep[] = [
    {
      stage: 1,
      titleKey: "game.mineSweeper.solver.stage1.title",
      detail:
        stage1Safe.size > 0 || stage1Mines.size > 0
          ? msg(pairDetailKey("stage1", stage1Safe.size, stage1Mines.size), {
              safe: stage1Safe.size,
              mine: stage1Mines.size,
            })
          : msg("game.mineSweeper.solver.stage1.none"),
      safeCells: Array.from(stage1Safe),
      mineCells: Array.from(stage1Mines),
    },
    {
      stage: 2,
      titleKey: "game.mineSweeper.solver.stage2.title",
      detail:
        stage2Safe.size > 0 || stage2Mines.size > 0
          ? msg(pairDetailKey("stage2", stage2Safe.size, stage2Mines.size), {
              safe: stage2Safe.size,
              mine: stage2Mines.size,
            })
          : msg("game.mineSweeper.solver.stage2.none"),
      safeCells: Array.from(stage2Safe),
      mineCells: Array.from(stage2Mines),
    },
    {
      stage: 3,
      titleKey: "game.mineSweeper.solver.stage3.title",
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
      reason: msg("game.mineSweeper.solver.hint.safe.local", {
        coord: coordLabel(idx, state.cols),
      }),
    };
  } else if (stage2Safe.size > 0) {
    const idx = stage2Safe.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "reveal",
      probability: 0,
      stage: 2,
      reason: msg("game.mineSweeper.solver.hint.safe.subset", {
        coord: coordLabel(idx, state.cols),
      }),
    };
  } else if (stage3Safe.length > 0) {
    const idx = stage3Safe[0];
    hint = {
      cellIdx: idx,
      action: "reveal",
      probability: 0,
      stage: 3,
      reason: msg("game.mineSweeper.solver.hint.safe.global", {
        coord: coordLabel(idx, state.cols),
      }),
    };
  } else if (stage1Mines.size > 0) {
    const idx = stage1Mines.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 1,
      reason: msg("game.mineSweeper.solver.hint.mine.local", {
        coord: coordLabel(idx, state.cols),
      }),
    };
  } else if (stage2Mines.size > 0) {
    const idx = stage2Mines.values().next().value!;
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 2,
      reason: msg("game.mineSweeper.solver.hint.mine.subset", {
        coord: coordLabel(idx, state.cols),
      }),
    };
  } else if (stage3Mines.length > 0) {
    const idx = stage3Mines[0];
    hint = {
      cellIdx: idx,
      action: "flag",
      probability: 1,
      stage: 3,
      reason: msg("game.mineSweeper.solver.hint.mine.global", {
        coord: coordLabel(idx, state.cols),
      }),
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
        reason: msg("game.mineSweeper.solver.hint.guess", {
          coord: coordLabel(bestIdx, state.cols),
          safePct,
        }),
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
      summary: plural("game.mineSweeper.solver.loss.logicalMiss", n),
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
    summary: msg("game.mineSweeper.solver.loss.forcedGuess", { pct: bestSurvivalPct }),
  };
}

/**
 * Computes the next hint for either a ready board (center opening) or an active playing board.
 */
export function computeMineSweeperHint(
  state: MineSweeperState,
  precomputed?: SolverAnalysis | null,
): SolverHint | null {
  if (state.status === "ready") {
    const centerIdx = Math.floor(state.rows / 2) * state.cols + Math.floor(state.cols / 2);
    return {
      cellIdx: centerIdx,
      action: "reveal",
      probability: 0,
      stage: 1,
      reason: msg("game.mineSweeper.hint.firstClick"),
    };
  }
  if (state.status !== "playing") return null;
  const analysis = precomputed ?? analyzeBoard(state);
  return analysis.hint;
}
