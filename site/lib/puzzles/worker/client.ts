import type {
  GenerationWorkerRequestInput,
  GenerationWorkerRequest,
  GenerationWorkerResponse,
} from "./protocol";

export interface GenerationWorkerTransport {
  onerror: ((event: ErrorEvent) => void) | null;
  onmessage: ((event: MessageEvent<GenerationWorkerResponse>) => void) | null;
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
}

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
    const request = pending.get(data.id);
    if (!request) {
      return;
    }
    pending.delete(data.id);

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
        pending.set(id, { puzzleType: input.puzzleType, resolve, reject });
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
