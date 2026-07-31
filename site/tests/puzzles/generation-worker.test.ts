import { afterEach, describe, expect, it, vi } from "vitest";

import { KENKEN_PRESETS } from "../../lib/puzzles/kenken/config";
import { SYMBOL_GRID_PRESETS } from "../../lib/puzzles/symbol-grid/config";
import {
  createGenerationWorkerClient,
  type GenerationWorkerTransport,
} from "../../lib/puzzles/worker/client";
import {
  executeGenerationRequest,
  type GenerationWorkerRequest,
} from "../../lib/puzzles/worker/protocol";

function workerError(message: string): ErrorEvent {
  return { message } as ErrorEvent;
}

class LoopbackWorker implements GenerationWorkerTransport {
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly posted: GenerationWorkerRequest[] = [];
  readonly terminate = vi.fn();

  postMessage(message: GenerationWorkerRequest) {
    this.posted.push(message);
    queueMicrotask(() => {
      this.onmessage?.(
        new MessageEvent("message", {
          data: executeGenerationRequest(message),
        }),
      );
    });
  }
}

class ManualWorker implements GenerationWorkerTransport {
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly posted: GenerationWorkerRequest[] = [];
  readonly terminate = vi.fn();

  postMessage(message: GenerationWorkerRequest) {
    this.posted.push(message);
  }
}

const EASY_SYMBOL_GRID_REQUEST = {
  puzzleType: "symbol-grid" as const,
  settings: SYMBOL_GRID_PRESETS.Easy,
  count: 1 as const,
  seed: 12,
};

const GOLF_IDENTITY = {
  generatorVersion: 1,
  par: 3,
  holeCount: 1,
  seed: "worker-test",
  courseCode: "g1-p3-h1:worker-test",
} as const;

