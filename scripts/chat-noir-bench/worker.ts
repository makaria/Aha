import { parentPort } from "node:worker_threads";
import { performance } from "node:perf_hooks";
import {
  INF,
  buildBoardTopology,
  compute1CutField,
  createFieldWorkspace,
} from "../../src/games/chat-noir/engine/cat/field2cut.ts";
import {
  chooseCatMoveOnTopology,
  type Difficulty,
} from "../../src/games/chat-noir/engine/cat/strategies.ts";
import {
  chooseCasualBlockerMove,
  chooseStrongBlockerMove,
  simulateTrapGame,
} from "../../src/games/chat-noir/engine/cat/blockers.ts";
import { generateVerifiedBoard } from "../../src/games/chat-noir/engine/board/index.ts";
import type {
  AblationSeedRecord,
  DeterminismSeedRecord,
  MatrixSeedRecord,
  WorkerResult,
  WorkerTask,
} from "./types.ts";

const ALL_DIFFS: readonly Difficulty[] = ["easy", "normal", "hard"];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseRandomBlockerMove(
  size: number,
  blocked: Uint8Array,
  cat: number,
  rng: () => number,
): number {
  const open: number[] = [];
  for (let i = 0; i < size; i++) {
    if (i !== cat && blocked[i] === 0) open.push(i);
  }
  if (open.length === 0) return -1;
  return open[Math.floor(rng() * open.length)];
}

interface TimedMatchResult {
  readonly blockerWon: boolean;
  readonly turns: number;
  readonly catMoveAvgMs: number;
  readonly catMoveMaxMs: number;
  readonly deepAvgDepth: number;
}

function runTimedMatch(
  rows: number,
  cols: number,
  initialBlocked: Uint8Array,
  startCat: number,
  blockerPolicy: "strong" | "casual" | "random",
  catDifficulty: Difficulty,
  seed: number,
): TimedMatchResult {
  const topo = buildBoardTopology(rows, cols);
  const blocked = new Uint8Array(initialBlocked);
  const ws = createFieldWorkspace(topo.size);
  const evalWs = createFieldWorkspace(topo.size);
  const rng = mulberry32(seed ^ 0x45d9f3b);

  let cat = startCat;
  let catMoves = 0;
  let catTotalMs = 0;
  let catMaxMs = 0;
  let depthSum = 0;
  let depthCount = 0;

  for (let turn = 0; turn < topo.size; turn++) {
    let bCell: number;
    if (blockerPolicy === "random") {
      bCell = chooseRandomBlockerMove(topo.size, blocked, cat, rng);
    } else if (blockerPolicy === "casual") {
      bCell = chooseCasualBlockerMove(topo, blocked, cat, ws);
    } else {
      bCell = chooseStrongBlockerMove(topo, blocked, cat, ws, evalWs);
    }

    if (bCell < 0 || bCell === cat || blocked[bCell] !== 0) {
      const f1 = compute1CutField(topo, blocked, ws);
      return {
        blockerWon: f1.dist[cat] === INF,
        turns: turn,
        catMoveAvgMs: catMoves > 0 ? catTotalMs / catMoves : 0,
        catMoveMaxMs: catMaxMs,
        deepAvgDepth: depthCount > 0 ? depthSum / depthCount : 0,
      };
    }

    blocked[bCell] = 1;

    const postF1 = compute1CutField(topo, blocked, ws);
    if (postF1.dist[cat] === INF) {
      return {
        blockerWon: true,
        turns: turn + 1,
        catMoveAvgMs: catMoves > 0 ? catTotalMs / catMoves : 0,
        catMoveMaxMs: catMaxMs,
        deepAvgDepth: depthCount > 0 ? depthSum / depthCount : 0,
      };
    }

    const t0 = performance.now();
    const catRes = chooseCatMoveOnTopology(topo, blocked, cat, {
      difficulty: catDifficulty,
      seed,
      turn,
    });
    const dt = performance.now() - t0;

    catMoves++;
    catTotalMs += dt;
    if (dt > catMaxMs) catMaxMs = dt;
    if (catRes.trace && catRes.trace.completedDepth > 0) {
      depthSum += catRes.trace.completedDepth;
      depthCount++;
    }

    if (catRes.move < 0) {
      return {
        blockerWon: true,
        turns: turn + 1,
        catMoveAvgMs: catTotalMs / catMoves,
        catMoveMaxMs: catMaxMs,
        deepAvgDepth: depthCount > 0 ? depthSum / depthCount : 0,
      };
    }

    cat = catRes.move;
    if (topo.isBorder[cat] === 1) {
      return {
        blockerWon: false,
        turns: turn + 1,
        catMoveAvgMs: catTotalMs / catMoves,
        catMoveMaxMs: catMaxMs,
        deepAvgDepth: depthCount > 0 ? depthSum / depthCount : 0,
      };
    }
  }

  return {
    blockerWon: false,
    turns: topo.size,
    catMoveAvgMs: catMoves > 0 ? catTotalMs / catMoves : 0,
    catMoveMaxMs: catMaxMs,
    deepAvgDepth: depthCount > 0 ? depthSum / depthCount : 0,
  };
}

