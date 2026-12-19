import type { Difficulty } from "../../src/games/chat-noir/engine/cat/strategies.ts";
import type {
  AblationSeedRecord,
  AblationSizeSummary,
  AnomalyItem,
  BenchReport,
  DeterminismSeedRecord,
  GateCheck,
  LatencySummary,
  MatrixCellSummary,
  MatrixSeedRecord,
} from "./types.ts";

const ALL_DIFFS: readonly Difficulty[] = ["easy", "normal", "hard"];

function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function summarizeLatency(values: number[]): LatencySummary {
  if (values.length === 0) return { avg: 0, p50: 0, p95: 0, max: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  return {
    avg: round(sum / sorted.length, 2),
    p50: round(pick(0.5), 2),
    p95: round(pick(0.95), 2),
    max: round(sorted[sorted.length - 1], 2),
  };
}

function wilsonCI95(wins: number, total: number): readonly [number, number] {
  if (total === 0) return [0, 0];
  const z = 1.959964;
  const p = wins / total;
  const denom = 1 + (z * z) / total;
  const center = p + (z * z) / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total);
  return [
    round(Math.max(0, (center - margin) / denom), 4),
    round(Math.min(1, (center + margin) / denom), 4),
  ];
}

export function aggregateMatrix(records: readonly MatrixSeedRecord[]): MatrixCellSummary[] {
  const groups = new Map<string, MatrixSeedRecord[]>();
  for (const r of records) {
    const key = `${r.size}:${r.difficulty}`;
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }

  const summaries: MatrixCellSummary[] = [];
  for (const list of groups.values()) {
    const { size, difficulty } = list[0];
    const n = list.length;
    const verifiedCount = list.filter((r) => r.verified).length;
    const strongWins = list.filter((r) => r.strongWon).length;
    const casualWins = list.filter((r) => r.casualWon).length;
    const randomWins = list.filter((r) => r.randomWon).length;

    const extraWallDist: Record<string, number> = {};
    for (const r of list) {
      const k = `+${r.usedExtraWalls}`;
      extraWallDist[k] = (extraWallDist[k] ?? 0) + 1;
    }

    const strongWinTurns = list.filter((r) => r.strongWon).map((r) => r.strongTurns);
    const avgStrongTurns =
      strongWinTurns.length > 0
        ? strongWinTurns.reduce((a, b) => a + b, 0) / strongWinTurns.length
        : 0;

    const depthSamples = list.filter((r) => r.deepAvgDepth > 0).map((r) => r.deepAvgDepth);
    const deepAvgDepth =
      depthSamples.length > 0 ? depthSamples.reduce((a, b) => a + b, 0) / depthSamples.length : 0;

    summaries.push({
      size,
      difficulty,
      seeds: n,
      verifiedRate: round(verifiedCount / n, 4),
      strongWinRate: round(strongWins / n, 4),
      strongWinCI95: wilsonCI95(strongWins, n),
      casualWinRate: round(casualWins / n, 4),
      randomWinRate: round(randomWins / n, 4),
      avgWalls: round(list.reduce((a, r) => a + r.wallCount, 0) / n, 2),
      avgExtraWalls: round(list.reduce((a, r) => a + r.usedExtraWalls, 0) / n, 2),
      extraWallDist,
      avgMaxLocalBall: round(list.reduce((a, r) => a + r.maxLocalBall, 0) / n, 2),
      maxLocalBallPeak: Math.max(...list.map((r) => r.maxLocalBall)),
      avgNearCat: round(list.reduce((a, r) => a + r.nearCatWalls, 0) / n, 2),
      avgStrongTurns: round(avgStrongTurns, 2),
      genMs: summarizeLatency(list.map((r) => r.genMs)),
      catMoveMs: summarizeLatency(list.map((r) => r.catMoveAvgMs)),
      deepAvgDepth: round(deepAvgDepth, 2),
    });
  }

  const diffOrder: Record<Difficulty, number> = { easy: 0, normal: 1, hard: 2 };
  summaries.sort((a, b) => a.size - b.size || diffOrder[a.difficulty] - diffOrder[b.difficulty]);
  return summaries;
}

