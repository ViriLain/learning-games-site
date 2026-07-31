import { describe, expect, it } from "vitest";

import {
  KenKenSearchBudgetExhausted,
  solveKenKen,
} from "../../lib/puzzles/kenken/solver";
import {
  assignCageOperations,
  partitionIntoCages,
} from "../../lib/puzzles/kenken/cages";
import {
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import { generateLatinSquare } from "../../lib/puzzles/kenken/latin-square";
import type {
  KenKenArithmeticOperation,
  KenKenCage,
  KenKenPuzzle,
} from "../../lib/puzzles/kenken/types";
import { createSeededRandom } from "../../lib/puzzles/random";
import parityFixtures from "../fixtures/parity.json";

function canonicalSolutionSet(
  solutions: readonly (readonly (readonly number[])[])[],
) {
  return solutions.map((solution) => JSON.stringify(solution)).sort();
}

function puzzleWithTopRowOperation(
  operation: KenKenArithmeticOperation,
  target: number,
): KenKenPuzzle {
  return {
    size: 2,
    solution: [
      [2, 1],
      [1, 2],
    ],
    cages: [
      {
        cells: [
          [0, 0],
          [0, 1],
        ],
        target,
        operation,
      },
      { cells: [[1, 0]], target: 2, operation: "" },
      { cells: [[1, 1]], target: 1, operation: "" },
    ],
  };
}

function completeSingleCellPuzzle(): KenKenPuzzle {
  return {
    size: 2,
    solution: [
      [1, 2],
      [2, 1],
    ],
    cages: [
      { cells: [[0, 0]], target: 1, operation: "" },
      { cells: [[0, 1]], target: 2, operation: "" },
      { cells: [[1, 0]], target: 2, operation: "" },
      { cells: [[1, 1]], target: 1, operation: "" },
    ],
  };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }
  return value;
}

