import { describe, expect, it, vi } from "vitest";

import {
  createSeededRandom,
  type RandomSource,
} from "../../lib/puzzles/random";
import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
  SYMBOLS,
  SYMBOL_CSS_COLORS,
} from "../../lib/puzzles/symbol-grid/config";
import {
  assignSymbolValues,
  buildCoefficientMatrix,
  generateCandidateGrid,
  generateSymbolGrid,
  selectHints,
} from "../../lib/puzzles/symbol-grid/generate";
import { matrixRank } from "../../lib/puzzles/symbol-grid/matrix-rank";
import type { SymbolGridGenerationSettings } from "../../lib/puzzles/symbol-grid/types";
import parityFixtures from "../fixtures/parity.json";

const baseSettings: SymbolGridGenerationSettings = {
  gridSize: 3,
  numSymbols: 3,
  valueMin: 1,
  valueMax: 9,
  hintFraction: 1,
  distinctValues: true,
};

function expectValidPuzzle(
  settings: SymbolGridGenerationSettings,
  seed: number,
) {
  const result = generateSymbolGrid(settings, createSeededRandom(seed));

  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error.message);
  }

  const puzzle = result.value;
  expect(puzzle.grid).toHaveLength(settings.gridSize);
  expect(puzzle.grid.every((row) => row.length === settings.gridSize)).toBe(true);
  expect(new Set(puzzle.grid.flat())).toEqual(
    new Set(Array.from({ length: settings.numSymbols }, (_, index) => index)),
  );
  expect(puzzle.symbolValues).toHaveLength(settings.numSymbols);
  expect(
    puzzle.symbolValues.every(
      (value) => value >= settings.valueMin && value <= settings.valueMax,
    ),
  ).toBe(true);
  expect(matrixRank(buildCoefficientMatrix(puzzle.grid, settings.numSymbols))).toBe(
    settings.numSymbols,
  );

  const hintMatrix = puzzle.hints.map((hint) => {
    const matrix = buildCoefficientMatrix(puzzle.grid, settings.numSymbols);
    return matrix[
      hint.axis === "row" ? hint.index : settings.gridSize + hint.index
    ];
  });
  expect(matrixRank(hintMatrix)).toBe(settings.numSymbols);

  return puzzle;
}

describe("Symbol Grid configuration", () => {
  it("matches the Python symbol and color palette exactly", () => {
    expect(SYMBOLS).toEqual([
      "★",
      "♦",
      "♠",
      "♣",
      "♥",
      "▲",
      "●",
      "■",
      "◆",
      "✦",
      "⊕",
      "⊗",
    ]);
    expect(SYMBOL_CSS_COLORS).toEqual([
      "#ffd700",
      "#dc3232",
      "#1e64c8",
      "#32b432",
      "#dc50b4",
      "#ff8c00",
      "#783cc8",
      "#00b4b4",
      "#b4783c",
      "#64c8ff",
      "#c8c832",
      "#a0a0a0",
    ]);
  });

  it("matches all four Python difficulty presets exactly", () => {
    expect(SYMBOL_GRID_PRESET_NAMES).toEqual([
      "Easy",
      "Medium",
      "Hard",
      "Expert",
    ]);
    expect(SYMBOL_GRID_PRESETS).toEqual({
      Easy: {
        name: "Easy",
        gridSize: 3,
        numSymbols: 3,
        valueMin: 1,
        valueMax: 5,
        hintFraction: 1,
        distinctValues: true,
      },
      Medium: {
        name: "Medium",
        gridSize: 4,
        numSymbols: 4,
        valueMin: 1,
        valueMax: 10,
        hintFraction: 0.75,
        distinctValues: true,
      },
      Hard: {
        name: "Hard",
        gridSize: 5,
        numSymbols: 6,
        valueMin: 1,
        valueMax: 15,
        hintFraction: 0.6,
        distinctValues: false,
      },
      Expert: {
        name: "Expert",
        gridSize: 5,
        numSymbols: 7,
        valueMin: 1,
        valueMax: 20,
        hintFraction: 0,
        distinctValues: false,
      },
    });
  });
});

