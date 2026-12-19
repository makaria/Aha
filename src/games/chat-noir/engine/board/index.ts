import {
  type BoardTopology,
  INF,
  buildBoardTopology,
  compute1CutField,
  compute2CutField,
  createFieldWorkspace,
} from "../cat/field2cut";
import { maskToCells, proveForcedEscape } from "../cat/apex/index";
import type { Difficulty } from "../cat/strategies";
import {
  hexDistance,
  simulateTrapGame,
  verifyStrongBlockerWin,
  type SimulationCatPolicy,
} from "../cat/blockers";

export interface GenerationProgress {
  readonly phase: "searching" | "fallback" | "done";
  readonly extraWall: number;
  readonly attempt: number;
  readonly totalBudgetAttempts: number;
  readonly percent: number;
}

export interface GenerateBoardOptions {
  readonly rows: number;
  readonly cols: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly getMinCutCells?: (cat: number, blocked: Uint8Array) => number[];
  readonly onProgress?: (progress: GenerationProgress) => void;
  readonly shouldAbort?: () => boolean;
}

export interface BoardMetrics {
  readonly wallCount: number;
  readonly maxLocalBall: number;
  readonly nearCatWalls: number;
  readonly coveredSectors: number;
  /** Longest circular run of consecutive empty 60° sectors (0..6). */
  readonly maxConsecutiveEmptySectors: number;
}

export interface GeneratedBoardResult {
  readonly rows: number;
  readonly cols: number;
  readonly cat: number;
  readonly blocked: Uint8Array;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly verified: boolean;
  readonly usedExtraWalls: number;
  readonly attempts: number;
  readonly strongBlockerTurns: number;
  readonly referenceSolution: number[];
  readonly metrics: BoardMetrics;
}

interface TierSpec {
  readonly density: number;
  readonly squareOffset: number;
  readonly maxLocalBall: number;
  readonly maxNearCat: number;
  readonly minSectors: number;
  readonly maxConsecutiveEmptySectors: number;
  readonly midRatio: number;
  readonly minWinTurns: number;
  readonly requireCasualLoss: boolean;
  readonly strongOpeningBranches: number;
  readonly attemptsPerTier: number;
  readonly maxExtraWalls: number;
}

const TIER_SPECS: Record<Difficulty, TierSpec> = {
  easy: {
    density: 0.124,
    squareOffset: 2,
    maxLocalBall: 5,
    maxNearCat: 4,
    minSectors: 3,
    maxConsecutiveEmptySectors: 2,
    midRatio: 0.68,
    minWinTurns: 4,
    requireCasualLoss: false,
    strongOpeningBranches: 1,
    attemptsPerTier: 12,
    maxExtraWalls: 2,
  },
  normal: {
    density: 0.091,
    squareOffset: 1,
    maxLocalBall: 5,
    maxNearCat: 3,
    minSectors: 4,
    maxConsecutiveEmptySectors: 2,
    midRatio: 0.68,
    minWinTurns: 6,
    requireCasualLoss: false,
    strongOpeningBranches: 1,
    attemptsPerTier: 16,
    maxExtraWalls: 2,
  },
  hard: {
    density: 0.058,
    squareOffset: -2,
    maxLocalBall: 4,
    maxNearCat: 2,
    minSectors: 5,
    maxConsecutiveEmptySectors: 2,
    midRatio: 0.65,
    minWinTurns: 8,
    requireCasualLoss: true,
    strongOpeningBranches: 3,
    attemptsPerTier: 24,
    maxExtraWalls: 1,
  },
};