const CURRENT_GOLF_IDENTITY = {
  generatorVersion: 2,
  par: 3,
  holeCount: 1,
  seed: "topology-browser-qa",
  courseCode: "g2-p3-h1:topology-browser-qa",
} as const;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("puzzle generation Worker boundary", () => {
  it("generates a deterministic Symbol Grid batch from one seeded request", () => {
    const request = {
      id: 7,
      type: "generate" as const,
      puzzleType: "symbol-grid" as const,
      settings: SYMBOL_GRID_PRESETS.Expert,
      count: 4 as const,
      seed: 92_001,
    };

    const first = executeGenerationRequest(request);
    const second = executeGenerationRequest(request);

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      id: 7,
      type: "result",
      puzzleType: "symbol-grid",
      result: { ok: true },
    });
    if (first.type === "result" && first.result.ok) {
      expect(first.result.value).toHaveLength(4);
    }
  });

  it("generates KenKen in the same typed protocol", () => {
    const response = executeGenerationRequest({
      id: 8,
      type: "generate",
      puzzleType: "kenken",
      settings: KENKEN_PRESETS.Easy,
      count: 1,
      seed: 42,
    });

    expect(response).toMatchObject({
      id: 8,
      type: "result",
      puzzleType: "kenken",
      result: { ok: true },
    });
  });

  it.each([
    ["g1 compatibility", GOLF_IDENTITY],
    ["current g2", CURRENT_GOLF_IDENTITY],
  ] as const)("generates a deterministic %s Golf course from its identity", (_label, identity) => {
    const request = {
      id: 9,
      type: "generate" as const,
      puzzleType: "golf" as const,
      identity,
    };

    const first = executeGenerationRequest(request);
    const second = executeGenerationRequest(request);

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      id: 9,
      type: "result",
      puzzleType: "golf",
      result: { ok: true },
    });
    if (
      first.type === "result" &&
      first.puzzleType === "golf" &&
      first.result.ok
    ) {
      expect(first.result.value).toMatchObject(identity);
      expect(first.result.value.holes).toHaveLength(identity.holeCount);
      expect(
        first.result.value.holes.every(
          (hole) => hole.par === identity.par,
        ),
      ).toBe(true);
      if (identity.generatorVersion === 2) {
        expect(
          first.result.value.holes.every(
            (hole) =>
              hole.slopes === undefined &&
              hole.slopeRegions !== undefined &&
              hole.slopeRegions.length >= 2,
          ),
        ).toBe(true);
        expect(
          first.result.value.holes.every((hole) =>
            hole.solution.some(
              (stroke) => (stroke.slopeRolls?.length ?? 0) > 0,
            ),
          ),
        ).toBe(true);
      }
    }
  });

  it("executes the real Worker entry module for a current g2 request", async () => {
    vi.resetModules();
    const postMessage = vi.fn();
    const workerScope = {
      onmessage: null as
        | ((event: MessageEvent<GenerationWorkerRequest>) => void)
        | null,
      postMessage,
    };
    vi.stubGlobal("self", workerScope);
    await import("../../workers/generation.worker");

    const request = {
      id: 10,
      type: "generate" as const,
      puzzleType: "golf" as const,
      identity: CURRENT_GOLF_IDENTITY,
    };
    workerScope.onmessage?.(
      new MessageEvent("message", {
        data: request,
      }),
    );

    expect(postMessage).toHaveBeenCalledTimes(1);
    const [response] = postMessage.mock.calls[0] as [unknown];
    expect(response).toMatchObject({
      id: 10,
      type: "result",
      puzzleType: "golf",
      result: {
        ok: true,
        value: {
          generatorVersion: 2,
          courseCode: CURRENT_GOLF_IDENTITY.courseCode,
        },
      },
    });
  });

  it("reuses one Worker and correlates sequential batch responses", async () => {
    const worker = new LoopbackWorker();
    const workerFactory = vi.fn(() => worker);
    const client = createGenerationWorkerClient(workerFactory);

    const symbolGrid = await client.generate(EASY_SYMBOL_GRID_REQUEST);
    const kenKen = await client.generate({
      puzzleType: "kenken",
      settings: KENKEN_PRESETS.Easy,
      count: 1,
      seed: 13,
    });
    const golf = await client.generate({
      puzzleType: "golf",
      identity: CURRENT_GOLF_IDENTITY,
    });

    expect(workerFactory).toHaveBeenCalledTimes(1);
    expect(worker.posted.map(({ id, puzzleType }) => ({ id, puzzleType }))).toEqual(
      [
        { id: 1, puzzleType: "symbol-grid" },
        { id: 2, puzzleType: "kenken" },
        { id: 3, puzzleType: "golf" },
      ],
    );
    expect(symbolGrid.type).toBe("result");
    expect(kenKen.type).toBe("result");
    expect(golf.type).toBe("result");
    if (
      symbolGrid.type === "result" &&
      kenKen.type === "result" &&
      golf.type === "result"
    ) {
      expect(symbolGrid.result.ok).toBe(true);
      expect(kenKen.result.ok).toBe(true);
      expect(golf.result.ok).toBe(true);
    }

    client.dispose();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("rejects a correlated response with the wrong puzzle type", async () => {
    const worker = new ManualWorker();
    const client = createGenerationWorkerClient(() => worker);
    const pending = client.generate({
      puzzleType: "golf",
      identity: GOLF_IDENTITY,
    });

    worker.onmessage?.(
      new MessageEvent("message", {
        data: {
          id: 1,
          type: "result",
          puzzleType: "kenken",
          result: { ok: true, value: [] },
        },
      }),
    );

    await expect(pending).rejects.toThrow(
      "Generation Worker returned the wrong puzzle type.",
    );
    client.dispose();
  });

  it.each([null, "not a response", { id: 1, type: "result" }])(
    "closes immediately when the Worker returns malformed data %#",
    async (data) => {
      const worker = new ManualWorker();
      const client = createGenerationWorkerClient(() => worker);
      const pending = client.generate(EASY_SYMBOL_GRID_REQUEST);

      worker.onmessage?.(new MessageEvent("message", { data }));

      await expect(pending).rejects.toThrow(
        "Generation Worker returned invalid data.",
      );
      expect(worker.terminate).toHaveBeenCalledTimes(1);
      await expect(client.generate(EASY_SYMBOL_GRID_REQUEST)).rejects.toThrow(
        "Generation Worker returned invalid data.",
      );
    },
  );

  it("rejects pending and future work after a fatal Worker error", async () => {
    const worker = new ManualWorker();
    const client = createGenerationWorkerClient(() => worker);
    const pending = client.generate(EASY_SYMBOL_GRID_REQUEST);

    worker.onerror?.(workerError("generation worker crashed"));

    await expect(pending).rejects.toThrow("generation worker crashed");

    const afterFailure = client.generate(EASY_SYMBOL_GRID_REQUEST);
    expect(worker.posted).toHaveLength(1);
    client.dispose();
    await expect(afterFailure).rejects.toThrow("generation worker crashed");
  });

  it("closes cleanly when posting a request throws synchronously", async () => {
    const worker = new ManualWorker();
    vi.spyOn(worker, "postMessage").mockImplementation(() => {
      throw new Error("request could not be cloned");
    });
    const client = createGenerationWorkerClient(() => worker);

    await expect(client.generate(EASY_SYMBOL_GRID_REQUEST)).rejects.toThrow(
      "request could not be cloned",
    );
    await expect(client.generate(EASY_SYMBOL_GRID_REQUEST)).rejects.toThrow(
      "request could not be cloned",
    );

    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("clears a request timeout when the Worker replies", async () => {
    vi.useFakeTimers();
    const worker = new ManualWorker();
    const client = createGenerationWorkerClient(() => worker);
    const pending = client.generate(EASY_SYMBOL_GRID_REQUEST);

    expect(vi.getTimerCount()).toBe(1);
    worker.onmessage?.(
      new MessageEvent("message", {
        data: executeGenerationRequest(worker.posted[0]!),
      }),
    );

    await expect(pending).resolves.toMatchObject({
      id: 1,
      type: "result",
      puzzleType: "symbol-grid",
    });
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(worker.terminate).not.toHaveBeenCalled();
    client.dispose();
  });

  it("times out a live Worker that never replies and rejects all pending work", async () => {
    vi.useFakeTimers();
    const worker = new ManualWorker();
    const client = createGenerationWorkerClient(() => worker);
    const symbolGrid = client.generate(EASY_SYMBOL_GRID_REQUEST);
    const golf = client.generate({
      puzzleType: "golf",
      identity: GOLF_IDENTITY,
    });
    const resultsPromise = Promise.allSettled([symbolGrid, golf]);

    expect(vi.getTimerCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(30_000);

    const results = await resultsPromise;
    for (const result of results) {
      expect(result.status).toBe("rejected");
      if (result.status === "rejected") {
        expect(result.reason).toBeInstanceOf(Error);
        expect((result.reason as Error).message).toBe(
          "Puzzle generation Worker timed out.",
        );
      }
    }
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.posted).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);

    await expect(client.generate(EASY_SYMBOL_GRID_REQUEST)).rejects.toThrow(
      "Puzzle generation Worker timed out.",
    );
    expect(worker.posted).toHaveLength(2);
  });
});
