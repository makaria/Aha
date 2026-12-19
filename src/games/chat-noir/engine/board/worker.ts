import { computeMinVertexCut } from "../cat/mincut";
import type { Difficulty } from "../cat/strategies";
import { fromIndex } from "../hex";
import { type GeneratedBoardResult, type GenerationProgress, generateVerifiedBoard } from "./index";

export interface WorkerGenerateRequest {
  readonly type: "GENERATE";
  readonly requestId: number;
  readonly rows: number;
  readonly cols: number;
  readonly difficulty: Difficulty;
  readonly seed: number;
}

export type WorkerGenerateResponse =
  | {
      readonly type: "PROGRESS";
      readonly requestId: number;
      readonly progress: GenerationProgress;
    }
  | {
      readonly type: "RESULT";
      readonly requestId: number;
      readonly result: GeneratedBoardResult;
    }
  | {
      readonly type: "ERROR";
      readonly requestId: number;
      readonly message: string;
    };

let latestRequestId = 0;

self.onmessage = (event: MessageEvent<WorkerGenerateRequest>) => {
  const msg = event.data;
  if (msg.type !== "GENERATE") return;

  latestRequestId = msg.requestId;

  try {
    const result = generateVerifiedBoard({
      rows: msg.rows,
      cols: msg.cols,
      difficulty: msg.difficulty,
      seed: msg.seed,
      getMinCutCells: (catIdx, blocked) =>
        computeMinVertexCut(fromIndex(catIdx, msg.cols), msg.rows, msg.cols, blocked).cutCells,
      onProgress: (progress) => {
        const payload: WorkerGenerateResponse = {
          type: "PROGRESS",
          requestId: msg.requestId,
          progress,
        };
        self.postMessage(payload);
      },
      shouldAbort: () => latestRequestId !== msg.requestId,
    });

    const payload: WorkerGenerateResponse = {
      type: "RESULT",
      requestId: msg.requestId,
      result,
    };
    self.postMessage(payload, { transfer: [result.blocked.buffer] });
  } catch (err) {
    if (err instanceof Error && err.message === "BOARD_GENERATION_ABORTED") {
      return;
    }
    const payload: WorkerGenerateResponse = {
      type: "ERROR",
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(payload);
  }
};
