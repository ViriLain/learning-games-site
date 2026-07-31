import {
  buildGolfHolePresentation,
} from "../../presentation/golf";
import { validateGolfCourseHoles } from "../golf/course-validation";
import { sameCoordinate } from "../golf/terrain";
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

  try {
    if (response.result.ok) {
      validateGolfCoursePayload(response.result.value, identity);
    } else {
      validateGolfFailurePayload(response.result.error, identity);
    }
  } catch (cause) {
    disposeSharedGenerationClient();
    throw new Error("Generation Worker returned an invalid Golf payload.", {
      cause,
    });
  }

  return response.result;
}

function validateGolfCoursePayload(
  course: GolfCourse,
  identity: GolfCourseIdentity,
): void {
  validateGolfCourseHoles(course);
  if (
    course.generatorVersion !== identity.generatorVersion ||
    course.par !== identity.par ||
    course.holeCount !== identity.holeCount ||
    course.seed !== identity.seed ||
    course.courseCode !== identity.courseCode
  ) {
    throw new RangeError(
      "Generation Worker Golf course identity must match its request.",
    );
  }

  for (const hole of course.holes) {
    if (hole.solution.length !== hole.par) {
      throw new RangeError(
        `Generation Worker Golf hole ${hole.holeNumber} solution must contain exactly ${hole.par} strokes.`,
      );
    }
    const finalStroke = hole.solution.at(-1);
    if (
      finalStroke === undefined ||
      !finalStroke.completesHole ||
      !sameCoordinate(finalStroke.resolvedLanding, hole.hole)
    ) {
      throw new RangeError(
        `Generation Worker Golf hole ${hole.holeNumber} solution must complete the hole on its final stroke.`,
      );
    }
    buildGolfHolePresentation(hole, hole.solution);
  }
}

function validateGolfFailurePayload(
  failure: GolfGenerationFailure,
  identity: GolfCourseIdentity,
): void {
  if (failure === null || typeof failure !== "object") {
    throw new TypeError("Generation Worker Golf failure must be an object.");
  }
  if (
    failure.code !== "retry_exhausted" &&
    failure.code !== "time_budget_exhausted"
  ) {
    throw new TypeError("Generation Worker Golf failure has an invalid code.");
  }
  if (
    failure.seed !== identity.seed ||
    failure.par !== identity.par ||
    !Number.isSafeInteger(failure.holeNumber) ||
    failure.holeNumber < 1 ||
    failure.holeNumber > identity.holeCount ||
    !Number.isSafeInteger(failure.attempts) ||
    failure.attempts < 0 ||
    failure.attempts > 250 ||
    typeof failure.message !== "string" ||
    failure.message.length < 1 ||
    failure.message.length > 512
  ) {
    throw new RangeError(
      "Generation Worker Golf failure does not match its request.",
    );
  }
  if (
    failure.code === "time_budget_exhausted" &&
    (!Number.isFinite(failure.elapsedMs) || failure.elapsedMs < 0)
  ) {
    throw new RangeError(
      "Generation Worker Golf timeout must include a valid elapsed time.",
    );
  }
}
