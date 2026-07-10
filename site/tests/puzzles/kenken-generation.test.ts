import { afterEach, describe, expect, it, vi } from "vitest";

import { tryOperation } from "../../lib/puzzles/kenken/cages";
import {
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import { generateKenKen } from "../../lib/puzzles/kenken/generate";
import { solveKenKen } from "../../lib/puzzles/kenken/solver";
import type {
  KenKenCell,
  KenKenGenerationSettings,
  KenKenPuzzle,
} from "../../lib/puzzles/kenken/types";
import {
  createSeededRandom,
  type RandomSource,
} from "../../lib/puzzles/random";

function requirePuzzle(
  result: ReturnType<typeof generateKenKen>,
): KenKenPuzzle {
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
}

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

function expectValidGeneratedPuzzle(
  puzzle: KenKenPuzzle,
  settings: KenKenGenerationSettings,
) {
  const expectedValues = Array.from(
    { length: settings.size },
    (_, index) => index + 1,
  );

  expect(puzzle.size).toBe(settings.size);
  expect(puzzle.solution).toHaveLength(settings.size);
  for (const row of puzzle.solution) {
    expect([...row].sort((left, right) => left - right)).toEqual(expectedValues);
  }
  for (let column = 0; column < settings.size; column += 1) {
    expect(
      puzzle.solution
        .map((row) => row[column])
        .sort((left, right) => left - right),
    ).toEqual(expectedValues);
  }

  const coveredCells = puzzle.cages.flatMap(({ cells }) => cells);
  expect(coveredCells).toHaveLength(settings.size * settings.size);
  expect(
    new Set(coveredCells.map(([row, column]) => `${row},${column}`)).size,
  ).toBe(settings.size * settings.size);

  for (const cage of puzzle.cages) {
    expect(cage.cells.length).toBeGreaterThan(0);
    expect(cage.cells.length).toBeLessThanOrEqual(settings.maxCageSize);
    expectConnected(cage.cells);

    const values = cage.cells.map(
      ([row, column]) => puzzle.solution[row][column],
    );
    if (cage.operation === "") {
      expect(cage.cells).toHaveLength(1);
      expect(cage.target).toBe(values[0]);
    } else {
      expect(settings.allowedOperations).toContain(cage.operation);
      expect(cage.target).toBe(tryOperation(cage.operation, values));
    }
  }

  expect(solveKenKen(puzzle, 2)).toEqual([puzzle.solution]);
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("generateKenKen", () => {
  it.each(KENKEN_PRESET_NAMES)(
    "generates a unique, structurally valid %s puzzle",
    (presetName) => {
      const settings = KENKEN_PRESETS[presetName];
      const puzzle = requirePuzzle(
        generateKenKen(
          settings,
          createSeededRandom(20_000 + presetName.length),
        ),
      );

      expectValidGeneratedPuzzle(puzzle, settings);
    },
  );

  it("is deterministic for a fixed seed", () => {
    const first = generateKenKen(
      KENKEN_PRESETS.Expert,
      createSeededRandom(987_654),
    );
    const second = generateKenKen(
      KENKEN_PRESETS.Expert,
      createSeededRandom(987_654),
    );

    expect(first).toEqual(second);
  });

  it("does not mutate settings or read Math.random", () => {
    const settings = deepFreeze(
      structuredClone(KENKEN_PRESETS.Hard),
    ) as KenKenGenerationSettings;
    const snapshot = JSON.stringify(settings);
    const mathRandom = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random must not be used");
    });

    const result = generateKenKen(settings, createSeededRandom(1_776));

    expect(result.ok).toBe(true);
    expect(JSON.stringify(settings)).toBe(snapshot);
    expect(mathRandom).not.toHaveBeenCalled();
  });

  it.each([
    { ...KENKEN_PRESETS.Easy, size: 4 },
    { ...KENKEN_PRESETS.Easy, maxCageSize: 3 },
    { ...KENKEN_PRESETS.Medium, allowedOperations: ["-", "+"] as const },
    { ...KENKEN_PRESETS.Expert, allowedOperations: ["+"] as const },
  ])("rejects unsupported internal settings %#", (settings) => {
    const unusedRandom: RandomSource = {
      next: () => {
        throw new Error("random source should not be used");
      },
      int: () => {
        throw new Error("random source should not be used");
      },
      shuffle: () => {
        throw new Error("random source should not be used");
      },
    };

    expect(() => generateKenKen(settings, unusedRandom, 0)).toThrow(RangeError);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "rejects invalid maxRetries %s",
    (maxRetries) => {
      expect(() =>
        generateKenKen(
          KENKEN_PRESETS.Easy,
          createSeededRandom(1),
          maxRetries,
        ),
      ).toThrow(RangeError);
    },
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "rejects invalid solver node budget %s",
    (solverNodeBudget) => {
      expect(() =>
        generateKenKen(
          KENKEN_PRESETS.Easy,
          createSeededRandom(1),
          1,
          solverNodeBudget,
        ),
      ).toThrow(RangeError);
    },
  );

  it("returns typed exhaustion without consuming randomness when retries are zero", () => {
    const unusedRandom: RandomSource = {
      next: () => {
        throw new Error("random source should not be used");
      },
      int: () => {
        throw new Error("random source should not be used");
      },
      shuffle: () => {
        throw new Error("random source should not be used");
      },
    };

    expect(generateKenKen(KENKEN_PRESETS.Easy, unusedRandom, 0)).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 0,
        solverBudgetExhaustions: 0,
        message: "Failed to generate a unique KenKen puzzle after 0 attempts.",
      },
    });
  });

  it("retries solver budget exhaustion and reports every exhausted attempt", () => {
    expect(
      generateKenKen(
        KENKEN_PRESETS.Medium,
        createSeededRandom(73),
        3,
        1,
      ),
    ).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 3,
        solverBudgetExhaustions: 3,
        message: "Failed to generate a unique KenKen puzzle after 3 attempts.",
      },
    });
  });

  it("returns typed exhaustion when its bounded candidate set stays ambiguous", () => {
    expect(
      generateKenKen(
        KENKEN_PRESETS.Medium,
        createSeededRandom(2),
        1,
      ),
    ).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 1,
        solverBudgetExhaustions: 0,
        message: "Failed to generate a unique KenKen puzzle after 1 attempt.",
      },
    });
  });

  it("continues past an ambiguous candidate and accepts the next unique one", () => {
    const result = generateKenKen(
      KENKEN_PRESETS.Medium,
      createSeededRandom(2),
      2,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(solveKenKen(result.value, 2)).toHaveLength(1);
  });

  it("does not swallow non-budget generation failures", () => {
    const expected = new TypeError("broken random source");
    const brokenRandom: RandomSource = {
      next: () => {
        throw expected;
      },
      int: () => {
        throw expected;
      },
      shuffle: () => {
        throw expected;
      },
    };

    expect(() => generateKenKen(KENKEN_PRESETS.Easy, brokenRandom, 1)).toThrow(
      expected,
    );
  });
});
