import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateGolfCourse } from "../../lib/puzzles/golf/generate";
import { KENKEN_PRESETS } from "../../lib/puzzles/kenken/config";
import { SYMBOL_GRID_PRESETS } from "../../lib/puzzles/symbol-grid/config";
import type { GenerationWorkerClient } from "../../lib/puzzles/worker/client";
import type {
  GenerationWorkerRequestInput,
  GenerationWorkerResponse,
} from "../../lib/puzzles/worker/protocol";

const GOLF_IDENTITY = {
  generatorVersion: 1,
  par: 3,
  holeCount: 1,
  seed: "worker-test",
  courseCode: "g1-p3-h1:worker-test",
} as const;

const golfGeneration = generateGolfCourse(GOLF_IDENTITY);
if (!golfGeneration.ok) {
  throw new Error("Golf Worker test identity must generate successfully.");
}
const GOLF_COURSE = golfGeneration.value;

const workerMocks = vi.hoisted(() => {
  const clientQueue: GenerationWorkerClient[] = [];
  return {
    clientQueue,
    createGenerationWorkerClient: vi.fn(() => {
      const client = clientQueue.shift();
      if (!client) {
        throw new Error("Unexpected generation Worker client creation.");
      }
      return client;
    }),
    createProductionSeed: vi.fn(() => 123),
  };
});

vi.mock("../../lib/puzzles/worker/client", () => ({
  createGenerationWorkerClient: workerMocks.createGenerationWorkerClient,
}));

vi.mock("../../lib/puzzles/random", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../lib/puzzles/random")>();
  return {
    ...actual,
    createProductionSeed: workerMocks.createProductionSeed,
  };
});

async function loadBatchModule() {
  return import("../../lib/puzzles/worker/batch");
}

beforeEach(() => {
  vi.resetModules();
  workerMocks.clientQueue.length = 0;
  workerMocks.createGenerationWorkerClient.mockClear();
  workerMocks.createProductionSeed.mockClear();
});

afterEach(() => {
  workerMocks.clientQueue.length = 0;
  vi.restoreAllMocks();
});

describe("shared generation Worker lifecycle", () => {
  it("forwards a Golf identity without generating another seed", async () => {
    const response = {
      id: 1,
      type: "result",
      puzzleType: "golf",
      result: { ok: true, value: [GOLF_COURSE] },
    } satisfies GenerationWorkerResponse;
    const generate = vi.fn(async () => response);
    workerMocks.clientQueue.push({ generate, dispose: vi.fn() });
    const { generateGolfCourseInWorker } = await loadBatchModule();

    const result = await generateGolfCourseInWorker(GOLF_IDENTITY);

    expect(generate).toHaveBeenCalledExactlyOnceWith({
      puzzleType: "golf",
      identity: GOLF_IDENTITY,
    });
    expect(workerMocks.createProductionSeed).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, value: [GOLF_COURSE] });
    if (result.ok) {
      expect(result.value).toHaveLength(1);
    }
  });

  it.each([
    [
      "wrong puzzle result",
      {
        id: 1,
        type: "result",
        puzzleType: "kenken",
        result: { ok: true, value: [] },
      },
    ],
    [
      "non-result response",
      {
        id: 1,
        type: "error",
        message: "worker failed",
      },
    ],
  ] satisfies ReadonlyArray<
    readonly [string, GenerationWorkerResponse]
  >)("rejects a %s", async (_case, response) => {
    workerMocks.clientQueue.push({
      generate: vi.fn(async () => response),
      dispose: vi.fn(),
    });
    const { generateGolfCourseInWorker } = await loadBatchModule();

    await expect(generateGolfCourseInWorker(GOLF_IDENTITY)).rejects.toEqual(
      new Error("Generation Worker returned an invalid Golf response."),
    );
  });

  it("replaces a fatally failed client once without letting concurrent failures close the replacement", async () => {
    const pendingRejectors: Array<(error: Error) => void> = [];
    const failedGenerate = vi.fn(
      () =>
        new Promise<GenerationWorkerResponse>((_resolve, reject) => {
          pendingRejectors.push(reject);
        }),
    );
    const recoveredGenerate = vi.fn(
      async (
        input: GenerationWorkerRequestInput,
      ): Promise<GenerationWorkerResponse> => {
        switch (input.puzzleType) {
          case "symbol-grid":
            return {
              id: 1,
              type: "result",
              puzzleType: "symbol-grid",
              result: { ok: true, value: [] },
            } satisfies GenerationWorkerResponse;
          case "kenken":
            return {
              id: 1,
              type: "result",
              puzzleType: "kenken",
              result: { ok: true, value: [] },
            } satisfies GenerationWorkerResponse;
          case "golf":
            return {
              id: 1,
              type: "result",
              puzzleType: "golf",
              result: { ok: true, value: [GOLF_COURSE] },
            } satisfies GenerationWorkerResponse;
          default: {
            const unsupportedInput: never = input;
            throw new Error(
              `Unsupported Worker test input: ${String(unsupportedInput)}.`,
            );
          }
        }
      },
    );
    const failedTerminate = vi.fn();
    const recoveredTerminate = vi.fn();
    const failedDispose = vi.fn(() => failedTerminate());
    const recoveredDispose = vi.fn(() => recoveredTerminate());

    workerMocks.clientQueue.push(
      { generate: failedGenerate, dispose: failedDispose },
      { generate: recoveredGenerate, dispose: recoveredDispose },
    );
    const {
      generateGolfCourseInWorker,
      generateKenKenBatchInWorker,
      generateSymbolGridBatchInWorker,
    } = await loadBatchModule();

    const firstFailure = generateSymbolGridBatchInWorker(
      SYMBOL_GRID_PRESETS.Easy,
      1,
    );
    const concurrentFailure = generateKenKenBatchInWorker(
      KENKEN_PRESETS.Easy,
      1,
    );
    const concurrentGolfFailure =
      generateGolfCourseInWorker(GOLF_IDENTITY);
    expect(pendingRejectors).toHaveLength(3);

    const firstRejection = expect(firstFailure).rejects.toThrow(
      "first Worker crashed",
    );
    pendingRejectors[0](new Error("first Worker crashed"));
    await firstRejection;

    await expect(
      generateSymbolGridBatchInWorker(SYMBOL_GRID_PRESETS.Easy, 1),
    ).resolves.toEqual({ ok: true, value: [] });

    const concurrentRejection = expect(concurrentFailure).rejects.toThrow(
      "same Worker crashed concurrently",
    );
    pendingRejectors[1](new Error("same Worker crashed concurrently"));
    await concurrentRejection;

    const concurrentGolfRejection = expect(
      concurrentGolfFailure,
    ).rejects.toThrow("same Worker Golf request crashed concurrently");
    pendingRejectors[2](
      new Error("same Worker Golf request crashed concurrently"),
    );
    await concurrentGolfRejection;

    await expect(
      generateGolfCourseInWorker(GOLF_IDENTITY),
    ).resolves.toEqual({ ok: true, value: [GOLF_COURSE] });

    expect(
      workerMocks.createGenerationWorkerClient,
    ).toHaveBeenCalledTimes(2);
    expect(failedGenerate).toHaveBeenCalledTimes(3);
    expect(recoveredGenerate).toHaveBeenCalledTimes(2);
    expect(failedDispose).toHaveBeenCalledTimes(1);
    expect(failedTerminate).toHaveBeenCalledTimes(1);
    expect(recoveredDispose).not.toHaveBeenCalled();
    expect(recoveredTerminate).not.toHaveBeenCalled();
  });
});
