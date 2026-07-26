import { generateGolfCourse } from "../golf/generate";
import type {
  GolfCourse,
  GolfCourseIdentity,
  GolfGenerationFailure,
} from "../golf/types";
import type { KenKenGenerationFailure } from "../kenken/generate";
import { generateKenKen } from "../kenken/generate";
import type {
  KenKenGenerationSettings,
  KenKenPuzzle,
} from "../kenken/types";
import type { Result } from "../result";
import { createSeededRandom } from "../random";
import type {
  SymbolGridGenerationFailure,
  SymbolGridGenerationSettings,
  SymbolGridPuzzle,
} from "../symbol-grid/types";
import { generateSymbolGrid } from "../symbol-grid/generate";
import type { WorksheetCount } from "../validation";

export type GenerationWorkerRequest =
  | {
      readonly id: number;
      readonly type: "generate";
      readonly puzzleType: "symbol-grid";
      readonly settings: SymbolGridGenerationSettings;
      readonly count: WorksheetCount;
      readonly seed: number;
    }
  | {
      readonly id: number;
      readonly type: "generate";
      readonly puzzleType: "kenken";
      readonly settings: KenKenGenerationSettings;
      readonly count: WorksheetCount;
      readonly seed: number;
    }
  | {
      readonly id: number;
      readonly type: "generate";
      readonly puzzleType: "golf";
      readonly identity: GolfCourseIdentity;
    };

export type GenerationWorkerResponse =
  | {
      readonly id: number;
      readonly type: "result";
      readonly puzzleType: "symbol-grid";
      readonly result: Result<
        readonly SymbolGridPuzzle[],
        SymbolGridGenerationFailure
      >;
    }
  | {
      readonly id: number;
      readonly type: "result";
      readonly puzzleType: "kenken";
      readonly result: Result<readonly KenKenPuzzle[], KenKenGenerationFailure>;
    }
  | {
      readonly id: number;
      readonly type: "result";
      readonly puzzleType: "golf";
      readonly result: Result<readonly GolfCourse[], GolfGenerationFailure>;
    }
  | {
      readonly id: number;
      readonly type: "error";
      readonly message: string;
    };

export type GenerationWorkerRequestInput =
  | Omit<
      Extract<GenerationWorkerRequest, { puzzleType: "symbol-grid" }>,
      "id" | "type"
    >
  | Omit<
      Extract<GenerationWorkerRequest, { puzzleType: "kenken" }>,
      "id" | "type"
    >
  | Omit<
      Extract<GenerationWorkerRequest, { puzzleType: "golf" }>,
      "id" | "type"
    >;

function assertNeverRequest(request: never): never {
  throw new Error(
    `Unsupported generation Worker request: ${String(request)}.`,
  );
}

export function executeGenerationRequest(
  request: GenerationWorkerRequest,
): GenerationWorkerResponse {
  switch (request.puzzleType) {
    case "golf": {
      const result = generateGolfCourse(request.identity);

      if (!result.ok) {
        return {
          id: request.id,
          type: "result",
          puzzleType: request.puzzleType,
          result,
        };
      }

      return {
        id: request.id,
        type: "result",
        puzzleType: request.puzzleType,
        result: { ok: true, value: [result.value] },
      };
    }
    case "symbol-grid": {
      const random = createSeededRandom(request.seed);
      const puzzles: SymbolGridPuzzle[] = [];

      for (let index = 0; index < request.count; index += 1) {
        const result = generateSymbolGrid(request.settings, random);
        if (!result.ok) {
          return {
            id: request.id,
            type: "result",
            puzzleType: request.puzzleType,
            result,
          };
        }
        puzzles.push(result.value);
      }

      return {
        id: request.id,
        type: "result",
        puzzleType: request.puzzleType,
        result: { ok: true, value: puzzles },
      };
    }
    case "kenken": {
      const random = createSeededRandom(request.seed);
      const puzzles: KenKenPuzzle[] = [];

      for (let index = 0; index < request.count; index += 1) {
        const result = generateKenKen(request.settings, random);
        if (!result.ok) {
          return {
            id: request.id,
            type: "result",
            puzzleType: request.puzzleType,
            result,
          };
        }
        puzzles.push(result.value);
      }

      return {
        id: request.id,
        type: "result",
        puzzleType: request.puzzleType,
        result: { ok: true, value: puzzles },
      };
    }
    default:
      return assertNeverRequest(request);
  }
}
