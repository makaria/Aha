import {
  EVEN_ROW_DX,
  EVEN_ROW_DY,
  ODD_ROW_DX,
  ODD_ROW_DY,
  fromIndex,
  getNeighborIndices,
  hexDistance,
  isBorder,
  toIndex,
} from "../hex";
import type { Difficulty, EscapeField, HexCoord } from "../types";
import {
  computeEscapeField,
  createBfsScratch,
  getShortestPathDagCells,
  type BfsScratch,
} from "./bfs";
import { canOptimalPlayerCatchCat, computeMinVertexCut } from "./mincut";
import { evaluateCatMove } from "./strategies";

export interface ComputeBestHintParams {
  cat: HexCoord;
  rows: number;
  cols: number;
  blocked: Uint8Array;
  difficulty: Difficulty;
  seed: number;
  step: number;
  field: EscapeField;
  prevCatIdx?: number;
}

interface ForwardEscapeSummary {
  potential: number;
  immediateBorderExits: number;
  singleBorderExitIdx: number;
}

const SVG_HINT_CELL_LIMIT = 400;
const FULL_SCAN_CELL_LIMIT = 225;
const STAGE_B_TOP_K = 14;
const LARGE_BOARD_CANDIDATE_CAP = 36;
const ESCAPE_DECAY = 0.45;

/**
 * Single O(V) forward BFS from `catIdx` using pre-allocated buffers.
 * Measures multi-directional escape freedom (`potential = sum(0.45 ^ dist)` over reachable
 * border exits) and detects 1-exit vs >=2-exit immediate border forks.
 */
