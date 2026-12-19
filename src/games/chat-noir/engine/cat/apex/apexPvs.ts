import type { DeepSearchTrace } from "../deepSearch";
import {
  type BoardTopology,
  type EscapeField1Cut,
  type EscapeField2Cut,
  type FieldWorkspace,
  INF,
  type RoiContext,
  collectThreatCells,
  compute1CutField,
  compute2CutField,
  computeRoi1CutField,
  computeRoi2CutField,
  createFieldWorkspace,
  extractRoiWindow,
} from "../field2cut";
import { type CatMoveResult, chooseSwindleMove, evaluateCatState } from "../strategies";
import { proveForcedEscape } from "./apexPns";

export const APEX_FULL_MAX_CELLS = 324; // <= 18x18 full board; > 18x18 uses R=8 ROI
export const APEX_ROI_RADIUS = 8;

const WIN_SCORE = 1_000_000_000;
const WIN_THRESHOLD = 400_000_000;

const TT_BITS = 16; // 65,536 entries
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const FLAG_EXACT = 1;
const FLAG_LOWER = 2;
const FLAG_UPPER = 3;

export interface ApexOptions {
  readonly proofNodeBudget?: number; // default 40,000
  readonly pvsNodeBudget?: number; // default 150,000
  readonly maxDepth?: 5 | 7 | 9 | 11;
  readonly prevCat?: number;
  readonly getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  readonly onProgress?: (stage: "witness" | "proof" | "pvs", depth: number, nodes: number) => void;
}

export interface ApexTrace {
  readonly stage: "witness" | "proof" | "pvs" | "swindle";
  readonly completedDepth: number;
  readonly proofNodes: number;
  readonly pvsNodes: number;
  readonly ttHits: number;
  readonly usedRoiWindow: boolean;
}

export type ApexMoveResult = CatMoveResult & { readonly apexTrace: ApexTrace };

