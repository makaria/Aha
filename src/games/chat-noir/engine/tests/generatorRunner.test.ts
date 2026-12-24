import { describe, expect, it, vi } from "vite-plus/test";
import { createBoardGenerationRunner, type BoardWorkerLike } from "../board/generatorRunner";
import type { WorkerGenerateRequest } from "../board/worker";

function createFakeWorkerHarness() {
  const workers: Array<BoardWorkerLike & { posted: WorkerGenerateRequest[]; terminated: boolean }> =
    [];
  const createWorker = () => {
    const w: BoardWorkerLike & { posted: WorkerGenerateRequest[]; terminated: boolean } = {
      onmessage: null,
      onerror: null,
      posted: [],
      terminated: false,
      postMessage(msg) {
        w.posted.push(msg);
      },
      terminate() {
        w.terminated = true;
      },
    };
    workers.push(w);
    return w;
  };
  return { workers, createWorker };
}

describe("createBoardGenerationRunner", () => {
  it("completes from worker result and ignores stale responses after cancel()", () => {
    const { workers, createWorker } = createFakeWorkerHarness();
    const generateSync = vi.fn(() => ({
      rows: 11,
      cols: 11,
      difficulty: "hard" as const,
      seed: 1,
      blocked: new Uint8Array(121),
    }));
    const runner = createBoardGenerationRunner({
      createWorker,
      generateSync,
      animationDelayMs: 50,
    });

    const onComplete = vi.fn();
    const onAnimationStart = vi.fn();
    const onProgress = vi.fn();

    runner.generate(
      { rows: 11, cols: 11, difficulty: "hard", seed: 10 },
      { onAnimationStart, onProgress, onComplete },
    );
    expect(runner.isGenerating()).toBe(true);
    expect(workers).toHaveLength(1);
    const reqId1 = workers[0].posted[0].requestId;

    // Cancel (e.g. external navigation): terminates worker and ignores late messages.
    expect(runner.cancel()).toBe(true);
    expect(runner.isGenerating()).toBe(false);
    expect(workers[0].terminated).toBe(true);
    workers[0].onmessage?.({
      data: {
        type: "RESULT",
        requestId: reqId1,
        result: {
          rows: 11,
          cols: 11,
          difficulty: "hard",
          seed: 10,
          blocked: new Uint8Array(121),
        },
      },
    } as MessageEvent);
    expect(onComplete).not.toHaveBeenCalled();

    // New generation completes via worker.
    runner.generate(
      { rows: 11, cols: 11, difficulty: "hard", seed: 20 },
      { onAnimationStart, onProgress, onComplete },
    );
    const reqId2 = workers[1].posted[0].requestId;
    workers[1].onmessage?.({
      data: {
        type: "RESULT",
        requestId: reqId2,
        result: {
          rows: 11,
          cols: 11,
          difficulty: "hard",
          seed: 20,
          blocked: new Uint8Array(121),
        },
      },
    } as MessageEvent);
    expect(runner.isGenerating()).toBe(false);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].seed).toBe(20);
    expect(generateSync).not.toHaveBeenCalled();
  });

  it("falls back to generateSync on worker error or when Worker is unavailable", () => {
    const { workers, createWorker } = createFakeWorkerHarness();
    const generateSync = vi.fn(({ seed }: { seed: number }) => ({
      rows: 11,
      cols: 11,
      difficulty: "hard" as const,
      seed,
      blocked: new Uint8Array(121),
    }));
    const runner = createBoardGenerationRunner({
      createWorker,
      generateSync,
      animationDelayMs: 50,
    });
    const onComplete = vi.fn();

    runner.generate(
      { rows: 11, cols: 11, difficulty: "hard", seed: 42 },
      { onAnimationStart: vi.fn(), onProgress: vi.fn(), onComplete },
    );
    workers[0].onerror?.({} as ErrorEvent);
    expect(generateSync).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(runner.isGenerating()).toBe(false);

    const noWorkerRunner = createBoardGenerationRunner({
      createWorker: () => null,
      generateSync,
    });
    noWorkerRunner.generate(
      { rows: 11, cols: 11, difficulty: "hard", seed: 99 },
      { onAnimationStart: vi.fn(), onProgress: vi.fn(), onComplete },
    );
    expect(generateSync).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });
});
