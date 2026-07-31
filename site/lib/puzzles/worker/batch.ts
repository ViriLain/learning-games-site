import type {
  GolfCourse,
  GolfCourseIdentity,
  GolfGenerationFailure,
} from "../golf/types";
import type { KenKenGenerationFailure } from "../kenken/generate";
import type {
  KenKenGenerationSettings,
  KenKenPuzzle,
} from "../kenken/types";
import { createProductionSeed } from "../random";
import type { Result } from "../result";
import type {
  SymbolGridGenerationFailure,
  SymbolGridGenerationSettings,
  SymbolGridPuzzle,
} from "../symbol-grid/types";
import type { WorksheetCount } from "../validation";
import {
  createGenerationWorkerClient,
  type GenerationWorkerClient,
} from "./client";
import type {
  GenerationWorkerRequestInput,
  GenerationWorkerResponse,
} from "./protocol";

let sharedClient: GenerationWorkerClient | null = null;

function getSharedClient() {
  sharedClient ??= createGenerationWorkerClient();
  return sharedClient;
}

/**
 * Drops the shared Worker so an abandoned generation cannot sit in its queue.
 * The Worker processes messages serially and cannot be interrupted mid-course,
 * so a job nobody is waiting for would otherwise delay the next request while
 * that request's timeout is already counting down. No-op when nothing is
 * running; the next request lazily creates a fresh Worker.
 */
export function disposeSharedGenerationClient(): void {
  if (sharedClient === null) {
    return;
  }

  const client = sharedClient;
  sharedClient = null;
  client.dispose();
}

async function generateWithSharedClient(
  input: GenerationWorkerRequestInput,
): Promise<GenerationWorkerResponse> {
  const client = getSharedClient();

  try {
    return await client.generate(input);
  } catch (error) {
    if (sharedClient === client) {
      sharedClient = null;
      client.dispose();
    }
    throw error;
  }
}

export async function generateSymbolGridBatchInWorker(
  settings: SymbolGridGenerationSettings,
  count: WorksheetCount,
): Promise<
  Result<readonly SymbolGridPuzzle[], SymbolGridGenerationFailure>
> {
  const response = await generateWithSharedClient({
    puzzleType: "symbol-grid",
    settings,
    count,
    seed: createProductionSeed(),
  });

  if (response.type !== "result" || response.puzzleType !== "symbol-grid") {
    throw new Error(
      "Generation Worker returned an invalid Symbol Grid response.",
    );
  }

  return response.result;
}

export async function generateKenKenBatchInWorker(
  settings: KenKenGenerationSettings,
  count: WorksheetCount,
): Promise<Result<readonly KenKenPuzzle[], KenKenGenerationFailure>> {
  const response = await generateWithSharedClient({
    puzzleType: "kenken",
    settings,
    count,
    seed: createProductionSeed(),
  });

  if (response.type !== "result" || response.puzzleType !== "kenken") {
    throw new Error("Generation Worker returned an invalid KenKen response.");
  }

  return response.result;
}

export async function generateGolfCourseInWorker(
  identity: GolfCourseIdentity,
): Promise<Result<GolfCourse, GolfGenerationFailure>> {
  const response = await generateWithSharedClient({
    puzzleType: "golf",
    identity,
  });

  if (response.type !== "result" || response.puzzleType !== "golf") {
    throw new Error("Generation Worker returned an invalid Golf response.");
  }

  return response.result;
}
