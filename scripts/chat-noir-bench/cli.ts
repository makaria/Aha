import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { Worker } from "node:worker_threads";
import type { Difficulty } from "../../src/games/chat-noir/engine/cat/strategies.ts";
import {
  aggregateAblation,
  aggregateMatrix,
  collectAnomalies,
  evaluateGates,
  formatReportMarkdown,
} from "./stats.ts";
import type {
  AblationSeedRecord,
  BenchConfig,
  BenchReport,
  DeterminismSeedRecord,
  ExperimentKind,
  MatrixSeedRecord,
  WorkerResult,
  WorkerTask,
} from "./types.ts";

function parseArgs(argv: string[]): BenchConfig {
  const map = new Map<string, string>();
  const flags = new Set<string>();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq !== -1) {
      map.set(arg.slice(2, eq), arg.slice(eq + 1));
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      map.set(arg.slice(2), argv[++i]);
    } else {
      flags.add(arg.slice(2));
    }
  }

  const expRaw = map.get("exp") ?? "all";
  const experiments: ExperimentKind[] =
    expRaw === "all"
      ? ["matrix", "ablation", "determinism"]
      : (expRaw.split(",") as ExperimentKind[]);

  const sizes = (map.get("sizes") ?? "9,11,13")
    .split(",")
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 7);

  const difficulties = (map.get("diffs") ?? "easy,normal,hard")
    .split(",")
    .map((d) => d.trim() as Difficulty);

  const seeds = Number.parseInt(map.get("seeds") ?? "100", 10);
  const defaultWorkers = Math.max(1, os.cpus().length - 1);
  const workers = Math.max(1, Number.parseInt(map.get("workers") ?? String(defaultWorkers), 10));

  return {
    experiments,
    sizes,
    difficulties,
    seeds,
    workers,
    outPath: map.get("out"),
    comparePath: map.get("compare"),
    ci: flags.has("ci"),
    baseUrl: map.get("base-url") ?? "https://makaria.github.io/Aha/Chat-Noir",
  };
}

function buildTasks(config: BenchConfig): WorkerTask[] {
  const tasks: WorkerTask[] = [];

  if (config.experiments.includes("matrix")) {
    for (const size of config.sizes) {
      for (const difficulty of config.difficulties) {
        for (let i = 0; i < config.seeds; i++) {
          tasks.push({
            kind: "matrix",
            size,
            difficulty,
            seed: 200_000 + i * 7919 + 13,
          });
        }
      }
    }
  }

  if (config.experiments.includes("ablation")) {
    const ablationSizes = config.sizes.filter((s) => s >= 9);
    for (const size of ablationSizes) {
      for (let i = 0; i < config.seeds; i++) {
        tasks.push({
          kind: "ablation",
          size,
          seed: 800_000 + i * 7919 + 7,
        });
      }
    }
  }

  if (config.experiments.includes("determinism")) {
    const smokeCases: Array<{ size: number; difficulty: Difficulty; seed: number }> = [
      { size: 7, difficulty: "easy", seed: 700_101 },
      { size: 7, difficulty: "hard", seed: 700_202 },
      { size: 9, difficulty: "hard", seed: 319_944 },
      { size: 11, difficulty: "hard", seed: 900_011 },
      { size: 13, difficulty: "hard", seed: 900_013 },
      { size: 15, difficulty: "hard", seed: 900_015 },
      { size: 16, difficulty: "hard", seed: 170_168 },
      { size: 25, difficulty: "hard", seed: 900_025 },
      { size: 100, difficulty: "hard", seed: 900_100 },
    ];
    for (const c of smokeCases) {
      tasks.push({ kind: "determinism", ...c });
    }
  }

  return tasks;
}

async function runWorkerPool(
  tasks: readonly WorkerTask[],
  workerCount: number,
): Promise<WorkerResult[]> {
  if (tasks.length === 0) return [];

  const workerUrl = new URL("./worker.ts", import.meta.url);
  const loaderUrl = new URL("./resolve-ts.mjs", import.meta.url);
  const registerCode = `import { register } from "node:module"; register(${JSON.stringify(loaderUrl.href)});`;
  const execArgv = ["--import", `data:text/javascript,${encodeURIComponent(registerCode)}`];
  const actualWorkers = Math.min(workerCount, tasks.length);
  const results: WorkerResult[] = [];
  let nextIdx = 0;
  let completed = 0;
  const startTime = performance.now();

  return new Promise((resolve, reject) => {
    const pool: Worker[] = [];
    let failed = false;

    const cleanup = async () => {
      await Promise.all(pool.map((w) => w.terminate().catch(() => {})));
    };

    const dispatchNext = (worker: Worker) => {
      if (nextIdx >= tasks.length) return;
      worker.postMessage(tasks[nextIdx++]);
    };

    for (let i = 0; i < actualWorkers; i++) {
      const worker = new Worker(workerUrl, { execArgv });
      pool.push(worker);

      worker.on("message", async (res: WorkerResult) => {
        if (failed) return;
        results.push(res);
        completed++;

        if (completed % 20 === 0 || completed === tasks.length) {
          const elapsedSec = ((performance.now() - startTime) / 1000).toFixed(1);
          const pctStr = ((completed / tasks.length) * 100).toFixed(1);
          process.stderr.write(
            `\r[bench] ${completed}/${tasks.length} (${pctStr}%) | ${elapsedSec}s | workers=${actualWorkers}   `,
          );
        }

        if (completed === tasks.length) {
          process.stderr.write("\n");
          await cleanup();
          resolve(results);
        } else {
          dispatchNext(worker);
        }
      });

      worker.on("error", async (err) => {
        if (failed) return;
        failed = true;
        process.stderr.write("\n");
        await cleanup();
        reject(err);
      });

      dispatchNext(worker);
    }
  });
}

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const tasks = buildTasks(config);

  console.error(
    `[bench] Running ${tasks.length} tasks (exp=${config.experiments.join(",")}, sizes=${config.sizes.join(",")}, seeds=${config.seeds}, workers=${config.workers})`,
  );

  const rawResults = await runWorkerPool(tasks, config.workers);

  const matrixRecords: MatrixSeedRecord[] = [];
  const ablationRecords: AblationSeedRecord[] = [];
  const determinismRecords: DeterminismSeedRecord[] = [];

  for (const r of rawResults) {
    if (r.kind === "matrix") matrixRecords.push(r.record);
    else if (r.kind === "ablation") ablationRecords.push(r.record);
    else determinismRecords.push(r.record);
  }

  const matrix = aggregateMatrix(matrixRecords);
  const ablation = aggregateAblation(ablationRecords);
  const anomalies = collectAnomalies(matrixRecords, config.baseUrl);
  const gates = evaluateGates(matrix, ablation, determinismRecords);

  const report: BenchReport = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    config: {
      seeds: config.seeds,
      sizes: config.sizes,
      difficulties: config.difficulties,
    },
    matrix,
    ablation,
    determinism: determinismRecords,
    anomalies,
    gates,
  };

  let baseline: BenchReport | undefined;
  if (config.comparePath) {
    baseline = JSON.parse(fs.readFileSync(config.comparePath, "utf8")) as BenchReport;
  }

  const markdown = formatReportMarkdown(report, baseline);
  console.log(markdown);

  if (config.outPath) {
    const absOut = path.resolve(config.outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2), "utf8");
    console.error(`[bench] Saved JSON report -> ${absOut}`);
  }

  if (config.ci) {
    const failedGates = gates.filter((g) => !g.passed);
    if (failedGates.length > 0) {
      console.error(`[bench] CI FAILED (${failedGates.length} gate(s) failed)`);
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
