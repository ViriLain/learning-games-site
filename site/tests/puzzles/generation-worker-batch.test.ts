import { describe, expect, it, vi } from "vitest";

import { KENKEN_PRESETS } from "../../lib/puzzles/kenken/config";
import { SYMBOL_GRID_PRESETS } from "../../lib/puzzles/symbol-grid/config";
import type { GenerationWorkerResponse } from "../../lib/puzzles/worker/protocol";

const clientQueue = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock("../../lib/puzzles/worker/client", () => ({
  createGenerationWorkerClient: vi.fn(() => {
    const client = clientQueue.shift();
    if (!client) {
      throw new Error("Unexpected generation Worker client creation.");
    }
    return client;
  }),
}));

import {
  generateKenKenBatchInWorker,
  generateSymbolGridBatchInWorker,
} from "../../lib/puzzles/worker/batch";
import { createGenerationWorkerClient } from "../../lib/puzzles/worker/client";

describe("shared generation Worker lifecycle", () => {
  it("replaces a fatally failed client once without letting concurrent failures close the replacement", async () => {
    const pendingRejectors: Array<(error: Error) => void> = [];
    const failedGenerate = vi.fn(
      () =>
        new Promise<GenerationWorkerResponse>((_resolve, reject) => {
          pendingRejectors.push(reject);
        }),
    );
    const recoveredGenerate = vi.fn(
      async (input: { readonly puzzleType: "symbol-grid" | "kenken" }) =>
        ({
          id: 1,
          type: "result",
          puzzleType: input.puzzleType,
          result: { ok: true, value: [] },
        }) as GenerationWorkerResponse,
    );
    const failedTerminate = vi.fn();
    const recoveredTerminate = vi.fn();
    const failedDispose = vi.fn(() => failedTerminate());
    const recoveredDispose = vi.fn(() => recoveredTerminate());

    clientQueue.push(
      { generate: failedGenerate, dispose: failedDispose },
      { generate: recoveredGenerate, dispose: recoveredDispose },
    );

    const firstFailure = generateSymbolGridBatchInWorker(
      SYMBOL_GRID_PRESETS.Easy,
      1,
    );
    const concurrentFailure = generateKenKenBatchInWorker(
      KENKEN_PRESETS.Easy,
      1,
    );
    expect(pendingRejectors).toHaveLength(2);

    pendingRejectors[0](new Error("first Worker crashed"));
    await expect(firstFailure).rejects.toThrow("first Worker crashed");

    await expect(
      generateSymbolGridBatchInWorker(SYMBOL_GRID_PRESETS.Easy, 1),
    ).resolves.toEqual({ ok: true, value: [] });

    pendingRejectors[1](new Error("same Worker crashed concurrently"));
    await expect(concurrentFailure).rejects.toThrow(
      "same Worker crashed concurrently",
    );

    await expect(
      generateKenKenBatchInWorker(KENKEN_PRESETS.Easy, 1),
    ).resolves.toEqual({ ok: true, value: [] });

    expect(createGenerationWorkerClient).toHaveBeenCalledTimes(2);
    expect(failedGenerate).toHaveBeenCalledTimes(2);
    expect(recoveredGenerate).toHaveBeenCalledTimes(2);
    expect(failedDispose).toHaveBeenCalledTimes(1);
    expect(failedTerminate).toHaveBeenCalledTimes(1);
    expect(recoveredDispose).not.toHaveBeenCalled();
    expect(recoveredTerminate).not.toHaveBeenCalled();
  });
});
