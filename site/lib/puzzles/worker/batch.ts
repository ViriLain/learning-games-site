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

let sharedClient: GenerationWorkerClient | null = null;

function getSharedClient() {
  sharedClient ??= createGenerationWorkerClient();
  return sharedClient;
}

export async function generateSymbolGridBatchInWorker(
  settings: SymbolGridGenerationSettings,
  count: WorksheetCount,
): Promise<
  Result<readonly SymbolGridPuzzle[], SymbolGridGenerationFailure>
> {
  const response = await getSharedClient().generate({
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
  const response = await getSharedClient().generate({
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
