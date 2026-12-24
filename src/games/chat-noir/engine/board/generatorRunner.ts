import type { Difficulty } from "../cat/strategies";
import type { GenerationProgress } from "./index";
import type { WorkerGenerateRequest, WorkerGenerateResponse } from "./worker";

export interface BoardGenerationResult {
  rows: number;
  cols: number;
  difficulty: Difficulty;
  seed: number;
  blocked: Uint8Array;
}

export interface BoardWorkerLike {
  onmessage: ((event: MessageEvent<WorkerGenerateResponse>) => void) | null;
  onerror: ((ev: ErrorEvent) => unknown) | null;
  postMessage: (message: WorkerGenerateRequest) => void;
  terminate: () => void;
}

export interface BoardGenerationRunnerDeps {
  createWorker?: () => BoardWorkerLike | null;
  generateSync: (params: {
    rows: number;
    cols: number;
    difficulty: Difficulty;
    seed: number;
  }) => BoardGenerationResult;
  animationDelayMs?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
}

export interface BoardGenerationCallbacks {
  onAnimationStart: () => void;
  onProgress: (progress: GenerationProgress) => void;
  onComplete: (result: BoardGenerationResult, animated: boolean) => void;
}

const DEFAULT_ANIMATION_DELAY_MS = 100;

function defaultCreateWorker(): BoardWorkerLike | null {
  if (typeof Worker === "undefined") return null;
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

/**
 * Pure, testable controller for async Hard-board Web Worker generation with delayed
 * animation gating, stale-request cancellation, and synchronous fallback.
 */
export function createBoardGenerationRunner(deps: BoardGenerationRunnerDeps) {
  const createWorker = deps.createWorker ?? defaultCreateWorker;
  const animationDelayMs = deps.animationDelayMs ?? DEFAULT_ANIMATION_DELAY_MS;
  const now = deps.now ?? (() => performance.now());
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));

  let requestId = 0;
  let activeWorker: BoardWorkerLike | null = null;
  let animationTimer: ReturnType<typeof setTimeout> | null = null;
  let generating = false;
  let disposed = false;

  function clearAnimationTimer(): void {
    if (animationTimer !== null) {
      clearTimer(animationTimer);
      animationTimer = null;
    }
  }

  function terminateWorker(): void {
    if (!activeWorker) return;
    activeWorker.onmessage = null;
    activeWorker.onerror = null;
    activeWorker.terminate();
    activeWorker = null;
  }

  function cancel(): boolean {
    const wasGenerating = generating;
    requestId += 1;
    clearAnimationTimer();
    terminateWorker();
    generating = false;
    return wasGenerating;
  }

  function generate(
    params: { rows: number; cols: number; difficulty: Difficulty; seed: number },
    callbacks: BoardGenerationCallbacks,
  ): void {
    if (disposed) return;
    cancel();

    let animationStarted = false;
    const runSync = () => {
      const startedAt = now();
      const result = deps.generateSync(params);
      const elapsed = now() - startedAt;
      const animated = animationStarted || elapsed >= animationDelayMs;
      callbacks.onComplete(result, animated);
    };

    if (params.difficulty === "hard") {
      const reqId = ++requestId;
      generating = true;

      animationTimer = setTimer(() => {
        animationTimer = null;
        if (disposed || reqId !== requestId || !generating) return;
        animationStarted = true;
        callbacks.onAnimationStart();
      }, animationDelayMs);

      try {
        const worker = createWorker();
        if (worker) {
          activeWorker = worker;
          const fallbackToSync = () => {
            if (disposed || reqId !== requestId) return;
            clearAnimationTimer();
            terminateWorker();
            generating = false;
            runSync();
          };

          worker.onmessage = (event: MessageEvent<WorkerGenerateResponse>) => {
            const data = event.data;
            if (disposed || data.requestId !== requestId || activeWorker !== worker) return;
            if (data.type === "PROGRESS") {
              callbacks.onProgress(data.progress);
              return;
            }
            if (data.type === "RESULT") {
              clearAnimationTimer();
              terminateWorker();
              generating = false;
              callbacks.onComplete(data.result, animationStarted);
              return;
            }
            if (data.type === "ERROR") {
              fallbackToSync();
            }
          };

          worker.onerror = fallbackToSync;

          const payload: WorkerGenerateRequest = {
            type: "GENERATE",
            requestId: reqId,
            rows: params.rows,
            cols: params.cols,
            difficulty: params.difficulty,
            seed: params.seed,
          };
          worker.postMessage(payload);
          return;
        }
      } catch {
        // Fall through to synchronous fallback below.
      }

      clearAnimationTimer();
      terminateWorker();
      generating = false;
    }

    runSync();
  }

  return {
    isGenerating: () => generating,
    generate,
    cancel,
    dispose(): void {
      disposed = true;
      cancel();
    },
  };
}