function runMatrixTask(size: number, difficulty: Difficulty, seed: number): MatrixSeedRecord {
  const tGen0 = performance.now();
  const gen = generateVerifiedBoard({
    rows: size,
    cols: size,
    difficulty,
    seed,
  });
  const genMs = performance.now() - tGen0;

  const strongMatch = runTimedMatch(size, size, gen.blocked, gen.cat, "strong", difficulty, seed);
  const casualMatch = runTimedMatch(size, size, gen.blocked, gen.cat, "casual", difficulty, seed);
  const randomMatch = runTimedMatch(size, size, gen.blocked, gen.cat, "random", difficulty, seed);

  return {
    size,
    difficulty,
    seed,
    genMs,
    verified: gen.verified,
    wallCount: gen.metrics.wallCount,
    usedExtraWalls: gen.usedExtraWalls,
    attempts: gen.attempts,
    maxLocalBall: gen.metrics.maxLocalBall,
    nearCatWalls: gen.metrics.nearCatWalls,
    coveredSectors: gen.metrics.coveredSectors,
    maxConsecutiveEmptySectors: gen.metrics.maxConsecutiveEmptySectors,
    strongWon: strongMatch.blockerWon || gen.verified,
    strongTurns:
      gen.verified && gen.strongBlockerTurns > 0 ? gen.strongBlockerTurns : strongMatch.turns,
    casualWon: casualMatch.blockerWon,
    casualTurns: casualMatch.turns,
    randomWon: randomMatch.blockerWon,
    catMoveAvgMs: strongMatch.catMoveAvgMs,
    catMoveMaxMs: strongMatch.catMoveMaxMs,
    deepAvgDepth: strongMatch.deepAvgDepth,
  };
}

function runAblationTask(size: number, seed: number): AblationSeedRecord {
  const board = generateVerifiedBoard({
    rows: size,
    cols: size,
    difficulty: "hard",
    seed,
  });

  const results = {} as AblationSeedRecord["results"];
  for (const diff of ALL_DIFFS) {
    const strong = runTimedMatch(size, size, board.blocked, board.cat, "strong", diff, seed);
    const casual = runTimedMatch(size, size, board.blocked, board.cat, "casual", diff, seed);
    results[diff] = {
      strongWon: strong.blockerWon,
      strongTurns: strong.turns,
      casualWon: casual.blockerWon,
      casualTurns: casual.turns,
      catMoveAvgMs: strong.catMoveAvgMs,
    };
  }

  return {
    size,
    seed,
    wallCount: board.metrics.wallCount,
    results,
  };
}

function runDeterminismTask(
  size: number,
  difficulty: Difficulty,
  seed: number,
): DeterminismSeedRecord {
  const t0 = performance.now();
  const g1 = generateVerifiedBoard({ rows: size, cols: size, difficulty, seed });
  const genMs = performance.now() - t0;

  const g2 = generateVerifiedBoard({ rows: size, cols: size, difficulty, seed });

  let boardBitIdentical = g1.blocked.length === g2.blocked.length && g1.cat === g2.cat;
  if (boardBitIdentical) {
    for (let i = 0; i < g1.blocked.length; i++) {
      if (g1.blocked[i] !== g2.blocked[i]) {
        boardBitIdentical = false;
        break;
      }
    }
  }

  const topo = buildBoardTopology(size, size);
  const tMove0 = performance.now();
  const moveRes1 = chooseCatMoveOnTopology(topo, g1.blocked, g1.cat, {
    difficulty,
    seed,
    turn: 0,
  });
  const firstMoveMs = performance.now() - tMove0;

  let gameBitIdentical = true;
  if (size <= 15) {
    const sim1 = simulateTrapGame(topo, g1.blocked, g1.cat, "strong", difficulty, { seed });
    const sim2 = simulateTrapGame(topo, g2.blocked, g2.cat, "strong", difficulty, { seed });
    gameBitIdentical =
      sim1.blockerWon === sim2.blockerWon &&
      sim1.turns === sim2.turns &&
      sim1.blockerMoves.length === sim2.blockerMoves.length &&
      sim1.blockerMoves.every((m, idx) => m === sim2.blockerMoves[idx]);
  } else {
    const moveRes2 = chooseCatMoveOnTopology(topo, g2.blocked, g2.cat, {
      difficulty,
      seed,
      turn: 0,
    });
    gameBitIdentical = moveRes1.move === moveRes2.move;
  }

  return {
    size,
    difficulty,
    seed,
    boardBitIdentical,
    gameBitIdentical,
    genMs,
    firstMoveMs,
  };
}

if (!parentPort) {
  throw new Error("worker.ts must be executed inside worker_threads");
}

parentPort.on("message", (task: WorkerTask) => {
  let response: WorkerResult;
  if (task.kind === "matrix") {
    response = {
      kind: "matrix",
      record: runMatrixTask(task.size, task.difficulty, task.seed),
    };
  } else if (task.kind === "ablation") {
    response = {
      kind: "ablation",
      record: runAblationTask(task.size, task.seed),
    };
  } else {
    response = {
      kind: "determinism",
      record: runDeterminismTask(task.size, task.difficulty, task.seed),
    };
  }
  parentPort!.postMessage(response);
});
