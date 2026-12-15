import { fromIndex, getNeighborIndices, toIndex } from "../hex";
import type { Difficulty, EscapeField, HexCoord } from "../types";
import { countOpenNeighbors, tracePrimaryEscapePath } from "./bfs";
import { evaluateCatMove } from "./strategies";

export interface CandidateEval {
  cellIdx: number;
  coord: HexCoord;
  dist: number;
  routes: number;
  mobility: number;
  /** For Hard (2-ply Minimax): the player's strongest simulated counter-block cell. */
  worstCounterBlockIdx?: number;
  worstCounterBlockCoord?: HexCoord;
  postBlockDist?: number;
  chosen: boolean;
}

export interface CatThoughtTrace {
  difficulty: Difficulty;
  /** BFS layers expanding inward from border: layers[0] = border exits, layers[k] = dist k. */
  bfsLayers: number[][];
  candidates: CandidateEval[];
  chosenMove: number | null;
  primaryPath: number[];
  /** Plain-English 3-step chain-of-thought explaining how the algorithm made its decision. */
  thoughtSteps: string[];
}

function fmtCoord(c: HexCoord): string {
  return `(${c.x + 1},${c.y + 1})`;
}

function fmtDist(d: number): string {
  return Number.isFinite(d) ? String(d) : "∞";
}

function buildThoughtSteps(
  difficulty: Difficulty,
  catDist: number,
  borderCount: number,
  candidates: CandidateEval[],
  chosen: CandidateEval | undefined,
): string[] {
  if (!Number.isFinite(catDist) || !chosen) {
    return [
      `1. Reverse BFS: Expanded from ${borderCount} open border exits — no path reaches Neko (dist = ∞).`,
      "2. Decision: Every escape route is sealed. Neko is trapped!",
    ];
  }

  const step1 = `1. Reverse BFS: Seeded ${borderCount} border exits (d=0) and expanded ${catDist} layers inward to Neko.`;

  if (difficulty === "easy") {
    const minDist = Math.min(...candidates.map((c) => c.dist));
    const tied = candidates.filter((c) => c.dist === minDist).map((c) => fmtCoord(c.coord));
    return [
      step1,
      `2. Greedy BFS: Checked ${candidates.length} open neighbors; min distance is d=${minDist} at ${tied.join(", ")}.`,
      `3. Decision: Picked ${fmtCoord(chosen.coord)} (d=${chosen.dist}) without checking route count or counter-blocks.`,
    ];
  }

  if (difficulty === "normal") {
    const summary = candidates
      .slice(0, 4)
      .map((c) => `${fmtCoord(c.coord)} d=${fmtDist(c.dist)}, ${c.routes}r${c.chosen ? " ★" : ""}`)
      .join(" · ");
    return [
      step1,
      `2. DAG Route Counting: Scored neighbors by (min dist, max routes): ${summary}.`,
      `3. Decision: Picked ${fmtCoord(chosen.coord)} (d=${chosen.dist}, ${chosen.routes} shortest routes) to avoid bottlenecks.`,
    ];
  }

  // Hard: 2-Ply Adversarial Minimax
  const counterText = chosen.worstCounterBlockCoord
    ? `if Neko jumps to ${fmtCoord(chosen.coord)}, your strongest block is ${fmtCoord(chosen.worstCounterBlockCoord)} (leaving d=${fmtDist(chosen.postBlockDist ?? chosen.dist)})`
    : `Neko escapes directly at ${fmtCoord(chosen.coord)}`;

  const alt = candidates.find((c) => !c.chosen && c.worstCounterBlockCoord);
  const compareText = alt
    ? ` Beats ${fmtCoord(alt.coord)} where blocking ${fmtCoord(alt.worstCounterBlockCoord!)} leaves d=${fmtDist(alt.postBlockDist ?? alt.dist)}.`
    : "";

  return [
    step1,
    `2. 2-Ply Minimax: Simulated your strongest counter-block against each candidate — ${counterText}.${compareText}`,
    `3. Decision: Chose ${fmtCoord(chosen.coord)} for the highest worst-case escape resilience.`,
  ];
}

/**
 * Produces a full educational chain-of-thought trace of how Neko's AI evaluates the board:
 *   1. Multi-source reverse BFS layers expanding from border exits to Neko.
 *   2. Per-neighbor candidate evaluation (including simulated counter-blocks on Hard).
 *   3. Chosen move, primary escape path, and plain-English explanation steps.
 */
export function traceCatThought(
  cat: HexCoord,
  rows: number,
  cols: number,
  blocked: Uint8Array,
  difficulty: Difficulty,
  seed = 0,
  step = 0,
  precomputedField?: EscapeField,
  prevCatIdx?: number,
): CatThoughtTrace {
  const evaluation = evaluateCatMove(
    cat,
    rows,
    cols,
    blocked,
    difficulty,
    seed,
    step,
    precomputedField,
    { collectTrace: true, prevCatIdx },
  );
  const { field, chosenMove, minimaxReports } = evaluation;
  const catIdx = toIndex(cat.x, cat.y, cols);
  const catDist = field.dist[catIdx];

  // Collect BFS layers from border (layer 0) up to Neko's distance layer.
  const maxLayer = Number.isFinite(catDist) ? Math.min(catDist, 12) : 0;
  const bfsLayers: number[][] = Array.from({ length: maxLayer + 1 }, () => []);
  let borderCount = 0;

  for (let idx = 0; idx < rows * cols; idx++) {
    if (blocked[idx]) continue;
    const d = field.dist[idx];
    if (d === 0) borderCount++;
    if (Number.isFinite(d) && d <= maxLayer) {
      bfsLayers[d].push(idx);
    }
  }

  const neighbors = getNeighborIndices(catIdx, rows, cols).filter((n) => !blocked[n]);

  const candidates: CandidateEval[] = neighbors.map((nIdx) => {
    const coord = fromIndex(nIdx, cols);
    const base: CandidateEval = {
      cellIdx: nIdx,
      coord,
      dist: field.dist[nIdx],
      routes: field.routes[nIdx],
      mobility: countOpenNeighbors(nIdx, rows, cols, blocked),
      chosen: nIdx === chosenMove,
    };

    const report = minimaxReports?.get(nIdx);
    if (report?.worstCounterBlockIdx !== undefined) {
      base.worstCounterBlockIdx = report.worstCounterBlockIdx;
      base.worstCounterBlockCoord = fromIndex(report.worstCounterBlockIdx, cols);
      base.postBlockDist = report.postBlockDist;
    }

    return base;
  });

  candidates.sort((a, b) => {
    if (a.chosen !== b.chosen) return a.chosen ? -1 : 1;
    if (a.dist !== b.dist) return a.dist - b.dist;
    return b.routes - a.routes;
  });

  const chosen = candidates.find((c) => c.chosen);
  const primaryPath = chosenMove !== null ? tracePrimaryEscapePath(chosenMove, field, blocked) : [];

  return {
    difficulty,
    bfsLayers,
    candidates,
    chosenMove,
    primaryPath,
    thoughtSteps: buildThoughtSteps(difficulty, catDist, borderCount, candidates, chosen),
  };
}