/** Hex distance between two flat cell indices on an odd-r board. */
function boardHexDistance(cols: number, a: number, b: number): number {
  const ar = Math.floor(a / cols);
  const ac = a - ar * cols;
  const br = Math.floor(b / cols);
  const bc = b - br * cols;

  const aq = ac - ((ar - (ar & 1)) >> 1);
  const bq = bc - ((br - (br & 1)) >> 1);
  const dq = aq - bq;
  const dr = ar - br;
  const ds = -dq - dr;

  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

/**
 * Discrete Harmonic Escape Potential (Dirichlet boundary problem):
 *  - Open border (or ROI rim with finite v2) = 1.0 (or decayed rim potential)
 *  - Blocked wall = 0.0
 *  - Open interior = average of neighbors (16 Gauss-Seidel sweeps)
 */
export function computeHarmonicPotential(
  topo: BoardTopology,
  blocked: Uint8Array,
  f1: EscapeField1Cut,
  phi: Float32Array,
  sweeps = 16,
): Float32Array {
  const { size, neighbors, neighborCount, isBorder, isRim } = topo;

  for (let i = 0; i < size; i++) {
    if (blocked[i] !== 0 || f1.dist[i] === INF) {
      phi[i] = 0;
    } else if (isBorder[i] === 1) {
      phi[i] = 1.0;
    } else if (isRim !== undefined && isRim[i] === 1) {
      // ROI rim boundary potential decays smoothly with external distance
      phi[i] = Math.pow(0.84, f1.dist[i]);
    } else {
      phi[i] = 0.5;
    }
  }

  for (let s = 0; s < sweeps; s++) {
    for (let u = 0; u < size; u++) {
      if (
        blocked[u] !== 0 ||
        isBorder[u] === 1 ||
        (isRim !== undefined && isRim[u] === 1) ||
        f1.dist[u] === INF
      ) {
        continue;
      }
      const base = u * 6;
      const cnt = neighborCount[u];
      let sum = 0;
      for (let k = 0; k < cnt; k++) {
        sum += phi[neighbors[base + k]];
      }
      phi[u] = sum / cnt;
    }
  }

  return phi;
}

/**
 * Augments standard threat cells with far-field Hex-bridge interceptors (dist 3..5)
 * inside the cat's highest-harmonic-potential sector.
 */
function collectApexMinCandidates(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  f1: EscapeField1Cut,
  f2: EscapeField2Cut,
  phi: Float32Array,
  ws: FieldWorkspace,
  topK: number,
  cutCells?: readonly number[],
): number[] {
  const baseCands = collectThreatCells(
    topo,
    blocked,
    cat,
    f1,
    f2,
    ws,
    3,
    Math.max(6, topK - 3),
    cutCells,
  );
  if (baseCands.length === 1) return baseCands; // forced single border block

  const candSet = new Set<number>(baseCands);
  const { cols, size, neighbors, neighborCount, isRim } = topo;
  const farBridges: Array<{ cell: number; score: number }> = [];

  for (let i = 0; i < size; i++) {
    if (i === cat || blocked[i] !== 0 || candSet.has(i)) continue;
    if (isRim !== undefined && isRim[i] === 1) continue;
    if (phi[i] < 0.45) continue; // only intercept high-escape-probability sectors

    const hd = boardHexDistance(cols, cat, i);
    if (hd < 3 || hd > 5) continue;

    // Prefer cells at distance 1..2 from an existing wall (outer fence / Hex bridge anchors)
    let nearWall = 0;
    const b1 = i * 6;
    const c1 = neighborCount[i];
    for (let k = 0; k < c1; k++) {
      const nb = neighbors[b1 + k];
      if (blocked[nb] !== 0) {
        nearWall += 2;
      } else {
        const b2 = nb * 6;
        const c2 = neighborCount[nb];
        for (let j = 0; j < c2; j++) {
          if (blocked[neighbors[b2 + j]] !== 0) {
            nearWall += 1;
            break;
          }
        }
      }
    }

    if (nearWall >= 2) {
      farBridges.push({ cell: i, score: phi[i] * 100 + nearWall * 12 - hd * 6 });
    }
  }

  farBridges.sort((a, b) => b.score - a.score);
  for (let i = 0; i < farBridges.length && candSet.size < topK; i++) {
    candSet.add(farBridges[i].cell);
  }

  return Array.from(candSet);
}

// --- Shared Zobrist & TT for Apex PVS ---

class ApexTT {
  readonly keyHi = new Uint32Array(TT_SIZE);
  readonly keyLo = new Uint32Array(TT_SIZE);
  readonly score = new Float64Array(TT_SIZE);
  readonly depth = new Int8Array(TT_SIZE);
  readonly flag = new Uint8Array(TT_SIZE);
  readonly bestMove = new Int16Array(TT_SIZE);
  readonly gen = new Uint16Array(TT_SIZE);
  currentGen = 1;

  nextGeneration(): void {
    this.currentGen = (this.currentGen + 1) & 0xffff;
    if (this.currentGen === 0) {
      this.gen.fill(0);
      this.currentGen = 1;
    }
  }
}

const apexTT = new ApexTT();
const zobCache = new Map<
  number,
  {
    wallHi: Uint32Array;
    wallLo: Uint32Array;
    catHi: Uint32Array;
    catLo: Uint32Array;
    turnHi: number;
    turnLo: number;
  }
>();

function getZobrist(size: number) {
  const hit = zobCache.get(size);
  if (hit) return hit;
  let a = (0x91e1_a7ef ^ size) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const wallHi = new Uint32Array(size);
  const wallLo = new Uint32Array(size);
  const catHi = new Uint32Array(size);
  const catLo = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    wallHi[i] = next();
    wallLo[i] = next();
    catHi[i] = next();
    catLo[i] = next();
  }
  const table = { wallHi, wallLo, catHi, catLo, turnHi: next(), turnLo: next() };
  zobCache.set(size, table);
  return table;
}

class PvsBudgetError extends Error {
  constructor() {
    super("APEX_PVS_BUDGET");
  }
}

function toDeepSearchTrace(trace: ApexTrace): DeepSearchTrace {
  return {
    completedDepth: trace.completedDepth,
    nodesVisited: trace.proofNodes + trace.pvsNodes,
    ttHits: trace.ttHits,
    usedRoiWindow: trace.usedRoiWindow,
    rootEvals: [],
  };
}

