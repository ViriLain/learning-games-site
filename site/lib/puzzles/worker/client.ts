import type {
  GenerationWorkerRequestInput,
  GenerationWorkerRequest,
  GenerationWorkerResponse,
} from "./protocol";

export interface GenerationWorkerTransport {
  onerror: ((event: ErrorEvent) => void) | null;
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage(message: GenerationWorkerRequest): void;
  terminate(): void;
}

export interface GenerationWorkerClient {
  generate(
    input: GenerationWorkerRequestInput,
  ): Promise<GenerationWorkerResponse>;
  dispose(): void;
}

interface PendingRequest {
  readonly puzzleType: GenerationWorkerRequest["puzzleType"];
  readonly resolve: (response: GenerationWorkerResponse) => void;
  readonly reject: (error: Error) => void;
  readonly timeoutId: ReturnType<typeof setTimeout>;
}

const REQUEST_TIMEOUT_MS = 30_000;

function createBrowserWorker(): GenerationWorkerTransport {
  return new Worker(
    new URL("../../../workers/generation.worker.ts", import.meta.url),
    { name: "puzzle-generation", type: "module" },
  );
}

export function createGenerationWorkerClient(
  workerFactory: () => GenerationWorkerTransport = createBrowserWorker,
): GenerationWorkerClient {
  const worker = workerFactory();
  const pending = new Map<number, PendingRequest>();
  let nextId = 1;
  let closedError: Error | null = null;
  let workerTerminated = false;

  const rejectPending = (error: Error) => {
    for (const request of pending.values()) {
      clearTimeout(request.timeoutId);
      request.reject(error);
    }
    pending.clear();
  };

  const close = (error: Error) => {
    closedError ??= error;
    if (!workerTerminated) {
      worker.terminate();
      workerTerminated = true;
    }
    rejectPending(closedError);
  };

  worker.onmessage = ({ data }) => {
    if (!isGenerationWorkerResponse(data)) {
      close(new Error("Generation Worker returned invalid data."));
      return;
    }

    const request = pending.get(data.id);
    if (!request) {
      return;
    }
    pending.delete(data.id);
    clearTimeout(request.timeoutId);

    if (data.type === "result" && data.puzzleType !== request.puzzleType) {
      request.reject(
        new Error("Generation Worker returned the wrong puzzle type."),
      );
      return;
    }

    if (data.type === "error") {
      request.reject(new Error(data.message));
      return;
    }

    request.resolve(data);
  };
  worker.onerror = (event) => {
    close(new Error(event.message || "Puzzle generation Worker failed."));
  };
  worker.onmessageerror = () => {
    close(new Error("Puzzle generation Worker returned unreadable data."));
  };

  return {
    generate(input) {
      if (closedError) {
        return Promise.reject(closedError);
      }

      const id = nextId;
      nextId += 1;

      return new Promise<GenerationWorkerResponse>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          close(new Error("Puzzle generation Worker timed out."));
        }, REQUEST_TIMEOUT_MS);
        pending.set(id, {
          puzzleType: input.puzzleType,
          resolve,
          reject,
          timeoutId,
        });
        try {
          worker.postMessage({
            id,
            type: "generate",
            ...input,
          } as GenerationWorkerRequest);
        } catch (error) {
          close(
            error instanceof Error
              ? error
              : new Error("Puzzle generation Worker request failed."),
          );
        }
      });
    },

    dispose() {
      close(new Error("Puzzle generation Worker client was disposed."));
    },
  };
}

function isGenerationWorkerResponse(
  value: unknown,
): value is GenerationWorkerResponse {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const response = value as Partial<GenerationWorkerResponse>;
  if (!Number.isSafeInteger(response.id) || (response.id ?? 0) < 1) {
    return false;
  }

  if (response.type === "error") {
    return typeof response.message === "string";
  }

  if (
    response.type !== "result" ||
    (response.puzzleType !== "symbol-grid" &&
      response.puzzleType !== "kenken" &&
      response.puzzleType !== "golf")
  ) {
    return false;
  }

  const result = response.result;
  return (
    result !== null &&
    typeof result === "object" &&
    typeof result.ok === "boolean" &&
    (result.ok ? "value" in result : "error" in result)
  );
}