export function aggregateAblation(records: readonly AblationSeedRecord[]): AblationSizeSummary[] {
  const groups = new Map<number, AblationSeedRecord[]>();
  for (const r of records) {
    const list = groups.get(r.size) ?? [];
    list.push(r);
    groups.set(r.size, list);
  }

  const out: AblationSizeSummary[] = [];
  for (const [size, list] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
    const n = list.length;
    const byCat = {} as AblationSizeSummary["byCat"];

    for (const diff of ALL_DIFFS) {
      const strongWins = list.filter((r) => r.results[diff].strongWon).length;
      const casualWins = list.filter((r) => r.results[diff].casualWon).length;
      const turns = list.map((r) => r.results[diff].strongTurns);
      const ms = list.map((r) => r.results[diff].catMoveAvgMs);
      byCat[diff] = {
        strongWinRate: round(strongWins / n, 4),
        casualWinRate: round(casualWins / n, 4),
        avgStrongTurns: round(turns.reduce((a, b) => a + b, 0) / n, 2),
        catMoveAvgMs: round(ms.reduce((a, b) => a + b, 0) / n, 2),
      };
    }

    out.push({
      size,
      seeds: n,
      avgWalls: round(list.reduce((a, r) => a + r.wallCount, 0) / n, 2),
      byCat,
    });
  }

  return out;
}

export function collectAnomalies(
  records: readonly MatrixSeedRecord[],
  baseUrl: string,
  limit = 25,
): AnomalyItem[] {
  const anomalies: AnomalyItem[] = [];

  for (const r of records) {
    const replayUrl = `${baseUrl}?d=${r.difficulty}&s=${r.seed}&r=${r.size}&c=${r.size}`;

    if (!r.verified) {
      anomalies.push({
        reason: "UNVERIFIED_BOARD",
        size: r.size,
        difficulty: r.difficulty,
        seed: r.seed,
        detail: `attempts=${r.attempts}, walls=${r.wallCount}, extra=+${r.usedExtraWalls}`,
        replayUrl,
      });
    } else if (r.randomWon) {
      anomalies.push({
        reason: "RANDOM_BOT_WON",
        size: r.size,
        difficulty: r.difficulty,
        seed: r.seed,
        detail: `walls=${r.wallCount}, local=${r.maxLocalBall}`,
        replayUrl,
      });
    } else if (r.size >= 9 && r.difficulty === "hard" && r.maxLocalBall > 4) {
      anomalies.push({
        reason: "LOCAL_CAGE_VIOLATION",
        size: r.size,
        difficulty: r.difficulty,
        seed: r.seed,
        detail: `maxLocalBall=${r.maxLocalBall} (>4), nearCat=${r.nearCatWalls}`,
        replayUrl,
      });
    } else if (r.genMs > 2500) {
      anomalies.push({
        reason: "SLOW_GENERATION",
        size: r.size,
        difficulty: r.difficulty,
        seed: r.seed,
        detail: `genMs=${round(r.genMs, 1)}ms, attempts=${r.attempts}, extra=+${r.usedExtraWalls}`,
        replayUrl,
      });
    }

    if (anomalies.length >= limit) break;
  }

  return anomalies;
}