function runApexCore(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  roi: RoiContext | null,
  options: ApexOptions,
  localPrevCat: number,
): ApexMoveResult {
  const proofBudget = options.proofNodeBudget ?? 40_000;
  const pvsBudget = options.pvsNodeBudget ?? 150_000;
  const maxDepth = options.maxDepth ?? 11;

  // --- STAGE 1 & 2: Disjoint Witnesses + Sound Must-Play Proof Search ---
  options.onProgress?.("proof", 0, 0);
  const proof = proveForcedEscape(topo, blocked, cat, proofBudget, 5);
  if (proof.proven && proof.winningMove >= 0) {
    const apexTrace: ApexTrace = {
      stage: proof.nodesVisited <= 1 ? "witness" : "proof",
      completedDepth: 0,
      proofNodes: proof.nodesVisited,
      pvsNodes: 0,
      ttHits: 0,
      usedRoiWindow: roi !== null,
    };
    return {
      move: proof.winningMove,
      mode: topo.isBorder[proof.winningMove] === 1 ? "immediate_win" : "fork_win",
      trace: toDeepSearchTrace(apexTrace),
      apexTrace,
    };
  }

  // --- STAGE 3: Harmonic Potential + Far-Field PVS (5 -> 7 -> 9 -> 11) ---
  const computeF1 = (ws: FieldWorkspace) =>
    roi ? computeRoi1CutField(roi, blocked, ws) : compute1CutField(topo, blocked, ws);
  const computeF2 = (ws: FieldWorkspace) =>
    roi ? computeRoi2CutField(roi, blocked, ws) : compute2CutField(topo, blocked, ws);

  const depthWs = Array.from({ length: maxDepth + 3 }, () => createFieldWorkspace(topo.size));
  const depthPhi = Array.from({ length: maxDepth + 3 }, () => new Float32Array(topo.size));
  const killerMove = new Int16Array(maxDepth + 3).fill(-1);

  const rootF1 = computeF1(depthWs[0]);
  const rootF2 = computeF2(depthWs[0]);
  const rootPhi = computeHarmonicPotential(topo, blocked, rootF1, depthPhi[0], 16);

  const rootMoves: number[] = [];
  const base = cat * 6;
  const cnt = topo.neighborCount[cat];
  for (let k = 0; k < cnt; k++) {
    const nb = topo.neighbors[base + k];
    if (blocked[nb] === 0) rootMoves.push(nb);
  }
  if (rootMoves.length === 0) {
    const apexTrace: ApexTrace = {
      stage: "swindle",
      completedDepth: 0,
      proofNodes: proof.nodesVisited,
      pvsNodes: 0,
      ttHits: 0,
      usedRoiWindow: roi !== null,
    };
    return {
      move: -1,
      mode: "trapped",
      trace: toDeepSearchTrace(apexTrace),
      apexTrace,
    };
  }

  rootMoves.sort((a, b) => rootPhi[b] - rootPhi[a] || rootF2.v2[a] - rootF2.v2[b]);

  const zob = getZobrist(topo.size);
  let hashHi = zob.catHi[cat];
  let hashLo = zob.catLo[cat];
  for (let i = 0; i < topo.size; i++) {
    if (blocked[i] !== 0) {
      hashHi = (hashHi ^ zob.wallHi[i]) >>> 0;
      hashLo = (hashLo ^ zob.wallLo[i]) >>> 0;
    }
  }

  apexTT.nextGeneration();
  const gen = apexTT.currentGen;
  const minCutFn = roi ? undefined : options.getMinCutCells;

  let pvsNodes = 0;
  let ttHits = 0;

  const evalLeaf = (
    curCat: number,
    f1: EscapeField1Cut,
    f2: EscapeField2Cut,
    phi: Float32Array,
    ws: FieldWorkspace,
  ): number => {
    const baseScore = evaluateCatState(topo, blocked, curCat, f1, f2, ws);
    // Harmonic potential bonus: strongly rewards wide open hemispheres & penalizes Hex bridges
    return baseScore + phi[curCat] * 18_000;
  };

  const pvs = (
    curCat: number,
    isCatTurn: boolean,
    pliesLeft: number,
    ply: number,
    alpha: number,
    beta: number,
    hHi: number,
    hLo: number,
    curF1: EscapeField1Cut,
    curF2: EscapeField2Cut,
    curPhi: Float32Array,
  ): number => {
    pvsNodes++;
    if (pvsNodes > pvsBudget) throw new PvsBudgetError();

    const alphaOrig = alpha;
    const ttIdx = hLo & TT_MASK;
    let ttBest = -1;

    if (apexTT.gen[ttIdx] === gen && apexTT.keyHi[ttIdx] === hHi && apexTT.keyLo[ttIdx] === hLo) {
      ttBest = apexTT.bestMove[ttIdx];
      if (apexTT.depth[ttIdx] >= pliesLeft) {
        ttHits++;
        let cached = apexTT.score[ttIdx];
        if (cached > WIN_THRESHOLD) cached -= ply;
        else if (cached < -WIN_THRESHOLD) cached += ply;
        const f = apexTT.flag[ttIdx];
        if (f === FLAG_EXACT) return cached;
        if (f === FLAG_LOWER && cached > alpha) alpha = cached;
        else if (f === FLAG_UPPER && cached < beta) beta = cached;
        if (alpha >= beta) return cached;
      }
    }

    if (topo.isBorder[curCat] === 1) return WIN_SCORE - ply;
    if (curF1.dist[curCat] === INF) return -WIN_SCORE + ply;
    if (!isCatTurn && curF2.v2[curCat] === 1) return WIN_SCORE - (ply + 1);

    const localWs = depthWs[ply];
    if (pliesLeft <= 0) {
      return evalLeaf(curCat, curF1, curF2, curPhi, localWs);
    }

    let bestMove = -1;

    if (isCatTurn) {
      const cBase = curCat * 6;
      const cCnt = topo.neighborCount[curCat];
      const moves: number[] = [];
      for (let k = 0; k < cCnt; k++) {
        const nb = topo.neighbors[cBase + k];
        if (blocked[nb] !== 0) continue;
        if (topo.isBorder[nb] === 1) return WIN_SCORE - (ply + 1);
        if (curF2.v2[nb] === 1) return WIN_SCORE - (ply + 2);
        moves.push(nb);
      }
      if (moves.length === 0) return -WIN_SCORE + ply;

      moves.sort((a, b) => {
        if (a === ttBest) return -1;
        if (b === ttBest) return 1;
        return curPhi[b] - curPhi[a] || curF2.v2[a] - curF2.v2[b];
      });

      let bestVal = -Infinity;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const nextHi = (hHi ^ zob.catHi[curCat] ^ zob.catHi[m] ^ zob.turnHi) >>> 0;
        const nextLo = (hLo ^ zob.catLo[curCat] ^ zob.catLo[m] ^ zob.turnLo) >>> 0;

        let val: number;
        if (i === 0) {
          val = pvs(
            m,
            false,
            pliesLeft - 1,
            ply + 1,
            alpha,
            beta,
            nextHi,
            nextLo,
            curF1,
            curF2,
            curPhi,
          );
        } else {
          // Null-window scout search (PVS)
          val = pvs(
            m,
            false,
            pliesLeft - 1,
            ply + 1,
            alpha,
            alpha + 1,
            nextHi,
            nextLo,
            curF1,
            curF2,
            curPhi,
          );
          if (val > alpha && val < beta) {
            val = pvs(
              m,
              false,
              pliesLeft - 1,
              ply + 1,
              alpha,
              beta,
              nextHi,
              nextLo,
              curF1,
              curF2,
              curPhi,
            );
          }
        }

        if (val > bestVal) {
          bestVal = val;
          bestMove = m;
        }
        if (bestVal > alpha) alpha = bestVal;
        if (alpha >= beta) break;
      }

      apexTT.gen[ttIdx] = gen;
      apexTT.keyHi[ttIdx] = hHi;
      apexTT.keyLo[ttIdx] = hLo;
      apexTT.depth[ttIdx] = pliesLeft;
      apexTT.score[ttIdx] =
        bestVal > WIN_THRESHOLD
          ? bestVal + ply
          : bestVal < -WIN_THRESHOLD
            ? bestVal - ply
            : bestVal;
      apexTT.bestMove[ttIdx] = bestMove;
      apexTT.flag[ttIdx] =
        bestVal <= alphaOrig ? FLAG_UPPER : bestVal >= beta ? FLAG_LOWER : FLAG_EXACT;
      return bestVal;
    } else {
      const topK = pliesLeft >= 6 ? 12 : 9;
      const cutCells = pliesLeft >= 4 && minCutFn ? minCutFn(curCat, blocked) : undefined;
      const candidates = collectApexMinCandidates(
        topo,
        blocked,
        curCat,
        curF1,
        curF2,
        curPhi,
        localWs,
        topK,
        cutCells,
      );

      // Promote TT best move & ply killer move to front for maximum beta cutoffs
      const killer = killerMove[ply];
      if (
        killer >= 0 &&
        killer !== curCat &&
        blocked[killer] === 0 &&
        (topo.isRim === undefined || topo.isRim[killer] === 0)
      ) {
        const ki = candidates.indexOf(killer);
        if (ki > 0) {
          candidates.splice(ki, 1);
          candidates.unshift(killer);
        }
      }
      if (
        ttBest >= 0 &&
        ttBest !== curCat &&
        blocked[ttBest] === 0 &&
        (topo.isRim === undefined || topo.isRim[ttBest] === 0)
      ) {
        const ti = candidates.indexOf(ttBest);
        if (ti > 0) {
          candidates.splice(ti, 1);
          candidates.unshift(ttBest);
        } else if (ti === -1) {
          candidates.unshift(ttBest);
        }
      }

      if (candidates.length === 0) return evalLeaf(curCat, curF1, curF2, curPhi, localWs);

      let bestVal = Infinity;
      const nextPhiBuf = depthPhi[ply];

      for (let i = 0; i < candidates.length; i++) {
        const bCell = candidates[i];
        blocked[bCell] = 1;
        const nextHi = (hHi ^ zob.wallHi[bCell] ^ zob.turnHi) >>> 0;
        const nextLo = (hLo ^ zob.wallLo[bCell] ^ zob.turnLo) >>> 0;

        let val: number;
        try {
          const nextF1 = computeF1(localWs);
          if (nextF1.dist[curCat] === INF) {
            val = -WIN_SCORE + (ply + 1);
          } else {
            const nextF2 = computeF2(localWs);
            const nextPhi = computeHarmonicPotential(topo, blocked, nextF1, nextPhiBuf, 12);
            if (i === 0) {
              val = pvs(
                curCat,
                true,
                pliesLeft - 1,
                ply + 1,
                alpha,
                beta,
                nextHi,
                nextLo,
                nextF1,
                nextF2,
                nextPhi,
              );
            } else {
              val = pvs(
                curCat,
                true,
                pliesLeft - 1,
                ply + 1,
                beta - 1,
                beta,
                nextHi,
                nextLo,
                nextF1,
                nextF2,
                nextPhi,
              );
              if (val < beta && val > alpha) {
                val = pvs(
                  curCat,
                  true,
                  pliesLeft - 1,
                  ply + 1,
                  alpha,
                  beta,
                  nextHi,
                  nextLo,
                  nextF1,
                  nextF2,
                  nextPhi,
                );
              }
            }
          }
        } finally {
          blocked[bCell] = 0;
        }

        if (val < bestVal) {
          bestVal = val;
          bestMove = bCell;
        }
        if (bestVal < beta) beta = bestVal;
        if (alpha >= beta) {
          killerMove[ply] = bCell;
          break;
        }
      }

      apexTT.gen[ttIdx] = gen;
      apexTT.keyHi[ttIdx] = hHi;
      apexTT.keyLo[ttIdx] = hLo;
      apexTT.depth[ttIdx] = pliesLeft;
      apexTT.score[ttIdx] =
        bestVal > WIN_THRESHOLD
          ? bestVal + ply
          : bestVal < -WIN_THRESHOLD
            ? bestVal - ply
            : bestVal;
      apexTT.bestMove[ttIdx] = bestMove;
      apexTT.flag[ttIdx] =
        bestVal <= alphaOrig ? FLAG_UPPER : bestVal >= beta ? FLAG_LOWER : FLAG_EXACT;
      return bestVal;
    }
  };

  let bestMove = rootMoves[0];
  let bestScore = -Infinity;
  let completedDepth = 0;
  const depths = [5, 7, 9, 11].filter((d) => d <= maxDepth);

  for (const depth of depths) {
    options.onProgress?.("pvs", depth, pvsNodes);
    let iterBestMove = rootMoves[0];
    let iterBestScore = -Infinity;
    let alpha = -Infinity;
    const evalMap = new Map<number, number>();

    try {
      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        const nextHi = (hashHi ^ zob.catHi[cat] ^ zob.catHi[m] ^ zob.turnHi) >>> 0;
        const nextLo = (hashLo ^ zob.catLo[cat] ^ zob.catLo[m] ^ zob.turnLo) >>> 0;

        let val = pvs(
          m,
          false,
          depth - 1,
          1,
          alpha,
          Infinity,
          nextHi,
          nextLo,
          rootF1,
          rootF2,
          rootPhi,
        );
        if (
          m === localPrevCat &&
          rootMoves.length > 1 &&
          rootF2.v2[m] >= rootF2.v2[cat] &&
          Math.abs(val) < WIN_THRESHOLD
        ) {
          val -= 350;
        }

        evalMap.set(m, val);
        if (val > iterBestScore) {
          iterBestScore = val;
          iterBestMove = m;
        }
        if (val > alpha) alpha = val;
      }

      bestMove = iterBestMove;
      bestScore = iterBestScore;
      completedDepth = depth;
      rootMoves.sort((a, b) => (evalMap.get(b) ?? -Infinity) - (evalMap.get(a) ?? -Infinity));

      if (bestScore >= WIN_THRESHOLD || bestScore <= -WIN_THRESHOLD) break;
    } catch (err) {
      if (err instanceof PvsBudgetError) break;
      throw err;
    }
  }

  const apexTrace: ApexTrace = {
    stage: completedDepth > 0 && bestScore <= -WIN_THRESHOLD ? "swindle" : "pvs",
    completedDepth,
    proofNodes: proof.nodesVisited,
    pvsNodes,
    ttHits,
    usedRoiWindow: roi !== null,
  };

  return {
    move: bestMove,
    mode:
      bestScore >= WIN_THRESHOLD
        ? "fork_win"
        : completedDepth > 0 && bestScore <= -WIN_THRESHOLD
          ? "swindle"
          : "normal",
    trace: toDeepSearchTrace(apexTrace),
    apexTrace,
  };
}