describe("solveKenKen", () => {
  it("matches all shared unique, ambiguous, and mixed-operation fixtures", () => {
    for (const fixture of parityFixtures.kenKen.solverCases) {
      const solutions = solveKenKen(
        fixture.puzzle as unknown as KenKenPuzzle,
        fixture.maxSolutions,
      );

      expect(solutions, fixture.id).toHaveLength(fixture.expectedSolutionCount);
      expect(canonicalSolutionSet(solutions), fixture.id).toEqual(
        canonicalSolutionSet(fixture.expectedSolutionSet),
      );
    }
  });

  it.each([
    ["+", 3],
    ["-", 1],
    ["×", 2],
    ["÷", 2],
  ] as const)("solves a direct %s cage", (operation, target) => {
    expect(solveKenKen(puzzleWithTopRowOperation(operation, target), 2)).toEqual([
      [
        [1, 2],
        [2, 1],
      ],
    ]);
  });

  it("solves single-cell cages", () => {
    expect(solveKenKen(completeSingleCellPuzzle(), 2)).toEqual([
      [
        [1, 2],
        [2, 1],
      ],
    ]);
  });

  it("stops when maxSolutions is reached", () => {
    const ambiguous = parityFixtures.kenKen.solverCases.find(
      ({ id }) => id === "ambiguous",
    )!;

    expect(
      solveKenKen(ambiguous.puzzle as unknown as KenKenPuzzle, 1),
    ).toHaveLength(1);
  });

  it("returns immediately when maxSolutions is zero", () => {
    expect(solveKenKen(completeSingleCellPuzzle(), 0)).toEqual([]);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "rejects invalid maxSolutions %s",
    (maxSolutions) => {
      expect(() => solveKenKen(completeSingleCellPuzzle(), maxSolutions)).toThrow(
        RangeError,
      );
    },
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "rejects invalid maxNodes %s",
    (maxNodes) => {
      expect(() =>
        solveKenKen(completeSingleCellPuzzle(), 2, maxNodes),
      ).toThrow(RangeError);
    },
  );

  it("throws a typed error before exceeding a deterministic search budget", () => {
    const cells = Array.from({ length: 36 }, (_, index) =>
      [Math.floor(index / 6), index % 6] as const,
    );
    const puzzle: KenKenPuzzle = {
      size: 6,
      solution: [],
      cages: [{ cells, target: 125, operation: "+" }],
    };

    let thrown: unknown;
    try {
      solveKenKen(puzzle, 2, 100);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(KenKenSearchBudgetExhausted);
    expect(thrown).toMatchObject({ maxNodes: 100, visitedNodes: 100 });
  });

  it("composes Latin squares, cages, operations, and solving across presets", () => {
    for (const [index, presetName] of KENKEN_PRESET_NAMES.entries()) {
      const preset = KENKEN_PRESETS[presetName];
      const solution = generateLatinSquare(
        preset.size,
        createSeededRandom(100 + index),
      );
      const cageCells = partitionIntoCages(
        preset.size,
        preset.maxCageSize,
        createSeededRandom(200 + index),
      );
      const cages = cageCells.map((cells, cageIndex) =>
        assignCageOperations(
          solution,
          cells,
          preset.allowedOperations,
          createSeededRandom(300 + index * 20 + cageIndex),
        ),
      );

      const solutions = solveKenKen({ size: preset.size, solution, cages }, 2);
      expect(solutions.length, presetName).toBeGreaterThan(0);
      expect(solutions.length, presetName).toBeLessThanOrEqual(2);
    }
  });

  it("keeps deterministic Expert-like candidates under the default budget", () => {
    const preset = KENKEN_PRESETS.Expert;

    for (const seed of [7, 19, 43]) {
      const solution = generateLatinSquare(
        preset.size,
        createSeededRandom(seed),
      );
      const cageCells = partitionIntoCages(
        preset.size,
        preset.maxCageSize,
        createSeededRandom(seed + 1_000),
      );
      const cages = cageCells.map((cells, cageIndex) =>
        assignCageOperations(
          solution,
          cells,
          preset.allowedOperations,
          createSeededRandom(seed + 2_000 + cageIndex),
        ),
      );

      const solutions = solveKenKen({ size: preset.size, solution, cages }, 2);
      expect(solutions.length, `Expert seed ${seed}`).toBeGreaterThan(0);
      expect(solutions.length, `Expert seed ${seed}`).toBeLessThanOrEqual(2);
    }
  });

  it("solves the safe size-9 fallback cage target", () => {
    const solution = generateLatinSquare(9, createSeededRandom(91));
    const cells = Array.from({ length: 81 }, (_, index) =>
      [Math.floor(index / 9), index % 9] as const,
    );
    const cage = assignCageOperations(
      solution,
      cells,
      ["×", "+"],
      {
        next: () => 0,
        int: (minimum) => minimum,
        shuffle: <T>(values: readonly T[]) => [...values],
      },
    );

    expect(cage).toMatchObject({ target: 405, operation: "+" });
    expect(solveKenKen({ size: 9, solution, cages: [cage] }, 1)).toHaveLength(1);
  });

  it("does not use solution metadata as clues", () => {
    const puzzle = {
      ...completeSingleCellPuzzle(),
      solution: [
        [2, 1],
        [1, 2],
      ],
    };

    expect(solveKenKen(puzzle, 2)).toEqual([
      [
        [1, 2],
        [2, 1],
      ],
    ]);
  });

  it("does not mutate the puzzle and returns independent solution copies", () => {
    const ambiguous = parityFixtures.kenKen.solverCases.find(
      ({ id }) => id === "ambiguous",
    )!;
    const puzzle = deepFreeze(
      structuredClone(ambiguous.puzzle),
    ) as unknown as KenKenPuzzle;
    const snapshot = JSON.stringify(puzzle);
    const solutions = solveKenKen(puzzle, 2);

    expect(JSON.stringify(puzzle)).toBe(snapshot);
    expect(solutions).toHaveLength(2);
    solutions[0][0][0] = 99;
    expect(solutions[1][0][0]).not.toBe(99);
  });

  it("rejects cages with no cells", () => {
    const puzzle = completeSingleCellPuzzle();
    expect(() =>
      solveKenKen(
        { ...puzzle, cages: [{ cells: [], target: 1, operation: "" }] },
        2,
      ),
    ).toThrow(RangeError);
  });

  it("rejects out-of-bounds cage cells", () => {
    const cages = [...completeSingleCellPuzzle().cages];
    cages[0] = { cells: [[2, 0]], target: 1, operation: "" };
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      RangeError,
    );
  });

  it("rejects overlapping cage cells", () => {
    const cages = [...completeSingleCellPuzzle().cages];
    cages[1] = { cells: [[0, 0]], target: 2, operation: "" };
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      RangeError,
    );
  });

  it("rejects cage partitions with missing cells", () => {
    const cages = completeSingleCellPuzzle().cages.slice(0, -1);
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      RangeError,
    );
  });

  it("rejects disconnected cages", () => {
    const cages: KenKenCage[] = [
      {
        cells: [
          [0, 0],
          [1, 1],
        ],
        target: 2,
        operation: "×",
      },
      { cells: [[0, 1]], target: 2, operation: "" },
      { cells: [[1, 0]], target: 2, operation: "" },
    ];
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      RangeError,
    );
  });

  it("rejects invalid operation types", () => {
    const cages = [...completeSingleCellPuzzle().cages];
    cages[0] = {
      ...cages[0],
      operation: "?",
    } as unknown as KenKenCage;
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      TypeError,
    );
  });

  it("rejects invalid operation arity", () => {
    const cages = [...completeSingleCellPuzzle().cages];
    cages[0] = { ...cages[0], operation: "-" };
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      RangeError,
    );
  });

  it("rejects invalid targets", () => {
    const puzzle = puzzleWithTopRowOperation("+", 0);
    expect(() => solveKenKen(puzzle, 2)).toThrow(RangeError);

    const cages = [...completeSingleCellPuzzle().cages];
    cages[0] = {
      ...cages[0],
      target: "1",
    } as unknown as KenKenCage;
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      TypeError,
    );
  });

  it("rejects malformed cell tuples", () => {
    const cages = [...completeSingleCellPuzzle().cages];
    cages[0] = {
      ...cages[0],
      cells: [["0", 0]],
    } as unknown as KenKenCage;
    expect(() => solveKenKen({ ...completeSingleCellPuzzle(), cages }, 2)).toThrow(
      TypeError,
    );
  });
});
