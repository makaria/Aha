import type { Difficulty } from "../../src/games/chat-noir/engine/cat/strategies.ts";

export type ExperimentKind = "matrix" | "ablation" | "determinism";

export interface BenchConfig {
  readonly experiments: readonly ExperimentKind[];
  readonly sizes: readonly number[];
  readonly difficulties: readonly Difficulty[];
  readonly seeds: number;
  readonly workers: number;
  readonly outPath?: string;
  readonly comparePath?: string;
  readonly ci: boolean;
  readonly baseUrl: string;
}

export type WorkerTask =
  | {
      readonly kind: "matrix";
      readonly size: number;
      readonly difficulty: Difficulty;
      readonly seed: number;
    }
  | {
      readonly kind: "ablation";
      readonly size: number;
      readonly seed: number;
    }
  | {
      readonly kind: "determinism";
      readonly size: number;
      readonly difficulty: Difficulty;
      readonly seed: number;
    };

export interface MatrixSeedRecord {
  readonly size: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly genMs: number;
  readonly verified: boolean;
  readonly wallCount: number;
  readonly usedExtraWalls: number;
  readonly attempts: number;
  readonly maxLocalBall: number;
  readonly nearCatWalls: number;
  readonly coveredSectors: number;
  readonly maxConsecutiveEmptySectors: number;
  readonly strongWon: boolean;
  readonly strongTurns: number;
  readonly casualWon: boolean;
  readonly casualTurns: number;
  readonly randomWon: boolean;
  readonly catMoveAvgMs: number;
  readonly catMoveMaxMs: number;
  readonly deepAvgDepth: number;
}

export interface AblationSeedRecord {
  readonly size: number;
  readonly seed: number;
  readonly wallCount: number;
  readonly results: Record<
    Difficulty,
    {
      readonly strongWon: boolean;
      readonly strongTurns: number;
      readonly casualWon: boolean;
      readonly casualTurns: number;
      readonly catMoveAvgMs: number;
    }
  >;
}

export interface DeterminismSeedRecord {
  readonly size: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly boardBitIdentical: boolean;
  readonly gameBitIdentical: boolean;
  readonly genMs: number;
  readonly firstMoveMs: number;
}

export type WorkerResult =
  | { readonly kind: "matrix"; readonly record: MatrixSeedRecord }
  | { readonly kind: "ablation"; readonly record: AblationSeedRecord }
  | { readonly kind: "determinism"; readonly record: DeterminismSeedRecord };

export interface LatencySummary {
  readonly avg: number;
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
}

export interface MatrixCellSummary {
  readonly size: number;
  readonly difficulty: Difficulty;
  readonly seeds: number;
  readonly verifiedRate: number;
  readonly strongWinRate: number;
  readonly strongWinCI95: readonly [number, number];
  readonly casualWinRate: number;
  readonly randomWinRate: number;
  readonly avgWalls: number;
  readonly avgExtraWalls: number;
  readonly extraWallDist: Record<string, number>;
  readonly avgMaxLocalBall: number;
  readonly maxLocalBallPeak: number;
  readonly avgNearCat: number;
  readonly avgStrongTurns: number;
  readonly genMs: LatencySummary;
  readonly catMoveMs: LatencySummary;
  readonly deepAvgDepth: number;
}

export interface AblationSizeSummary {
  readonly size: number;
  readonly seeds: number;
  readonly avgWalls: number;
  readonly byCat: Record<
    Difficulty,
    {
      readonly strongWinRate: number;
      readonly casualWinRate: number;
      readonly avgStrongTurns: number;
      readonly catMoveAvgMs: number;
    }
  >;
}

export interface AnomalyItem {
  readonly reason: string;
  readonly size: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly detail: string;
  readonly replayUrl: string;
}

export interface GateCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface BenchReport {
  readonly generatedAt: string;
  readonly nodeVersion: string;
  readonly config: {
    readonly seeds: number;
    readonly sizes: readonly number[];
    readonly difficulties: readonly Difficulty[];
  };
  readonly matrix: readonly MatrixCellSummary[];
  readonly ablation: readonly AblationSizeSummary[];
  readonly determinism: readonly DeterminismSeedRecord[];
  readonly anomalies: readonly AnomalyItem[];
  readonly gates: readonly GateCheck[];
}
