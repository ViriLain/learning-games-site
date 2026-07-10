/// <reference lib="webworker" />

import {
  executeGenerationRequest,
  type GenerationWorkerRequest,
  type GenerationWorkerResponse,
} from "../lib/puzzles/worker/protocol";

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = ({ data }: MessageEvent<GenerationWorkerRequest>) => {
  try {
    workerScope.postMessage(executeGenerationRequest(data));
  } catch (error) {
    const response = {
      id: data.id,
      type: "error",
      message:
        error instanceof Error
          ? error.message
          : "Puzzle generation Worker failed unexpectedly.",
    } as const satisfies GenerationWorkerResponse;
    workerScope.postMessage(response);
  }
};

export {};
