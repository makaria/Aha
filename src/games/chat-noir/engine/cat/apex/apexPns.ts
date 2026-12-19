import {
  type BoardTopology,
  INF,
  compute1CutField,
  compute2CutField,
  createFieldWorkspace,
} from "../field2cut";
import { computeDisjointWitnessesInto, getWitnessScratch, maskToCells } from "./apexWitness";

export interface ProofResult {
  readonly proven: boolean;
  readonly winningMove: number;
  readonly witnessMask: bigint;
  readonly nodesVisited: number;
}

class ProofBudgetError extends Error {
  constructor() {
    super("APEX_PROOF_BUDGET");
  }
}

/**
 * Sound Must-Play (Relevance-Zone) Escape Prover.
 * Returns { proven: true, winningMove } ONLY when the cat has a 100% mathematically
 * forced escape against EVERY possible player wall anywhere on the board.
 */
export function proveForcedEscape(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  nodeBudget = 40_000,
  maxDepth = 5, // full cat turns (5 turns = 10 plies + Tier-3 witness = up to 16 plies!)
): ProofResult {
  const { size, neighbors, neighborCount, isBorder } = topo;
  const ws = createFieldWorkspace(size);
  const witnessScratch = getWitnessScratch(size);
  let nodesVisited = 0;

  const checkBudget = () => {
    nodesVisited++;
    if (nodesVisited > nodeBudget) throw new ProofBudgetError();
  };

  /**
   * Returns a non-zero BigInt witness mask if the cat has a forced escape
   * from `curCat` (with cat to move) within `turnsLeft` full turns; 0n otherwise.
   */
  const proveCatToMove = (curCat: number, turnsLeft: number): bigint => {
    checkBudget();

    // 1. Immediate border step
    const base = curCat * 6;
    const cnt = neighborCount[curCat];
    const openMoves: number[] = [];
    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] !== 0) continue;
      if (isBorder[nb] === 1) {
        return (1n << BigInt(curCat)) | (1n << BigInt(nb));
      }
      openMoves.push(nb);
    }
    if (openMoves.length === 0) return 0n;

    // 2. Instant Tier-1/2/3 disjoint witness check
    const wit = computeDisjointWitnessesInto(topo, blocked, witnessScratch);
    let bestWitMove = -1;
    let bestWitTier = 99;
    for (let i = 0; i < openMoves.length; i++) {
      const m = openMoves[i];
      if (wit.tier[m] < bestWitTier) {
        bestWitTier = wit.tier[m];
        bestWitMove = m;
      }
    }
    if (bestWitMove !== -1) {
      return (1n << BigInt(curCat)) | wit.mask[bestWitMove];
    }

    if (turnsLeft <= 1) return 0n;

    // Order cat moves by lowest 2-Cut distance, then lowest 1-Cut distance
    const f1 = compute1CutField(topo, blocked, ws);
    if (f1.dist[curCat] === INF) return 0n;
    const f2 = compute2CutField(topo, blocked, ws);

    openMoves.sort((a, b) => {
      const dv = f2.v2[a] - f2.v2[b];
      if (dv !== 0) return dv;
      const dd = f1.dist[a] - f1.dist[b];
      if (dd !== 0) return dd;
      return f1.routes[b] - f1.routes[a];
    });

    // 3. Try each cat move m and prove player has NO refutation inside m's Must-Play Zone
    for (let i = 0; i < openMoves.length; i++) {
      const m = openMoves[i];
      const proofMask = provePlayerToMove(m, turnsLeft - 1);
      if (proofMask !== 0n) {
        return (1n << BigInt(curCat)) | proofMask;
      }
    }

    return 0n;
  };

  /**
   * Cat just stepped onto `curCat`; now it is the PLAYER's turn to block anywhere.
   * Uses Must-Play Pruning:
   *  - First assume player passes (null move) to get an initial escape witness W0.
   *  - Any player block outside W0 loses to W0 immediately.
   *  - Test every b in W0; if all fail, union their witnesses into the complete proof mask.
   */
  const provePlayerToMove = (curCat: number, turnsLeft: number): bigint => {
    checkBudget();

    // Null-move probe: find an escape witness if player doesn't block
    const nullWitness = proveCatToMove(curCat, turnsLeft);
    if (nullWitness === 0n) return 0n;

    // Player MUST block a cell in nullWitness (excluding curCat) to stop this escape
    const mustPlay = maskToCells(nullWitness, size, curCat);

    // Order must-play blocks: cells closest to curCat refute fastest
    const f1 = compute1CutField(topo, blocked, ws);
    mustPlay.sort((a, b) => f1.dist[a] - f1.dist[b]);

    let combinedWitness = nullWitness;

    for (let i = 0; i < mustPlay.length; i++) {
      const bCell = mustPlay[i];
      if (blocked[bCell] !== 0) continue;

      blocked[bCell] = 1;
      let replyWitness = 0n;
      try {
        replyWitness = proveCatToMove(curCat, turnsLeft);
      } finally {
        blocked[bCell] = 0;
      }

      if (replyWitness === 0n) {
        // Player found a refutation (or budget/depth ran out) -> this cat move is not proven
        return 0n;
      }
      combinedWitness |= replyWitness;
    }

    return combinedWitness;
  };

  // Iterative deepening on proof turns (1 -> maxDepth) to find the fastest forced escape
  const base = cat * 6;
  const cnt = neighborCount[cat];
  const rootMoves: number[] = [];
  for (let k = 0; k < cnt; k++) {
    const nb = neighbors[base + k];
    if (blocked[nb] === 0) rootMoves.push(nb);
  }

  // Quick check: immediate border or Tier-1/2/3 witness
  for (const m of rootMoves) {
    if (isBorder[m] === 1) {
      return { proven: true, winningMove: m, witnessMask: 1n << BigInt(m), nodesVisited: 1 };
    }
  }
  const rootWit = computeDisjointWitnessesInto(topo, blocked, witnessScratch);
  let bestRootWitMove = -1;
  let bestRootTier = 99;
  for (const m of rootMoves) {
    if (rootWit.tier[m] < bestRootTier) {
      bestRootTier = rootWit.tier[m];
      bestRootWitMove = m;
    }
  }
  if (bestRootWitMove !== -1) {
    return {
      proven: true,
      winningMove: bestRootWitMove,
      witnessMask: rootWit.mask[bestRootWitMove],
      nodesVisited: 1,
    };
  }

  // Order root moves
  const f1 = compute1CutField(topo, blocked, ws);
  const f2 = compute2CutField(topo, blocked, ws);
  rootMoves.sort((a, b) => {
    const dv = f2.v2[a] - f2.v2[b];
    if (dv !== 0) return dv;
    return f1.dist[a] - f1.dist[b];
  });

  try {
    for (let turns = 2; turns <= maxDepth; turns++) {
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        const mask = provePlayerToMove(m, turns - 1);
        if (mask !== 0n) {
          return {
            proven: true,
            winningMove: m,
            witnessMask: mask,
            nodesVisited,
          };
        }
      }
    }
  } catch (err) {
    if (!(err instanceof ProofBudgetError)) throw err;
  }

  return {
    proven: false,
    winningMove: -1,
    witnessMask: 0n,
    nodesVisited,
  };
}
