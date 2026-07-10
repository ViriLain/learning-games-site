import type { RandomSource } from "../random";
import type { Result } from "../result";
import { assignCageOperations, partitionIntoCages } from "./cages";
import { KENKEN_PRESETS } from "./config";
import { generateLatinSquare } from "./latin-square";
import {
  KenKenSearchBudgetExhausted,
  solveKenKen,
} from "./solver";
import type {
  KenKenGenerationSettings,
  KenKenPuzzle,
} from "./types";

const DEFAULT_MAX_RETRIES = 50;
const DEFAULT_SOLVER_NODE_BUDGET = 250_000;

export interface KenKenGenerationFailure {
  readonly code: "retry_exhausted";
  readonly attempts: number;
  readonly solverBudgetExhaustions: number;
  readonly message: string;
}

export type KenKenGenerationResult = Result<
  KenKenPuzzle,
  KenKenGenerationFailure
>;

function hasSameOperations(
  left: readonly string[],
  right: readonly string[],
) {
  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    if (!(index in left) || left[index] !== right[index]) {
      return false;
    }
  }

  return true;
}

function validateSupportedSettings(settings: KenKenGenerationSettings) {
  const supported = Object.values(KENKEN_PRESETS).some(
    (preset) =>
      settings?.size === preset.size &&
      settings.maxCageSize === preset.maxCageSize &&
      Array.isArray(settings.allowedOperations) &&
      hasSameOperations(settings.allowedOperations, preset.allowedOperations),
  );

  if (!supported) {
    throw new RangeError(
      "KenKen generation settings must exactly match a supported preset.",
    );
  }
}

function validateGenerationLimits(
  maxRetries: number,
  solverNodeBudget: number,
) {
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) {
    throw new RangeError("maxRetries must be a nonnegative safe integer.");
  }
  if (!Number.isSafeInteger(solverNodeBudget) || solverNodeBudget <= 0) {
    throw new RangeError("solverNodeBudget must be a positive safe integer.");
  }
}

export function generateKenKen(
  settings: KenKenGenerationSettings,
  random: RandomSource,
  maxRetries = DEFAULT_MAX_RETRIES,
  solverNodeBudget = DEFAULT_SOLVER_NODE_BUDGET,
): KenKenGenerationResult {
  validateSupportedSettings(settings);
  validateGenerationLimits(maxRetries, solverNodeBudget);

  let solverBudgetExhaustions = 0;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const solution = generateLatinSquare(settings.size, random);
    const cageCells = partitionIntoCages(
      settings.size,
      settings.maxCageSize,
      random,
    );
    const cages = cageCells.map((cells) =>
      assignCageOperations(
        solution,
        cells,
        settings.allowedOperations,
        random,
      ),
    );
    const puzzle: KenKenPuzzle = {
      size: settings.size,
      solution,
      cages,
    };

    try {
      const solutions = solveKenKen(puzzle, 2, solverNodeBudget);
      if (solutions.length === 1) {
        return { ok: true, value: puzzle };
      }
    } catch (error) {
      if (error instanceof KenKenSearchBudgetExhausted) {
        solverBudgetExhaustions += 1;
        continue;
      }
      throw error;
    }
  }

  return {
    ok: false,
    error: {
      code: "retry_exhausted",
      attempts: maxRetries,
      solverBudgetExhaustions,
      message: `Failed to generate a unique KenKen puzzle after ${maxRetries} ${maxRetries === 1 ? "attempt" : "attempts"}.`,
    },
  };
}