/** Public Apex Cat entry point (handles 7x7 through 100x100 seamlessly) */
export function chooseApexCatMove(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  options: ApexOptions = {},
): ApexMoveResult {
  const prevCat = options.prevCat ?? -1;

  if (topo.size <= APEX_FULL_MAX_CELLS) {
    const res = runApexCore(topo, blocked, cat, null, options, prevCat);
    if (res.mode === "swindle") {
      const swindle = chooseSwindleMove(
        topo,
        blocked,
        cat,
        createFieldWorkspace(topo.size),
        prevCat,
      );
      return { ...swindle, trace: res.trace, apexTrace: res.apexTrace };
    }
    return res;
  }

  const roi = extractRoiWindow(topo, blocked, cat, APEX_ROI_RADIUS);
  let localPrevCat = -1;
  if (prevCat >= 0) {
    for (let i = 0; i < roi.localToGlobal.length; i++) {
      if (roi.localToGlobal[i] === prevCat) {
        localPrevCat = i;
        break;
      }
    }
  }

  const localRes = runApexCore(roi.topo, roi.blocked, roi.cat, roi, options, localPrevCat);
  if (localRes.mode === "swindle") {
    const swindle = chooseSwindleMove(topo, blocked, cat, createFieldWorkspace(topo.size), prevCat);
    return { ...swindle, trace: localRes.trace, apexTrace: localRes.apexTrace };
  }

  return {
    ...localRes,
    move: localRes.move >= 0 ? roi.localToGlobal[localRes.move] : -1,
  };
}