describe("buildCoefficientMatrix", () => {
  it("matches the shared Python parity fixture", () => {
    const fixture = parityFixtures.symbolGrid;

    expect(buildCoefficientMatrix(fixture.grid, fixture.numSymbols)).toEqual(
      fixture.expectedCoefficientMatrix,
    );
  });

  it("does not mutate a frozen grid", () => {
    const grid = Object.freeze([
      Object.freeze([0, 1]),
      Object.freeze([1, 0]),
    ]);
    const snapshot = grid.map((row) => [...row]);

    buildCoefficientMatrix(grid, 2);

    expect(grid).toEqual(snapshot);
  });
});

describe("assignSymbolValues", () => {
  it("samples sorted, distinct values within the configured range", () => {
    const values = assignSymbolValues(baseSettings, createSeededRandom(31));

    expect(values).toHaveLength(baseSettings.numSymbols);
    expect(new Set(values)).toHaveLength(baseSettings.numSymbols);
    expect(values).toEqual([...values].sort((left, right) => left - right));
    expect(
      values.every(
        (value) =>
          value >= baseSettings.valueMin && value <= baseSettings.valueMax,
      ),
    ).toBe(true);
  });

  it("guarantees at least two values in repeat mode for every tested seed", () => {
    const settings = {
      ...baseSettings,
      numSymbols: 7,
      valueMin: 1,
      valueMax: 2,
      distinctValues: false,
    };

    for (let seed = 0; seed < 100; seed += 1) {
      const values = assignSymbolValues(settings, createSeededRandom(seed));
      expect(values).toHaveLength(settings.numSymbols);
      expect(new Set(values).size).toBe(2);
    }
  });
});

describe("generateCandidateGrid", () => {
  it("builds the configured square and covers every symbol", () => {
    const grid = generateCandidateGrid(baseSettings, createSeededRandom(42));

    expect(grid).toHaveLength(baseSettings.gridSize);
    expect(grid.every((row) => row.length === baseSettings.gridSize)).toBe(true);
    expect(new Set(grid.flat())).toEqual(new Set([0, 1, 2]));
    expect(
      grid.flat().every((symbol) => symbol >= 0 && symbol < baseSettings.numSymbols),
    ).toBe(true);
  });
});

describe("selectHints", () => {
  const fixture = parityFixtures.symbolGrid;

  it("computes correct row and column totals", () => {
    const hints = selectHints(
      fixture.grid,
      fixture.symbolValues,
      fixture.numSymbols,
      1,
      createSeededRandom(5),
    );

    expect(hints.filter(({ axis }) => axis === "row").map(({ total }) => total)).toEqual(
      fixture.expectedRowTotals,
    );
    expect(hints.filter(({ axis }) => axis === "col").map(({ total }) => total)).toEqual(
      fixture.expectedColumnTotals,
    );
  });

  it.each([
    { label: "minimal", fraction: 0, expectedCount: 3 },
    { label: "fractional", fraction: 0.5, expectedCount: 3 },
    { label: "all", fraction: 1, expectedCount: 6 },
  ])("selects a full-rank $label hint set", ({ fraction, expectedCount }) => {
    const hints = selectHints(
      fixture.grid,
      fixture.symbolValues,
      fixture.numSymbols,
      fraction,
      createSeededRandom(23),
    );
    const fullMatrix = buildCoefficientMatrix(fixture.grid, fixture.numSymbols);
    const selectedRows = hints.map((hint) =>
      fullMatrix[hint.axis === "row" ? hint.index : 3 + hint.index],
    );

    expect(hints).toHaveLength(expectedCount);
    expect(matrixRank(selectedRows)).toBe(fixture.numSymbols);
  });

  it("rounds an even .5 target downward like Python", () => {
    const hints = selectHints(
      fixture.grid,
      fixture.symbolValues,
      fixture.numSymbols,
      0.75,
      createSeededRandom(23),
    );

    expect(hints).toHaveLength(4);
  });

  it("rounds an odd .5 target upward like Python", () => {
    const hints = selectHints(
      fixture.grid,
      fixture.symbolValues,
      fixture.numSymbols,
      7 / 12,
      createSeededRandom(23),
    );

    expect(hints).toHaveLength(4);
  });

  it("returns hints in row-then-column index order", () => {
    const hints = selectHints(
      fixture.grid,
      fixture.symbolValues,
      fixture.numSymbols,
      0.75,
      createSeededRandom(23),
    );
    const positions = hints.map(({ axis, index }) =>
      axis === "row" ? index : fixture.grid.length + index,
    );

    expect(positions).toEqual([...positions].sort((left, right) => left - right));
  });

  it("does not mutate frozen inputs", () => {
    const grid = Object.freeze(fixture.grid.map((row) => Object.freeze([...row])));
    const values = Object.freeze([...fixture.symbolValues]);
    const gridSnapshot = grid.map((row) => [...row]);
    const valueSnapshot = [...values];

    selectHints(grid, values, fixture.numSymbols, 0.75, createSeededRandom(23));

    expect(grid).toEqual(gridSnapshot);
    expect(values).toEqual(valueSnapshot);
  });
});