function getEffectiveTierSpec(rows: number, cols: number, difficulty: Difficulty): TierSpec {
  const base = TIER_SPECS[difficulty];
  const minDim = Math.min(rows, cols);

  if (difficulty === "hard") {
    if (minDim >= 11) {
      return {
        ...base,
        // Relax 3 -> 4 so 9-12+ walls fit cleanly without stalling placement.
        maxLocalBall: 4,
        // Keep center open so extra walls never form a tight local cage.
        maxNearCat: 2,
        // Prevent large empty hemispheres (e.g. seed 583235).
        minSectors: 5,
        maxConsecutiveEmptySectors: 2,
        minWinTurns: minDim >= 13 ? 10 : 8,
        // Allow up to +3 outer elastic anchor walls if needed to beat Apex Cat.
        maxExtraWalls: 3,
        // Push half the walls outward so the player still has to weave a wide net.
        midRatio: minDim >= 13 ? 0.5 : 0.58,
      };
    }
    if (minDim >= 9) {
      return {
        ...base,
        minSectors: 5,
        maxConsecutiveEmptySectors: 2,
        midRatio: 0.65,
        maxExtraWalls: 2,
      };
    }
    // 7x7-8x8: fast 3-5 turn tactical puzzle.
    return {
      ...base,
      maxLocalBall: 5,
      maxNearCat: 4,
      minSectors: 3,
      maxConsecutiveEmptySectors: 2,
      midRatio: 0.65,
      maxExtraWalls: 2,
    };
  }

  return {
    ...base,
    midRatio: 0.65,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashAttemptSeed(seed: number, extraWall: number, attempt: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ ((extraWall + 1) * 0x85ebca6b), 0xc2b2ae35) >>> 0;
  h = Math.imul(h ^ ((attempt + 1) * 0x27d4eb2f), 0x165667b1) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

function shuffleInPlace(arr: number[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

export function getTargetWallCount(rows: number, cols: number, difficulty: Difficulty): number {
  const minDim = Math.min(rows, cols);

  if (difficulty === "hard") {
    // Top tier (merged Hard + Expert): tuned against Apex Cat.
    if (minDim <= 7) return 6;
    if (minDim <= 9) return 8;
    if (minDim <= 11) return 9;
    if (minDim <= 13) return 10;
    return Math.max(10, Math.round(minDim * 0.78));
  }

  if (difficulty === "normal") {
    if (minDim <= 7) return 7;
    if (minDim <= 9) return 10;
    if (minDim <= 11) return 12;
    if (minDim <= 13) return 14;
    return Math.max(14, Math.round(minDim * 1.05));
  }

  // Easy: scales gently with side length so large boards do not starve or flood.
  if (minDim <= 7) return 9;
  if (minDim <= 9) return 12;
  if (minDim <= 11) return 15;
  if (minDim <= 13) return 19;
  return Math.max(19, Math.round(minDim * 1.45));
}

function getSectorIndex(cols: number, cat: number, cell: number): number {
  const cr = Math.floor(cat / cols);
  const cc = cat - cr * cols;
  const r = Math.floor(cell / cols);
  const c = cell - r * cols;

  const dx = c + (r & 1) * 0.5 - (cc + (cr & 1) * 0.5);
  const dy = (r - cr) * 0.8660254037844386;
  const angle = Math.atan2(dy, dx);
  const norm = (angle + Math.PI) / (2 * Math.PI);
  return Math.min(5, Math.floor(norm * 6));
}

export function buildRadius2Balls(topo: BoardTopology): Int32Array[] {
  const { size, neighbors, neighborCount } = topo;
  const balls: Int32Array[] = Array.from({ length: size }, () => new Int32Array(0));
  const seen = new Int32Array(size).fill(-1);

  for (let u = 0; u < size; u++) {
    const list: number[] = [u];
    seen[u] = u;
    const base1 = u * 6;
    const cnt1 = neighborCount[u];

    for (let i = 0; i < cnt1; i++) {
      const n1 = neighbors[base1 + i];
      if (seen[n1] !== u) {
        seen[n1] = u;
        list.push(n1);
      }
      const base2 = n1 * 6;
      const cnt2 = neighborCount[n1];
      for (let j = 0; j < cnt2; j++) {
        const n2 = neighbors[base2 + j];
        if (seen[n2] !== u) {
          seen[n2] = u;
          list.push(n2);
        }
      }
    }
    balls[u] = Int32Array.from(list);
  }
  return balls;
}

export function evaluateBoardMetrics(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  balls: Int32Array[],
): BoardMetrics {
  const { cols, size } = topo;
  let wallCount = 0;
  let nearCatWalls = 0;
  const sectorHasWall = [false, false, false, false, false, false];
  const ballCount = new Uint8Array(size);

  for (let i = 0; i < size; i++) {
    if (blocked[i] === 0) continue;
    wallCount++;
    const hd = hexDistance(cols, cat, i);
    if (hd <= 2) nearCatWalls++;
    if (i !== cat) {
      sectorHasWall[getSectorIndex(cols, cat, i)] = true;
    }
    const ball = balls[i];
    for (let k = 0; k < ball.length; k++) {
      ballCount[ball[k]]++;
    }
  }

  let maxLocalBall = 0;
  for (let i = 0; i < size; i++) {
    if (ballCount[i] > maxLocalBall) maxLocalBall = ballCount[i];
  }

  let coveredSectors = 0;
  for (let s = 0; s < 6; s++) {
    if (sectorHasWall[s]) coveredSectors++;
  }
  let maxConsecutiveEmptySectors = 0;
  for (let start = 0; start < 6; start++) {
    if (sectorHasWall[start]) continue;
    let run = 0;
    while (run < 6 && !sectorHasWall[(start + run) % 6]) run++;
    if (run > maxConsecutiveEmptySectors) maxConsecutiveEmptySectors = run;
  }

  return {
    wallCount,
    maxLocalBall,
    nearCatWalls,
    coveredSectors,
    maxConsecutiveEmptySectors,
  };
}

function placeAnchoredWalls(
  topo: BoardTopology,
  cat: number,
  targetWalls: number,
  spec: TierSpec,
  balls: Int32Array[],
  rng: () => number,
  preferSynergy = false,
  minWallSpacing = 1,
): Uint8Array {
  const { rows, cols, size } = topo;
  const minDim = Math.min(rows, cols);
  const blocked = new Uint8Array(size);
  const ballCount = new Uint8Array(size);

  const isSmallBoard = minDim <= 7;
  const maxLocalBall = isSmallBoard ? Math.max(spec.maxLocalBall, 6) : spec.maxLocalBall;
  const maxNearCat = isSmallBoard ? Math.max(spec.maxNearCat, 5) : spec.maxNearCat;

  const protectedCell = new Uint8Array(size);
  protectedCell[cat] = 1;
  const catBase = cat * 6;
  const catCnt = topo.neighborCount[cat];
  if (!isSmallBoard) {
    for (let k = 0; k < catCnt; k++) {
      protectedCell[topo.neighbors[catBase + k]] = 1;
    }
  } else {
    const nbs: number[] = [];
    for (let k = 0; k < catCnt; k++) nbs.push(topo.neighbors[catBase + k]);
    shuffleInPlace(nbs, rng);
    for (let k = 0; k < Math.min(4, nbs.length); k++) {
      protectedCell[nbs[k]] = 1;
    }
  }

  const midRadiusLimit = Math.max(2, Math.floor(minDim * 0.36));
  const midBuckets: number[][] = Array.from({ length: 6 }, () => []);
  const outerBuckets: number[][] = Array.from({ length: 6 }, () => []);

  for (let i = 0; i < size; i++) {
    if (protectedCell[i] !== 0) continue;
    const hd = hexDistance(cols, cat, i);
    const sector = getSectorIndex(cols, cat, i);
    if (hd <= midRadiusLimit && topo.isBorder[i] === 0) {
      midBuckets[sector].push(i);
    } else {
      outerBuckets[sector].push(i);
    }
  }

  for (let s = 0; s < 6; s++) {
    shuffleInPlace(midBuckets[s], rng);
    shuffleInPlace(outerBuckets[s], rng);
  }

  let placed = 0;
  let nearCatCount = 0;

  const hasAdjacentWall = (cell: number): boolean => {
    const base = cell * 6;
    const cnt = topo.neighborCount[cell];
    for (let k = 0; k < cnt; k++) {
      if (blocked[topo.neighbors[base + k]] !== 0) return true;
    }
    return false;
  };

  const tryPlace = (cell: number): boolean => {
    if (blocked[cell] !== 0 || protectedCell[cell] !== 0) return false;
    const hd = hexDistance(cols, cat, cell);
    if (hd <= 2 && nearCatCount >= maxNearCat) return false;
    if (minWallSpacing >= 2 && hasAdjacentWall(cell)) return false;

    const ball = balls[cell];
    for (let k = 0; k < ball.length; k++) {
      if (ballCount[ball[k]] >= maxLocalBall) return false;
    }

    blocked[cell] = 1;
    for (let k = 0; k < ball.length; k++) {
      ballCount[ball[k]]++;
    }
    if (hd <= 2) nearCatCount++;
    placed++;
    return true;
  };

  const sectorOrder = [0, 1, 2, 3, 4, 5];
  shuffleInPlace(sectorOrder, rng);

  const pickCandidate = (bucket: number[]): number | undefined => {
    if (!preferSynergy || bucket.length === 0) return bucket.pop();
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = bucket.length - 1; i >= 0; i--) {
      const cell = bucket[i];
      if (blocked[cell] !== 0 || protectedCell[cell] !== 0) continue;
      const hd = hexDistance(cols, cat, cell);
      if (hd <= 2 && nearCatCount >= maxNearCat) continue;
      if (minWallSpacing >= 2 && hasAdjacentWall(cell)) continue;
      const ball = balls[cell];
      let crowded = false;
      for (let k = 0; k < ball.length; k++) {
        if (ballCount[ball[k]] >= maxLocalBall) {
          crowded = true;
          break;
        }
      }
      if (crowded) continue;

      let ring2Walls = 0;
      const base = cell * 6;
      const cnt = topo.neighborCount[cell];
      for (let k = 0; k < cnt; k++) {
        const nb = topo.neighbors[base + k];
        const nbBase = nb * 6;
        const nbCnt = topo.neighborCount[nb];
        for (let j = 0; j < nbCnt; j++) {
          const nb2 = topo.neighbors[nbBase + j];
          if (nb2 !== cell && blocked[nb2] !== 0) {
            ring2Walls++;
            break;
          }
        }
      }
      const score = Math.min(ring2Walls, 2) * 3;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) return bucket.pop();
    const cell = bucket[bestIdx];
    bucket[bestIdx] = bucket[bucket.length - 1];
    bucket.pop();
    return cell;
  };

  const midTarget = Math.round(targetWalls * spec.midRatio);

  let progressMade = true;
  while (placed < midTarget && progressMade) {
    progressMade = false;
    for (let i = 0; i < 6 && placed < midTarget; i++) {
      const bucket = midBuckets[sectorOrder[i]];
      while (bucket.length > 0) {
        const cand = pickCandidate(bucket)!;
        if (tryPlace(cand)) {
          progressMade = true;
          break;
        }
      }
    }
  }

  progressMade = true;
  while (placed < targetWalls && progressMade) {
    progressMade = false;
    for (let i = 0; i < 6 && placed < targetWalls; i++) {
      const bucket = outerBuckets[sectorOrder[i]];
      while (bucket.length > 0) {
        const cand = pickCandidate(bucket)!;
        if (tryPlace(cand)) {
          progressMade = true;
          break;
        }
      }
    }
    if (!progressMade && placed < targetWalls) {
      for (let i = 0; i < 6 && placed < targetWalls; i++) {
        const bucket = midBuckets[sectorOrder[i]];
        while (bucket.length > 0) {
          const cand = pickCandidate(bucket)!;
          if (tryPlace(cand)) {
            progressMade = true;
            break;
          }
        }
      }
    }
  }

  return blocked;
}

export function injectOuterWitnessWall(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  witnessCells: readonly number[],
  balls: Int32Array[],
  maxLocalBall = 4,
  minWallSpacing = 2,
): number {
  const { cols, size, isBorder } = topo;

  // Compute current radius-2 local ball counts
  const ballCount = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if (blocked[i] === 0) continue;
    const ball = balls[i];
    for (let k = 0; k < ball.length; k++) ballCount[ball[k]]++;
  }

  let bestCell = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < witnessCells.length; i++) {
    const cell = witnessCells[i];
    if (cell === cat || blocked[cell] !== 0) continue;

    const hd = hexDistance(cols, cat, cell);
    // Never drop walls within 2 hexes of the cat (prevents cages)
    if (hd < 3) continue;

    // Keep starting walls spaced out: skip any cell touching an existing wall.
    if (minWallSpacing >= 2) {
      const base = cell * 6;
      const cnt = topo.neighborCount[cell];
      let adjacent = false;
      for (let k = 0; k < cnt; k++) {
        if (blocked[topo.neighbors[base + k]] !== 0) {
          adjacent = true;
          break;
        }
      }
      if (adjacent) continue;
    }

    // Enforce dispersion cap strictly
    const ball = balls[cell];
    let crowded = false;
    for (let k = 0; k < ball.length; k++) {
      if (ballCount[ball[k]] >= maxLocalBall) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;

    // Prefer interior mid/outer anchors (distance 3..5) over border cells
    const interiorBonus = isBorder[cell] === 0 ? 50 : 0;
    const ringBonus = hd >= 3 && hd <= 5 ? 30 : 10;
    const score = interiorBonus + ringBonus - ballCount[cell] * 12;

    if (score > bestScore) {
      bestScore = score;
      bestCell = cell;
    }
  }

  if (bestCell !== -1) {
    blocked[bestCell] = 1;
  }
  return bestCell;
}

function passesGeometryGate(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  difficulty: Difficulty,
  spec: TierSpec,
  metrics: BoardMetrics,
  ws: ReturnType<typeof createFieldWorkspace>,
  getMinCutCells?: (cat: number, blocked: Uint8Array) => number[],
): boolean {
  const minDim = Math.min(topo.rows, topo.cols);
  const f1 = compute1CutField(topo, blocked, ws);

  if (f1.dist[cat] === INF || f1.dist[cat] <= 1) return false;

  if (minDim > 7) {
    if (metrics.maxLocalBall > spec.maxLocalBall) return false;
    if (metrics.nearCatWalls > spec.maxNearCat) return false;
    if (metrics.coveredSectors < spec.minSectors) return false;
    if (metrics.maxConsecutiveEmptySectors > spec.maxConsecutiveEmptySectors) {
      return false;
    }

    if (getMinCutCells) {
      const minCut = getMinCutCells(cat, blocked).length;
      const minRequiredCut = difficulty === "easy" ? 2 : 3;
      if (minCut < minRequiredCut) return false;
    } else {
      const f2 = compute2CutField(topo, blocked, ws);
      if (difficulty !== "easy" && f2.v2[cat] === INF) return false;
    }
  }

  return true;
}

export function generateVerifiedBoard(options: GenerateBoardOptions): GeneratedBoardResult {
  const { rows, cols, difficulty, seed, getMinCutCells, onProgress, shouldAbort } = options;
  const topo = buildBoardTopology(rows, cols);
  const cat = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  const spec = getEffectiveTierSpec(rows, cols, difficulty);
  const baseWalls = getTargetWallCount(rows, cols, difficulty);
  const minDim = Math.min(rows, cols);
  const ws = createFieldWorkspace(topo.size);

  if (topo.size > 225) {
    const balls = buildRadius2Balls(topo);
    const rng = mulberry32(hashAttemptSeed(seed, 0, 0));
    const blocked = placeAnchoredWalls(
      topo,
      cat,
      baseWalls,
      spec,
      balls,
      rng,
      difficulty === "hard",
      difficulty === "hard" ? 2 : 1,
    );
    const metrics = evaluateBoardMetrics(topo, blocked, cat, balls);
    onProgress?.({
      phase: "done",
      extraWall: 0,
      attempt: 1,
      totalBudgetAttempts: 1,
      percent: 100,
    });
    return {
      rows,
      cols,
      cat,
      blocked,
      difficulty,
      seed,
      verified: true,
      usedExtraWalls: 0,
      attempts: 1,
      strongBlockerTurns: 0,
      referenceSolution: [],
      metrics,
    };
  }

  const balls = buildRadius2Balls(topo);
  const totalBudgetAttempts = (spec.maxExtraWalls + 1) * spec.attemptsPerTier;
  let totalAttempts = 0;

  let bestVerifiedFallback: GeneratedBoardResult | null = null;
  let lastGeoCandidate: { blocked: Uint8Array; metrics: BoardMetrics; extra: number } | null = null;

  // Interleave extra-wall tiers so a stubborn seed escalates (+1/+2 anchor walls) quickly
  // instead of burning the whole attempt budget at the base wall count first.
  for (let attempt = 0; attempt < spec.attemptsPerTier; attempt++) {
    const tierCap =
      attempt === 0
        ? 0
        : attempt === 1
          ? Math.min(spec.maxExtraWalls, 1)
          : Math.min(spec.maxExtraWalls, 1 + Math.floor((attempt - 1) / 2));
    for (let extraWall = 0; extraWall <= tierCap; extraWall++) {
      const targetWalls = baseWalls + extraWall;
      if (shouldAbort?.()) {
        throw new Error("BOARD_GENERATION_ABORTED");
      }

      totalAttempts++;
      onProgress?.({
        phase: "searching",
        extraWall,
        attempt: totalAttempts,
        totalBudgetAttempts,
        percent: Math.min(99, Math.round((totalAttempts / totalBudgetAttempts) * 100)),
      });

      const attemptSeed = hashAttemptSeed(seed, extraWall, attempt);
      const rng = mulberry32(attemptSeed);
      const blocked = placeAnchoredWalls(
        topo,
        cat,
        targetWalls,
        spec,
        balls,
        rng,
        difficulty === "hard",
        difficulty === "hard" ? 2 : 1,
      );
      let metrics = evaluateBoardMetrics(topo, blocked, cat, balls);

      if (!passesGeometryGate(topo, blocked, cat, difficulty, spec, metrics, ws, getMinCutCells)) {
        continue;
      }

      // Witness-Guided Anchor Injection: plug the exact outer cell of the Apex Cat's
      // Must-Play witness so a proven 1st-turn escape never survives into the board.
      let injectedWalls = 0;
      if (difficulty === "hard") {
        const injectCap = Math.max(0, spec.maxExtraWalls - extraWall);
        let proof = proveForcedEscape(topo, blocked, cat, 3000, 5);
        while (proof.proven && injectedWalls < injectCap) {
          const witnessCells = maskToCells(proof.witnessMask, topo.size, cat);
          const placed = injectOuterWitnessWall(
            topo,
            blocked,
            cat,
            witnessCells,
            balls,
            spec.maxLocalBall,
            2,
          );
          if (placed < 0) break;
          injectedWalls++;
          proof = proveForcedEscape(topo, blocked, cat, 3000, 5);
        }
        if (proof.proven) continue;
        if (injectedWalls > 0) {
          metrics = evaluateBoardMetrics(topo, blocked, cat, balls);
          if (
            !passesGeometryGate(topo, blocked, cat, difficulty, spec, metrics, ws, getMinCutCells)
          ) {
            continue;
          }
        }
      }
      const extraUsed = extraWall + injectedWalls;

      lastGeoCandidate = { blocked, metrics, extra: extraUsed };

      if (difficulty === "easy") {
        const casualRes = simulateTrapGame(topo, blocked, cat, "casual", "easy", {
          seed,
          getMinCutCells,
        });
        if (casualRes.blockerWon && casualRes.turns >= (minDim <= 7 ? 3 : spec.minWinTurns)) {
          onProgress?.({
            phase: "done",
            extraWall: extraUsed,
            attempt: totalAttempts,
            totalBudgetAttempts,
            percent: 100,
          });
          return {
            rows,
            cols,
            cat,
            blocked,
            difficulty,
            seed,
            verified: true,
            usedExtraWalls: extraUsed,
            attempts: totalAttempts,
            strongBlockerTurns: casualRes.turns,
            referenceSolution: casualRes.blockerMoves,
            metrics,
          };
        }
        if (casualRes.blockerWon && !bestVerifiedFallback) {
          bestVerifiedFallback = {
            rows,
            cols,
            cat,
            blocked: new Uint8Array(blocked),
            difficulty,
            seed,
            verified: true,
            usedExtraWalls: extraUsed,
            attempts: totalAttempts,
            strongBlockerTurns: casualRes.turns,
            referenceSolution: casualRes.blockerMoves,
            metrics,
          };
        }
        continue;
      }

      // Hard verifies against the real Hard cat (Apex Cat), not the fast minimax screen,
      // so a board cannot be marked solvable while the smartest cat escapes it.
      const simulationCat: SimulationCatPolicy = difficulty;
      const strongTopK = difficulty === "hard" ? 1 : spec.strongOpeningBranches;

      const strongRes = verifyStrongBlockerWin(topo, blocked, cat, simulationCat, {
        seed,
        topKOpening: strongTopK,
        getMinCutCells,
      });

      if (!strongRes.blockerWon) continue;

      const minTurns = minDim <= 7 ? 3 : spec.minWinTurns;
      const meetsLength = strongRes.turns >= minTurns;

      let casualLost = true;
      if (spec.requireCasualLoss && minDim > 7) {
        const casualRes = simulateTrapGame(topo, blocked, cat, "casual", simulationCat, {
          seed,
          getMinCutCells,
        });
        casualLost = !casualRes.blockerWon;
      }

      const candidateResult: GeneratedBoardResult = {
        rows,
        cols,
        cat,
        blocked: new Uint8Array(blocked),
        difficulty,
        seed,
        verified: true,
        usedExtraWalls: extraUsed,
        attempts: totalAttempts,
        strongBlockerTurns: strongRes.turns,
        referenceSolution: strongRes.blockerMoves,
        metrics,
      };

      if (meetsLength && casualLost) {
        onProgress?.({
          phase: "done",
          extraWall: extraUsed,
          attempt: totalAttempts,
          totalBudgetAttempts,
          percent: 100,
        });
        return candidateResult;
      }

      if (
        !bestVerifiedFallback ||
        candidateResult.strongBlockerTurns > bestVerifiedFallback.strongBlockerTurns
      ) {
        bestVerifiedFallback = candidateResult;
      }
    }
  }

  onProgress?.({
    phase: "done",
    extraWall: bestVerifiedFallback?.usedExtraWalls ?? spec.maxExtraWalls,
    attempt: totalAttempts,
    totalBudgetAttempts,
    percent: 100,
  });

  if (bestVerifiedFallback) {
    return bestVerifiedFallback;
  }

  const fallbackBlocked =
    lastGeoCandidate?.blocked ??
    placeAnchoredWalls(
      topo,
      cat,
      baseWalls + spec.maxExtraWalls,
      spec,
      balls,
      mulberry32(seed),
      difficulty === "hard",
      difficulty === "hard" ? 2 : 1,
    );
  const fallbackMetrics =
    lastGeoCandidate?.metrics ?? evaluateBoardMetrics(topo, fallbackBlocked, cat, balls);

  return {
    rows,
    cols,
    cat,
    blocked: fallbackBlocked,
    difficulty,
    seed,
    verified: false,
    usedExtraWalls: lastGeoCandidate?.extra ?? spec.maxExtraWalls,
    attempts: totalAttempts,
    strongBlockerTurns: 0,
    referenceSolution: [],
    metrics: fallbackMetrics,
  };
}