function evaluateEscapeFromCat(
  catIdx: number,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  queue: Int32Array,
  distBuf: Int32Array,
): ForwardEscapeSummary {
  distBuf.fill(-1);
  distBuf[catIdx] = 0;

  let head = 0;
  let tail = 0;
  queue[tail++] = catIdx;

  let potential = 0;
  let immediateBorderExits = 0;
  let singleBorderExitIdx = -1;

  while (head < tail) {
    const cur = queue[head++];
    const curDist = distBuf[cur];
    const curX = cur % cols;
    const curY = (cur - curX) / cols;

    if (isBorder(curX, curY, rows, cols)) {
      potential += ESCAPE_DECAY ** curDist;
      if (curDist === 1) {
        immediateBorderExits++;
        singleBorderExitIdx = immediateBorderExits === 1 ? cur : -1;
      }
      continue;
    }

    const dxArr = (curY & 1) === 1 ? ODD_ROW_DX : EVEN_ROW_DX;
    const dyArr = (curY & 1) === 1 ? ODD_ROW_DY : EVEN_ROW_DY;
    const nextDist = curDist + 1;

    for (let d = 0; d < 6; d++) {
      const nx = curX + dxArr[d];
      const ny = curY + dyArr[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const neighbor = ny * cols + nx;
      if (blocked[neighbor] || distBuf[neighbor] !== -1) continue;
      distBuf[neighbor] = nextDist;
      queue[tail++] = neighbor;
    }
  }

  return { potential, immediateBorderExits, singleBorderExitIdx };
}

function collectHintCandidates(
  cat: HexCoord,
  catIdx: number,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  field: EscapeField,
): number[] {
  const total = rows * cols;
  if (total <= FULL_SCAN_CELL_LIMIT) {
    const out: number[] = [];
    for (let idx = 0; idx < total; idx++) {
      if (idx !== catIdx && !blocked[idx] && Number.isFinite(field.dist[idx])) {
        out.push(idx);
      }
    }
    return out;
  }

  const candidateSet = new Set<number>();
  for (const idx of getShortestPathDagCells(
    catIdx,
    field,
    blocked,
    total <= SVG_HINT_CELL_LIMIT ? Number.POSITIVE_INFINITY : 4,
  )) {
    candidateSet.add(idx);
  }

  if (total <= SVG_HINT_CELL_LIMIT) {
    const minCut = computeMinVertexCut(cat, rows, cols, blocked);
    for (const idx of minCut.cutCells) {
      candidateSet.add(idx);
    }
    for (let idx = 0; idx < total; idx++) {
      if (idx !== catIdx && !blocked[idx] && Number.isFinite(field.dist[idx])) {
        if (hexDistance(cat, fromIndex(idx, cols)) <= 4) {
          candidateSet.add(idx);
        }
      }
    }
    candidateSet.delete(catIdx);
    return Array.from(candidateSet).filter((idx) => !blocked[idx]);
  }

  // Large Canvas boards: immediate neighbors + distance-2 neighbors + local DAG cells.
  for (const n1 of getNeighborIndices(catIdx, rows, cols)) {
    if (blocked[n1]) continue;
    candidateSet.add(n1);
    for (const n2 of getNeighborIndices(n1, rows, cols)) {
      if (!blocked[n2] && n2 !== catIdx) {
        candidateSet.add(n2);
      }
    }
  }
  candidateSet.delete(catIdx);

  return Array.from(candidateSet)
    .filter((idx) => !blocked[idx])
    .sort((a, b) => hexDistance(cat, fromIndex(a, cols)) - hexDistance(cat, fromIndex(b, cols)))
    .slice(0, LARGE_BOARD_CANDIDATE_CAP);
}

/**
 * Recommends a strong defensive wall cell using adversarial lookahead, forward escape potential,
 * Menger's min-cut, and Maker-Breaker forced-win verification.
 */
export function computeBestHintCell({
  cat,
  rows,
  cols,
  blocked,
  difficulty,
  seed,
  step,
  field,
  prevCatIdx,
}: ComputeBestHintParams): number | null {
  const total = rows * cols;
  const catIdx = toIndex(cat.x, cat.y, cols);
  if (!Number.isFinite(field.dist[catIdx])) return null;

  const candidates = collectHintCandidates(cat, catIdx, rows, cols, blocked, field);
  if (candidates.length === 0) return null;

  const scratch = blocked.slice();
  const bfsScratch: BfsScratch = createBfsScratch(total);
  const fwdQueue = new Int32Array(total);
  const fwdDist = new Int32Array(total);
  const stageADifficulty: Difficulty = difficulty === "hard" ? "normal" : difficulty;

  const stageA: Array<{ idx: number; score: number; catEscapes: boolean }> = [];

  for (const candIdx of candidates) {
    scratch[candIdx] = 1;
    const postField = computeEscapeField(rows, cols, scratch, bfsScratch);

    // Priority 1: Immediate 1-move win!
    if (!Number.isFinite(postField.dist[catIdx])) {
      scratch[candIdx] = 0;
      return candIdx;
    }

    // Priority 2: Check if cat can escape immediately on any open neighbor.
    const catNeighbors = getNeighborIndices(catIdx, rows, cols);
    let immediateEscape = false;
    for (const n of catNeighbors) {
      if (!scratch[n] && postField.dist[n] === 0) {
        immediateEscape = true;
        break;
      }
    }

    if (immediateEscape) {
      scratch[candIdx] = 0;
      stageA.push({ idx: candIdx, score: -10_000_000, catEscapes: true });
      continue;
    }

    const simCatIdx = evaluateCatMove(
      cat,
      rows,
      cols,
      scratch,
      stageADifficulty,
      seed,
      step,
      postField,
      { prevCatIdx },
    ).chosenMove;

    if (simCatIdx === null) {
      scratch[candIdx] = 0;
      return candIdx;
    }

    const fwd = evaluateEscapeFromCat(simCatIdx, rows, cols, scratch, fwdQueue, fwdDist);
    const nextDist = postField.dist[simCatIdx];
    const nextRoutes = postField.routes[simCatIdx];

    let score = 0;
    if (fwd.immediateBorderExits >= 2) {
      score -= 2_000_000;
    } else if (fwd.immediateBorderExits === 1 && fwd.singleBorderExitIdx !== -1) {
      scratch[fwd.singleBorderExitIdx] = 1;
      const field2 = computeEscapeField(rows, cols, scratch, bfsScratch);
      if (!Number.isFinite(field2.dist[simCatIdx])) {
        score += 300_000;
      }
      scratch[fwd.singleBorderExitIdx] = 0;
    }

    score += Math.min(nextDist, 20) * 12_000;
    score -= fwd.potential * 10_000;
    score -= Math.min(nextRoutes, 100) * 25;

    if (nextDist >= 2) {
      const dCat = hexDistance(cat, fromIndex(candIdx, cols));
      if (dCat === 2) score += 180;
      else if (dCat === 1) score -= 220;
    }

    scratch[candIdx] = 0;
    stageA.push({ idx: candIdx, score, catEscapes: false });
  }

  stageA.sort((a, b) => b.score - a.score);

  if (stageA[0]?.catEscapes) {
    // Already lost (>=2 adjacent border exits); point to the cat's best escape cell.
    return evaluateCatMove(cat, rows, cols, blocked, difficulty, seed, step, field, {
      prevCatIdx,
    }).chosenMove;
  }

  if (total > SVG_HINT_CELL_LIMIT) {
    return stageA[0].idx;
  }

  // Stage B: Exact difficulty reply + post-reply min-cut & forced-win verification on top candidates.
  const topCandidates = stageA.filter((c) => !c.catEscapes).slice(0, STAGE_B_TOP_K);
  let bestIdx = topCandidates[0].idx;
  let bestFinalScore = -Infinity;

  for (const cand of topCandidates) {
    scratch[cand.idx] = 1;
    const postField = computeEscapeField(rows, cols, scratch, bfsScratch);

    const exactCatIdx = evaluateCatMove(
      cat,
      rows,
      cols,
      scratch,
      difficulty,
      seed,
      step,
      postField,
      { prevCatIdx },
    ).chosenMove;

    if (exactCatIdx === null) {
      scratch[cand.idx] = 0;
      return cand.idx;
    }

    const exactCat = fromIndex(exactCatIdx, cols);
    if (isBorder(exactCat.x, exactCat.y, rows, cols)) {
      scratch[cand.idx] = 0;
      continue;
    }

    const fwd = evaluateEscapeFromCat(exactCatIdx, rows, cols, scratch, fwdQueue, fwdDist);
    const nextDist = postField.dist[exactCatIdx];
    const nextRoutes = postField.routes[exactCatIdx];
    const postMinCut = computeMinVertexCut(exactCat, rows, cols, scratch);

    let score = 0;
    if (fwd.immediateBorderExits >= 2) {
      score -= 2_000_000;
    } else if (fwd.immediateBorderExits === 1 && fwd.singleBorderExitIdx !== -1) {
      scratch[fwd.singleBorderExitIdx] = 1;
      const field2 = computeEscapeField(rows, cols, scratch, bfsScratch);
      if (!Number.isFinite(field2.dist[exactCatIdx])) {
        score += 300_000;
      }
      scratch[fwd.singleBorderExitIdx] = 0;
    }

    score += Math.min(nextDist, 20) * 12_000;
    score -= postMinCut.size * 25_000;
    score -= fwd.potential * 10_000;
    score -= Math.min(nextRoutes, 100) * 25;

    if (postMinCut.size <= 4 && fwd.immediateBorderExits < 2) {
      if (canOptimalPlayerCatchCat(exactCat, rows, cols, scratch, 4)) {
        score += 500_000;
      }
    }

    if (nextDist >= 2) {
      const dCat = hexDistance(cat, fromIndex(cand.idx, cols));
      if (dCat === 2) score += 180;
      else if (dCat === 1) score -= 220;
    }

    scratch[cand.idx] = 0;
    if (score > bestFinalScore) {
      bestFinalScore = score;
      bestIdx = cand.idx;
    }
  }

  return bestIdx;
}
