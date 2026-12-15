import { splitComponents, type FrontierComponent, type FrontierConstraint } from "./constraints";

const MAX_COMPONENT_VARS = 24;
const MAX_SOLUTIONS_PER_COMP = 40_000;

export interface TankResult {
  probabilities: Map<number, number>;
  interiorProbability: number | null;
  interiorExact: boolean;
  safe: Set<number>;
  mines: Set<number>;
  budgetExceeded: boolean;
}

interface ComponentDistribution {
  vars: number[];
  /** Number of valid assignments with exactly k mines in this component. */
  waysByK: Map<number, number>;
  /** For each local variable index, valid assignments with k mines where var === 1. */
  cellMineWaysByK: Array<Map<number, number>>;
}

function solveComponent(
  comp: FrontierComponent,
  maxTotalMines: number,
  maxVars = MAX_COMPONENT_VARS,
): ComponentDistribution | null {
  const numVars = comp.vars.length;
  if (numVars > maxVars) return null;

  const varToLocal = new Map<number, number>();
  for (let i = 0; i < numVars; i++) {
    varToLocal.set(comp.vars[i], i);
  }

  // Order variables by highest constraint degree for fastest pruning.
  const degree = new Int32Array(numVars);
  const rawConstraints = comp.constraints.map((c) => {
    const locals = c.cells.map((cell) => varToLocal.get(cell)!);
    for (const lv of locals) degree[lv]++;
    return { locals, mines: c.mines };
  });

  const order = Array.from({ length: numVars }, (_, i) => i).sort((a, b) => degree[b] - degree[a]);
  const orderedVars = order.map((oldIdx) => comp.vars[oldIdx]);
  const remap = new Int32Array(numVars);
  for (let i = 0; i < numVars; i++) remap[order[i]] = i;

  const numConstraints = rawConstraints.length;
  const cTarget = new Int32Array(numConstraints);
  const cRemainingUnknown = new Int32Array(numConstraints);
  const cAssignedMines = new Int32Array(numConstraints);
  const varConstraints: number[][] = Array.from({ length: numVars }, () => []);

  for (let ci = 0; ci < numConstraints; ci++) {
    const rc = rawConstraints[ci];
    cTarget[ci] = rc.mines;
    cRemainingUnknown[ci] = rc.locals.length;
    for (const oldLv of rc.locals) {
      varConstraints[remap[oldLv]].push(ci);
    }
  }

  const assignment = new Uint8Array(numVars);
  const waysByK = new Map<number, number>();
  const cellMineWaysByK: Array<Map<number, number>> = Array.from(
    { length: numVars },
    () => new Map(),
  );
  let totalSolutions = 0;
  let aborted = false;

  const dfs = (depth: number, minesSoFar: number) => {
    if (aborted) return;
    if (minesSoFar > maxTotalMines) return;

    if (depth === numVars) {
      totalSolutions++;
      if (totalSolutions > MAX_SOLUTIONS_PER_COMP) {
        aborted = true;
        return;
      }
      waysByK.set(minesSoFar, (waysByK.get(minesSoFar) ?? 0) + 1);
      for (let i = 0; i < numVars; i++) {
        if (assignment[i] === 1) {
          const m = cellMineWaysByK[i];
          m.set(minesSoFar, (m.get(minesSoFar) ?? 0) + 1);
        }
      }
      return;
    }

    const touched = varConstraints[depth];

    // Try assigning 0 (safe) then 1 (mine)
    for (let val = 0; val <= 1; val++) {
      let feasible = true;
      for (let t = 0; t < touched.length; t++) {
        const ci = touched[t];
        const nextAssigned = cAssignedMines[ci] + val;
        const nextUnknown = cRemainingUnknown[ci] - 1;
        if (nextAssigned > cTarget[ci] || nextAssigned + nextUnknown < cTarget[ci]) {
          feasible = false;
          break;
        }
      }

      if (feasible) {
        assignment[depth] = val;
        for (let t = 0; t < touched.length; t++) {
          const ci = touched[t];
          cAssignedMines[ci] += val;
          cRemainingUnknown[ci] -= 1;
        }
        dfs(depth + 1, minesSoFar + val);
        for (let t = 0; t < touched.length; t++) {
          const ci = touched[t];
          cAssignedMines[ci] -= val;
          cRemainingUnknown[ci] += 1;
        }
      }
    }
  };

  dfs(0, 0);
  if (aborted || waysByK.size === 0) return null;

  return { vars: orderedVars, waysByK, cellMineWaysByK };
}

