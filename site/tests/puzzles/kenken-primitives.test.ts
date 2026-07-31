import { describe, expect, it, vi } from "vitest";

import {
  KENKEN_PRESET_DESCRIPTIONS,
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import {
  assignCageOperations,
  checkCageConstraint,
  partitionIntoCages,
  tryOperation,
} from "../../lib/puzzles/kenken/cages";
import { generateLatinSquare } from "../../lib/puzzles/kenken/latin-square";
import type {
  KenKenArithmeticOperation,
  KenKenCell,
} from "../../lib/puzzles/kenken/types";
import {
  createSeededRandom,
  type RandomSource,
} from "../../lib/puzzles/random";
import parityFixtures from "../fixtures/parity.json";

function expectConnected(cells: readonly KenKenCell[]) {
  const remaining = new Set(cells.map(([row, column]) => `${row},${column}`));
  const pending = [cells[0]];
  remaining.delete(`${cells[0][0]},${cells[0][1]}`);

  while (pending.length > 0) {
    const [row, column] = pending.pop()!;
    for (const [nextRow, nextColumn] of [
      [row - 1, column],
      [row + 1, column],
      [row, column - 1],
      [row, column + 1],
    ] as const) {
      const key = `${nextRow},${nextColumn}`;
      if (remaining.delete(key)) {
        pending.push([nextRow, nextColumn]);
      }
    }
  }

  expect(remaining).toEqual(new Set());
}

describe("KenKen configuration", () => {
  it("matches the Python preset order and settings exactly", () => {
    expect(KENKEN_PRESET_NAMES).toEqual(["Easy", "Medium", "Hard", "Expert"]);
    expect(KENKEN_PRESETS).toEqual({
      Easy: {
        name: "Easy",
        size: 3,
        maxCageSize: 2,
        allowedOperations: ["+"],
      },
      Medium: {
        name: "Medium",
        size: 4,
        maxCageSize: 3,
        allowedOperations: ["+", "-"],
      },
      Hard: {
        name: "Hard",
        size: 5,
        maxCageSize: 4,
        allowedOperations: ["+", "-", "×"],
      },
      Expert: {
        name: "Expert",
        size: 6,
        maxCageSize: 4,
        allowedOperations: ["+", "-", "×", "÷"],
      },
    });
  });

  it("matches the Python preset descriptions exactly", () => {
    expect(KENKEN_PRESET_DESCRIPTIONS).toEqual({
      Easy: "3×3 grid, addition only, small cages",
      Medium: "4×4 grid, addition & subtraction",
      Hard: "5×5 grid, add/subtract/multiply, larger cages",
      Expert: "6×6 grid, all four operations",
    });
  });
});

describe("generateLatinSquare", () => {
  it("returns deterministic Latin squares containing 1..N", () => {
    for (const size of [2, 3, 6, 9]) {
      const first = generateLatinSquare(size, createSeededRandom(41));
      const second = generateLatinSquare(size, createSeededRandom(41));
      const expectedValues = Array.from({ length: size }, (_, index) => index + 1);

      expect(first).toEqual(second);
      expect(first).toHaveLength(size);
      for (const row of first) {
        expect([...row].sort((left, right) => left - right)).toEqual(
          expectedValues,
        );
      }
      for (let column = 0; column < size; column += 1) {
        expect(
          first.map((row) => row[column]).sort((left, right) => left - right),
        ).toEqual(expectedValues);
      }
    }
  });

  it("uses only the provided random source", () => {
    const mathRandom = vi
      .spyOn(Math, "random")
      .mockImplementation(() => {
        throw new Error("Math.random must not be used");
      });

    expect(() => generateLatinSquare(5, createSeededRandom(3))).not.toThrow();
    expect(mathRandom).not.toHaveBeenCalled();
    mathRandom.mockRestore();
  });

  it.each([1, 10, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid size %s",
    (size) => {
      expect(() => generateLatinSquare(size, createSeededRandom(1))).toThrow(
        RangeError,
      );
    },
  );
});

describe("partitionIntoCages", () => {
  it("covers each cell exactly once with connected cages within the preset cap", () => {
    for (const presetName of KENKEN_PRESET_NAMES) {
      const { size, maxCageSize } = KENKEN_PRESETS[presetName];

      for (let seed = 0; seed < 20; seed += 1) {
        const cages = partitionIntoCages(
          size,
          maxCageSize,
          createSeededRandom(seed),
        );
        const cells = cages.flat();

        expect(cages.every((cage) => cage.length <= maxCageSize)).toBe(true);
        expect(cells).toHaveLength(size * size);
        expect(new Set(cells.map(([row, column]) => `${row},${column}`)).size).toBe(
          size * size,
        );
        for (const cage of cages) {
          expectConnected(cage);
        }
      }
    }
  });

  it("is deterministic and uses only the provided random source", () => {
    const mathRandom = vi
      .spyOn(Math, "random")
      .mockImplementation(() => {
        throw new Error("Math.random must not be used");
      });

    const first = partitionIntoCages(5, 4, createSeededRandom(99));
    const second = partitionIntoCages(5, 4, createSeededRandom(99));

    expect(first).toEqual(second);
    expect(mathRandom).not.toHaveBeenCalled();
    mathRandom.mockRestore();
  });

  it.each([1, 10, 2.5, Number.NaN])("rejects invalid size %s", (size) => {
    expect(() => partitionIntoCages(size, 1, createSeededRandom(1))).toThrow(
      RangeError,
    );
  });

  it.each([0, 10, 1.5, Number.NaN])(
    "rejects invalid maximum cage size %s",
    (maxCageSize) => {
      expect(() =>
        partitionIntoCages(3, maxCageSize, createSeededRandom(1)),
      ).toThrow(RangeError);
    },
  );
});

describe("KenKen cage arithmetic", () => {
  it("matches every shared arithmetic target fixture", () => {
    for (const fixture of parityFixtures.kenKen.arithmeticTargetCases) {
      expect(
        tryOperation(
          fixture.operation as KenKenArithmeticOperation,
          fixture.values,
        ),
        fixture.id,
      ).toBe(fixture.expectedTarget);
    }
  });

  it("checks all four arithmetic constraints", () => {
    expect(checkCageConstraint("+", 9, [2, 3, 4])).toBe(true);
    expect(checkCageConstraint("-", 5, [2, 7])).toBe(true);
    expect(checkCageConstraint("×", 24, [2, 3, 4])).toBe(true);
    expect(checkCageConstraint("÷", 4, [2, 8])).toBe(true);
    expect(checkCageConstraint("÷", 2, [3, 2])).toBe(false);
  });

  it("rejects invalid runtime operations and malformed value arrays", () => {
    const sparseValues = Array<number>(2);
    sparseValues[0] = 1;

    expect(() =>
      tryOperation("?" as KenKenArithmeticOperation, [1, 2]),
    ).toThrow(TypeError);
    expect(() => tryOperation("+", [])).toThrow(RangeError);
    expect(() => tryOperation("+", sparseValues)).toThrow(TypeError);
    expect(() => tryOperation("+", [1, "2" as unknown as number])).toThrow(
      TypeError,
    );
    expect(() => tryOperation("+", [1, 0])).toThrow(RangeError);
    expect(() => tryOperation("+", [1, 1.5])).toThrow(RangeError);
    expect(() => tryOperation("+", [1, Number.MAX_SAFE_INTEGER + 1])).toThrow(
      RangeError,
    );
  });

  it("returns null instead of exposing unsafe arithmetic targets", () => {
    expect(tryOperation("+", [Number.MAX_SAFE_INTEGER, 1])).toBeNull();
    expect(tryOperation("×", [Number.MAX_SAFE_INTEGER, 2])).toBeNull();
  });

  it("matches every shared operation-assignment fixture", () => {
    for (const fixture of parityFixtures.kenKen.assignmentCases) {
      expect(
        assignCageOperations(
          fixture.grid,
          fixture.cells as unknown as KenKenCell[],
          fixture.allowedOperations as KenKenArithmeticOperation[],
          createSeededRandom(17),
        ),
        fixture.id,
      ).toEqual(fixture.expectedCage);
    }
  });

  it.each([
    "single-cell",
    "forced-subtraction",
    "forced-multiplication",
    "forced-division",
  ])("uses the stored %s deterministic grid without rewriting it", (id) => {
    const fixture = parityFixtures.kenKen.assignmentCases.find(
      (candidate) => candidate.id === id,
    )!;

    expect(
      assignCageOperations(
        fixture.grid,
        fixture.cells as unknown as KenKenCell[],
        fixture.allowedOperations as KenKenArithmeticOperation[],
        createSeededRandom(17),
      ),
    ).toEqual(fixture.expectedCage);
  });

  it("accepts rectangular deterministic value grids", () => {
    expect(
      assignCageOperations(
        [
          [7, 2, 3],
          [4, 5, 6],
        ],
        [
          [0, 0],
          [1, 2],
        ],
        ["-"],
        createSeededRandom(1),
      ),
    ).toEqual({
      cells: [
        [0, 0],
        [1, 2],
      ],
      target: 1,
      operation: "-",
    });
  });

  it("does not mutate frozen grid, cells, or allowed operations", () => {
    const grid = Object.freeze([
      Object.freeze([1, 2]),
      Object.freeze([2, 1]),
    ]);
    const cells = Object.freeze([
      Object.freeze([0, 0] as const),
      Object.freeze([0, 1] as const),
    ]);
    const allowedOperations = Object.freeze(["+", "-", "÷"] as const);
    const snapshot = JSON.stringify({ grid, cells, allowedOperations });

    const cage = assignCageOperations(
      grid,
      cells,
      allowedOperations,
      createSeededRandom(5),
    );

    expect(JSON.stringify({ grid, cells, allowedOperations })).toBe(snapshot);
    expect(cage.cells).not.toBe(cells);
  });

  it("rejects malformed assignment grids", () => {
    const cells = [[0, 0]] as const;
    const random = createSeededRandom(1);
    const sparseGrid = Array<readonly number[]>(2);
    sparseGrid[0] = [1, 2];

    expect(() => assignCageOperations([], cells, ["+"], random)).toThrow(
      RangeError,
    );
    expect(() => assignCageOperations(sparseGrid, cells, ["+"], random)).toThrow(
      TypeError,
    );
    expect(() =>
      assignCageOperations(
        [
          [1, 2],
          [2],
        ],
        cells,
        ["+"],
        random,
      ),
    ).toThrow(RangeError);
    expect(() =>
      assignCageOperations(
        [
          [1, 0],
          [2, 1],
        ],
        cells,
        ["+"],
        random,
      ),
    ).toThrow(RangeError);
    expect(() =>
      assignCageOperations(
        [
          [1, Number.MAX_SAFE_INTEGER + 1],
          [2, 1],
        ],
        cells,
        ["+"],
        random,
      ),
    ).toThrow(RangeError);
  });

  it("rejects malformed assignment cells", () => {
    const grid = [
      [1, 2],
      [2, 1],
    ];
    const random = createSeededRandom(1);
    const sparseCells = Array<KenKenCell>(1);

    expect(() => assignCageOperations(grid, [], ["+"], random)).toThrow(
      RangeError,
    );
    expect(() =>
      assignCageOperations(grid, sparseCells, ["+"], random),
    ).toThrow(TypeError);
    expect(() =>
      assignCageOperations(
        grid,
        [
          [0, 0],
          [0, 0],
        ],
        ["+"],
        random,
      ),
    ).toThrow(RangeError);
    expect(() =>
      assignCageOperations(grid, [[2, 0]], ["+"], random),
    ).toThrow(RangeError);
  });

  it("rejects empty, sparse, and unsupported allowed operations", () => {
    const grid = [
      [1, 2],
      [2, 1],
    ];
    const cells = [[0, 0]] as const;
    const random = createSeededRandom(1);
    const sparseOperations = Array<KenKenArithmeticOperation>(1);

    expect(() => assignCageOperations(grid, cells, [], random)).toThrow(
      RangeError,
    );
    expect(() =>
      assignCageOperations(grid, cells, sparseOperations, random),
    ).toThrow(TypeError);
    expect(() =>
      assignCageOperations(
        grid,
        cells,
        ["?" as KenKenArithmeticOperation],
        random,
      ),
    ).toThrow(TypeError);
  });

  it("falls through an unsafe size-9 product to a safe addition target", () => {
    const grid = Array.from({ length: 9 }, (_, row) =>
      Array.from({ length: 9 }, (_, column) => ((row + column) % 9) + 1),
    );
    const cells = Array.from({ length: 81 }, (_, index) =>
      [Math.floor(index / 9), index % 9] as const,
    );
    const identityRandom: RandomSource = {
      next: () => 0,
      int: (minimum) => minimum,
      shuffle: <T>(values: readonly T[]) => [...values],
    };

    expect(
      assignCageOperations(grid, cells, ["×", "+"], identityRandom),
    ).toEqual({ cells, target: 405, operation: "+" });
  });
});