export function evaluateGates(
  matrix: readonly MatrixCellSummary[],
  ablation: readonly AblationSizeSummary[],
  determinism: readonly DeterminismSeedRecord[],
): GateCheck[] {
  const gates: GateCheck[] = [];

  const unverifiedCells = matrix.filter((c) => c.size >= 9 && c.verifiedRate < 0.98);
  gates.push({
    name: "solvability_verified_rate >= 98%",
    passed: unverifiedCells.length === 0,
    detail:
      unverifiedCells.length === 0
        ? "All cells >= 98%"
        : unverifiedCells
            .map((c) => `${c.size}x${c.size} ${c.difficulty}=${pct(c.verifiedRate)}`)
            .join(", "),
  });

  const randomLeaky = matrix.filter((c) => c.randomWinRate > 0);
  gates.push({
    name: "random_bot_win_rate == 0%",
    passed: randomLeaky.length === 0,
    detail:
      randomLeaky.length === 0
        ? "0% across all cells"
        : randomLeaky
            .map((c) => `${c.size}x${c.size} ${c.difficulty}=${pct(c.randomWinRate)}`)
            .join(", "),
  });

  const cageViolations = matrix.filter(
    (c) => c.size >= 9 && c.difficulty === "hard" && c.maxLocalBallPeak > 4,
  );
  gates.push({
    name: "hard_dispersion maxLocalBall <= 4",
    passed: cageViolations.length === 0,
    detail:
      cageViolations.length === 0
        ? "All Hard boards dispersed (peak <= 4)"
        : cageViolations
            .map((c) => `${c.size}x${c.size} ${c.difficulty} peak=${c.maxLocalBallPeak}`)
            .join(", "),
  });

  const nonMonotoneSizes: string[] = [];
  const sizes = [...new Set(matrix.map((c) => c.size))].filter((s) => s >= 9);
  for (const s of sizes) {
    const byDiff = new Map(matrix.filter((c) => c.size === s).map((c) => [c.difficulty, c]));
    const e = byDiff.get("easy");
    const n = byDiff.get("normal");
    const h = byDiff.get("hard");
    if (e && n && h) {
      const ok =
        e.casualWinRate >= n.casualWinRate &&
        n.casualWinRate >= h.casualWinRate &&
        h.casualWinRate <= 0.15;
      if (!ok) {
        nonMonotoneSizes.push(
          `${s}x${s}(E:${pct(e.casualWinRate)} N:${pct(n.casualWinRate)} H:${pct(h.casualWinRate)})`,
        );
      }
    }
  }
  gates.push({
    name: "same_size_difficulty_separation",
    passed: nonMonotoneSizes.length === 0,
    detail:
      nonMonotoneSizes.length === 0
        ? "Monotone across all sizes >= 9"
        : nonMonotoneSizes.join("; "),
  });

  if (ablation.length > 0) {
    const weakSep = ablation.filter(
      (a) => a.byCat.hard.strongWinRate > a.byCat.normal.strongWinRate + 0.05,
    );
    gates.push({
      name: "fixed_layout_ai_ladder_monotone",
      passed: weakSep.length === 0,
      detail:
        weakSep.length === 0
          ? "Cat AI ladder monotone on fixed Hard layouts"
          : weakSep.map((a) => `${a.size}x${a.size}`).join(", "),
    });
  }

  const slowHard = matrix.filter((c) => c.difficulty === "hard" && c.genMs.p95 > 2000);
  gates.push({
    name: "hard_generation_p95 <= 2000ms",
    passed: slowHard.length === 0,
    detail:
      slowHard.length === 0
        ? "All Hard cells p95 <= 2000ms"
        : slowHard.map((c) => `${c.size}x${c.size} p95=${c.genMs.p95}ms`).join(", "),
  });

  if (determinism.length > 0) {
    const detFail = determinism.filter((d) => !d.boardBitIdentical || !d.gameBitIdentical);
    gates.push({
      name: "determinism_100pct_reproducible",
      passed: detFail.length === 0,
      detail:
        detFail.length === 0
          ? `${determinism.length}/${determinism.length} bit-identical`
          : `${detFail.length} mismatches`,
    });
  }

  return gates;
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export function formatReportMarkdown(report: BenchReport, baseline?: BenchReport): string {
  const lines: string[] = [];
  lines.push(`# Chat Noir Benchmark Report (${report.generatedAt})`);
  lines.push(`Node: ${report.nodeVersion} | Seeds/cell: ${report.config.seeds}`);
  lines.push("");

  if (report.matrix.length > 0) {
    lines.push("## 1. Full Matrix (Generation + Dual-Blocker Gate)");
    lines.push("");
    lines.push(
      "| Board | Verified | Strong Win | Casual Win | Rand | Walls (+Extra) | Local(Peak) | NearCat | Turns | Gen P50/P95 | Cat Avg/Max | DeepDepth |",
    );
    lines.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
    for (const c of report.matrix) {
      lines.push(
        `| ${c.size}x${c.size} ${c.difficulty} | ${pct(c.verifiedRate)} | ${pct(c.strongWinRate)} | ${pct(c.casualWinRate)} | ${pct(c.randomWinRate)} | ${c.avgWalls} (+${c.avgExtraWalls}) | ${c.avgMaxLocalBall} (${c.maxLocalBallPeak}) | ${c.avgNearCat} | ${c.avgStrongTurns} | ${c.genMs.p50}/${c.genMs.p95}ms | ${c.catMoveMs.avg}/${c.catMoveMs.max}ms | ${c.deepAvgDepth || "-"} |`,
      );
    }
    lines.push("");
  }

  if (report.ablation.length > 0) {
    lines.push("## 2. Fixed-Layout Cat AI Isolation (Hard Layout, Swap Cat Only)");
    lines.push("");
    lines.push(
      "| Size | Avg Walls | Easy (Strong/Casual) | Normal (Strong/Casual) | Hard (Strong/Casual) |",
    );
    lines.push("|---|---:|---:|---:|---:|");
    for (const a of report.ablation) {
      const fmt = (d: Difficulty) =>
        `${pct(a.byCat[d].strongWinRate)} / ${pct(a.byCat[d].casualWinRate)}`;
      lines.push(
        `| ${a.size}x${a.size} | ${a.avgWalls} | ${fmt("easy")} | ${fmt("normal")} | ${fmt("hard")} |`,
      );
    }
    lines.push("");
  }

  if (report.determinism.length > 0) {
    lines.push("## 3. Determinism & Boundary Smoke Test");
    lines.push("");
    lines.push("| Board | Seed | Board Bit-Eq | Game Bit-Eq | Gen ms | First Move ms |");
    lines.push("|---|---:|:---:|:---:|---:|---:|");
    for (const d of report.determinism) {
      lines.push(
        `| ${d.size}x${d.size} ${d.difficulty} | ${d.seed} | ${d.boardBitIdentical ? "PASS" : "FAIL"} | ${d.gameBitIdentical ? "PASS" : "FAIL"} | ${round(d.genMs, 2)} | ${round(d.firstMoveMs, 2)} |`,
      );
    }
    lines.push("");
  }

  if (baseline && report.matrix.length > 0) {
    lines.push(`## 4. Baseline A/B Diff (vs ${baseline.generatedAt})`);
    lines.push("");
    lines.push(
      "| Board | Δ Verified | Δ Strong Win | Δ Casual Win | Δ Walls | Δ Local | Δ Gen P95 |",
    );
    lines.push("|---|---:|---:|---:|---:|---:|---:|");
    const baseMap = new Map(baseline.matrix.map((c) => [`${c.size}:${c.difficulty}`, c]));
    const deltaPct = (cur: number, prev: number) => {
      const d = (cur - prev) * 100;
      return `${d >= 0 ? "+" : ""}${d.toFixed(1)}pp`;
    };
    const deltaNum = (cur: number, prev: number, unit = "") => {
      const d = cur - prev;
      return `${d >= 0 ? "+" : ""}${d.toFixed(2)}${unit}`;
    };
    for (const c of report.matrix) {
      const b = baseMap.get(`${c.size}:${c.difficulty}`);
      if (!b) continue;
      lines.push(
        `| ${c.size}x${c.size} ${c.difficulty} | ${deltaPct(c.verifiedRate, b.verifiedRate)} | ${deltaPct(c.strongWinRate, b.strongWinRate)} | ${deltaPct(c.casualWinRate, b.casualWinRate)} | ${deltaNum(c.avgWalls, b.avgWalls)} | ${deltaNum(c.avgMaxLocalBall, b.avgMaxLocalBall)} | ${deltaNum(c.genMs.p95, b.genMs.p95, "ms")} |`,
      );
    }
    lines.push("");
  }

  lines.push("## 5. CI Gates");
  lines.push("");
  for (const g of report.gates) {
    lines.push(`- [${g.passed ? "PASS" : "FAIL"}] **${g.name}**: ${g.detail}`);
  }
  lines.push("");

  if (report.anomalies.length > 0) {
    lines.push(`## 6. Anomalies (showing ${report.anomalies.length})`);
    lines.push("");
    for (const a of report.anomalies) {
      lines.push(
        `- **${a.reason}** (${a.size}x${a.size} ${a.difficulty}, seed=${a.seed}): ${a.detail} — ${a.replayUrl}`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}