/**
 * Log-gamma approximation via log-factorial table for overflow-safe binomial weights.
 */
function buildLogFactorials(n: number): Float64Array {
  const lf = new Float64Array(n + 1);
  for (let i = 2; i <= n; i++) {
    lf[i] = lf[i - 1] + Math.log(i);
  }
  return lf;
}

function logChoose(n: number, k: number, lf: Float64Array): number {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  return lf[n] - lf[k] - lf[n - k];
}

function convolveDistributions(
  a: Map<number, number>,
  b: Map<number, number>,
  maxK: number,
): Map<number, number> {
  const out = new Map<number, number>();
  for (const [ka, wa] of a) {
    for (const [kb, wb] of b) {
      const sum = ka + kb;
      if (sum > maxK) continue;
      out.set(sum, (out.get(sum) ?? 0) + wa * wb);
    }
  }
  return out;
}

/**
 * Stage 3: Connected-component Tank Solver with global remaining-mine coupling.
 * Computes exact mine probabilities for every frontier cell and unrevealed interior cells.
 */
export function runStage3Tank(
  constraints: FrontierConstraint[],
  interiorCount: number,
  remainingMines: number,
  maxComponentVars = MAX_COMPONENT_VARS,
): TankResult {
  const probabilities = new Map<number, number>();
  const safe = new Set<number>();
  const mines = new Set<number>();

  const components = splitComponents(constraints);
  const solved: ComponentDistribution[] = [];
  let budgetExceeded = false;

  for (const comp of components) {
    const dist = solveComponent(comp, remainingMines, maxComponentVars);
    if (dist) {
      solved.push(dist);
    } else {
      budgetExceeded = true;
      // Fallback local average probability for oversized components
      for (const c of comp.constraints) {
        const p = c.mines / c.cells.length;
        for (const cell of c.cells) {
          const prev = probabilities.get(cell);
          probabilities.set(cell, prev === undefined ? p : Math.max(prev, p));
        }
      }
    }
  }

  if (solved.length === 0) {
    const interiorProbability =
      interiorCount > 0 ? Math.max(0, Math.min(1, remainingMines / interiorCount)) : null;
    return {
      probabilities,
      interiorProbability,
      interiorExact: !budgetExceeded,
      safe,
      mines,
      budgetExceeded,
    };
  }

  // If any component exceeded budget, evaluate solved components independently (exact per-component).
  if (budgetExceeded) {
    for (const dist of solved) {
      let totalWays = 0;
      for (const w of dist.waysByK.values()) totalWays += w;
      if (totalWays <= 0) continue;
      for (let i = 0; i < dist.vars.length; i++) {
        let cellWays = 0;
        for (const w of dist.cellMineWaysByK[i].values()) cellWays += w;
        const p = cellWays / totalWays;
        const cell = dist.vars[i];
        probabilities.set(cell, p);
        if (cellWays === 0) safe.add(cell);
        else if (cellWays === totalWays) mines.add(cell);
      }
    }
    const interiorProbability =
      interiorCount > 0 ? Math.max(0, Math.min(1, remainingMines / interiorCount)) : null;
    return {
      probabilities,
      interiorProbability,
      interiorExact: false,
      safe,
      mines,
      budgetExceeded,
    };
  }

  // Full global coupling across all solved components + interior binomial weights.
  const lf = buildLogFactorials(interiorCount);

  // Prefix and suffix convolutions so we can exclude component `i` in O(C) time.
  const numComps = solved.length;
  const prefix: Array<Map<number, number>> = Array.from({ length: numComps + 1 });
  const suffix: Array<Map<number, number>> = Array.from({ length: numComps + 1 });
  prefix[0] = new Map([[0, 1]]);
  for (let i = 0; i < numComps; i++) {
    prefix[i + 1] = convolveDistributions(prefix[i], solved[i].waysByK, remainingMines);
  }
  suffix[numComps] = new Map([[0, 1]]);
  for (let i = numComps - 1; i >= 0; i--) {
    suffix[i] = convolveDistributions(suffix[i + 1], solved[i].waysByK, remainingMines);
  }

  const totalDist = prefix[numComps];

  // Find max log-weight for numerical stability before exponentiating.
  let maxLogWeight = Number.NEGATIVE_INFINITY;
  for (const [kFrontier, ways] of totalDist) {
    const kInterior = remainingMines - kFrontier;
    if (kInterior < 0 || kInterior > interiorCount || ways <= 0) continue;
    const lw = Math.log(ways) + logChoose(interiorCount, kInterior, lf);
    if (lw > maxLogWeight) maxLogWeight = lw;
  }

  if (!Number.isFinite(maxLogWeight)) {
    // Player may have misplaced a flag causing an inconsistent equation; fall back gracefully.
    const interiorProbability =
      interiorCount > 0 ? Math.max(0, Math.min(1, remainingMines / interiorCount)) : null;
    return {
      probabilities,
      interiorProbability,
      interiorExact: false,
      safe,
      mines,
      budgetExceeded: false,
    };
  }

  let grandTotalWeight = 0;
  let weightedInteriorMines = 0;
  const interiorMultiplierByFrontierK = new Map<number, number>();

  for (const [kFrontier, ways] of totalDist) {
    const kInterior = remainingMines - kFrontier;
    if (kInterior < 0 || kInterior > interiorCount || ways <= 0) continue;
    const mult = Math.exp(logChoose(interiorCount, kInterior, lf) - maxLogWeight);
    interiorMultiplierByFrontierK.set(kFrontier, mult);
    const w = ways * mult;
    grandTotalWeight += w;
    weightedInteriorMines += w * kInterior;
  }

  if (grandTotalWeight <= 0) {
    return {
      probabilities,
      interiorProbability: null,
      interiorExact: false,
      safe,
      mines,
      budgetExceeded: false,
    };
  }

  // Exact marginal probability for every cell in every solved component.
  for (let ci = 0; ci < numComps; ci++) {
    const comp = solved[ci];
    const otherDist = convolveDistributions(prefix[ci], suffix[ci + 1], remainingMines);

    for (let vi = 0; vi < comp.vars.length; vi++) {
      const cell = comp.vars[vi];
      const cellMap = comp.cellMineWaysByK[vi];
      let cellWeight = 0;
      let hasAnyZeroWay = false;
      let hasAnyOneWay = false;

      for (const [kComp, waysWithMine] of cellMap) {
        for (const [kOther, otherWays] of otherDist) {
          const mult = interiorMultiplierByFrontierK.get(kComp + kOther);
          if (mult === undefined) continue;
          cellWeight += waysWithMine * otherWays * mult;
          if (waysWithMine > 0 && otherWays > 0) hasAnyOneWay = true;
        }
      }

      // Check whether any valid global configuration has this cell === 0.
      for (const [kComp, totalCompWays] of comp.waysByK) {
        const waysWithoutMine = totalCompWays - (cellMap.get(kComp) ?? 0);
        if (waysWithoutMine <= 0) continue;
        for (const [kOther, otherWays] of otherDist) {
          if (interiorMultiplierByFrontierK.has(kComp + kOther) && otherWays > 0) {
            hasAnyZeroWay = true;
            break;
          }
        }
        if (hasAnyZeroWay) break;
      }

      const p = !hasAnyOneWay
        ? 0
        : !hasAnyZeroWay
          ? 1
          : Math.max(0, Math.min(1, cellWeight / grandTotalWeight));
      probabilities.set(cell, p);
      if (!hasAnyOneWay) safe.add(cell);
      else if (!hasAnyZeroWay) mines.add(cell);
    }
  }

  let interiorProbability: number | null = null;
  if (interiorCount > 0) {
    const rawInteriorP = weightedInteriorMines / (grandTotalWeight * interiorCount);
    // Exact check for 0% or 100% interior
    let allInteriorZero = true;
    let allInteriorFull = true;
    for (const kFrontier of interiorMultiplierByFrontierK.keys()) {
      const kInterior = remainingMines - kFrontier;
      if (kInterior > 0) allInteriorZero = false;
      if (kInterior < interiorCount) allInteriorFull = false;
    }
    interiorProbability = allInteriorZero
      ? 0
      : allInteriorFull
        ? 1
        : Math.max(0, Math.min(1, rawInteriorP));
  }

  return {
    probabilities,
    interiorProbability,
    interiorExact: true,
    safe,
    mines,
    budgetExceeded: false,
  };
}