describe("generateSymbolGrid", () => {
  it.each(SYMBOL_GRID_PRESET_NAMES)(
    "generates a structurally valid %s puzzle",
    (presetName) => {
      expectValidPuzzle(SYMBOL_GRID_PRESETS[presetName], 10_000 + presetName.length);
    },
  );

  it("is deterministic for a fixed seed", () => {
    const first = generateSymbolGrid(baseSettings, createSeededRandom(987_654));
    const second = generateSymbolGrid(baseSettings, createSeededRandom(987_654));

    expect(first).toEqual(second);
  });

  it("does not mutate frozen settings", () => {
    const settings = Object.freeze({ ...baseSettings });
    const snapshot = { ...settings };

    generateSymbolGrid(settings, createSeededRandom(444));

    expect(settings).toEqual(snapshot);
  });

  it("never reads Math.random", () => {
    const mathRandom = vi.spyOn(Math, "random");

    expectValidPuzzle(SYMBOL_GRID_PRESETS.Hard, 1776);

    expect(mathRandom).not.toHaveBeenCalled();
  });

  it("returns a typed failure after exhausting rank retries", () => {
    const result = generateSymbolGrid(
      {
        gridSize: 2,
        numSymbols: 4,
        valueMin: 1,
        valueMax: 4,
        hintFraction: 1,
        distinctValues: true,
      },
      createSeededRandom(9),
      3,
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 3,
        message: "Failed to generate a solvable Symbol Grid after 3 attempts.",
      },
    });
  });

  it("returns an immediate typed failure for a zero retry budget", () => {
    const random = createSeededRandom(9);
    const next = vi.spyOn(random, "next");
    const int = vi.spyOn(random, "int");
    const shuffle = vi.spyOn(random, "shuffle");

    expect(generateSymbolGrid(baseSettings, random, 0)).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 0,
        message: "Failed to generate a solvable Symbol Grid after 0 attempts.",
      },
    });
    expect(next).not.toHaveBeenCalled();
    expect(int).not.toHaveBeenCalled();
    expect(shuffle).not.toHaveBeenCalled();
  });

  it.each([
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects invalid retry budget %s before consuming randomness", (maxRetries) => {
    const invalidUse = () => {
      throw new Error("RandomSource must not be consumed.");
    };
    const random: RandomSource = {
      next: invalidUse,
      int: invalidUse,
      shuffle: invalidUse,
    };

    expect(() => generateSymbolGrid(baseSettings, random, maxRetries)).toThrow(
      new RangeError("maxRetries must be a non-negative safe integer."),
    );
  });
});
