import { describe, expect, expectTypeOf, it } from "vitest";

import { buildSymbolGridPresentation } from "../../lib/presentation/symbol-grid";
import type {
  SymbolGridHint,
  SymbolGridPuzzle,
} from "../../lib/puzzles/symbol-grid/types";
import parityFixtures from "../fixtures/parity.json";

function fixturePuzzle(): SymbolGridPuzzle {
  const fixture = parityFixtures.symbolGrid;
  return {
    grid: fixture.grid,
    symbolValues: fixture.symbolValues,
    hints: fixture.hints as readonly SymbolGridHint[],
    numSymbols: fixture.numSymbols,
    valueMin: fixture.valueMin,
    valueMax: fixture.valueMax,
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

describe("buildSymbolGridPresentation", () => {
  it("matches the Python hint lookup parity fixture", () => {
    const presentation = buildSymbolGridPresentation(fixturePuzzle());

    expect(presentation.hintLookup).toEqual(
      parityFixtures.symbolGrid.expectedHintLookup,
    );
    expectTypeOf(presentation.hintLookup.row[1]).toEqualTypeOf<
      number | undefined
    >();
    expect(presentation.hintLookup.row[1]).toBeUndefined();
  });

  it("selects the matching symbol and color for every grid cell", () => {
    const presentation = buildSymbolGridPresentation(fixturePuzzle());

    expect(presentation.rows).toEqual([
      [
        { symbolIndex: 0, symbol: "★", color: "#ffd700" },
        { symbolIndex: 0, symbol: "★", color: "#ffd700" },
        { symbolIndex: 1, symbol: "♦", color: "#dc3232" },
      ],
      [
        { symbolIndex: 1, symbol: "♦", color: "#dc3232" },
        { symbolIndex: 1, symbol: "♦", color: "#dc3232" },
        { symbolIndex: 2, symbol: "♠", color: "#1e64c8" },
      ],
      [
        { symbolIndex: 2, symbol: "♠", color: "#1e64c8" },
        { symbolIndex: 2, symbol: "♠", color: "#1e64c8" },
        { symbolIndex: 0, symbol: "★", color: "#ffd700" },
      ],
    ]);
  });

  it("matches the Python answer-row parity fixture", () => {
    const presentation = buildSymbolGridPresentation(fixturePuzzle());

    expect(presentation.answerRows).toEqual(
      parityFixtures.symbolGrid.expectedAnswerRows,
    );
    expect(presentation.symbols).toEqual(
      parityFixtures.symbolGrid.expectedAnswerRows.map(
        ({ symbolIndex, symbol, color }) => ({ symbolIndex, symbol, color }),
      ),
    );
    expect(presentation.valueRangeLabel).toBe("Values: 1–9");
  });

  it("does not mutate or retain mutable arrays from the domain puzzle", () => {
    const puzzle = deepFreeze(fixturePuzzle());

    const presentation = buildSymbolGridPresentation(puzzle);

    expect(presentation.rows).not.toBe(puzzle.grid);
    expect(presentation.answerRows).not.toBe(puzzle.symbolValues);
    expect(presentation.rows[0]).not.toBe(puzzle.grid[0]);
    expect(presentation.answerRows).toEqual(
      parityFixtures.symbolGrid.expectedAnswerRows,
    );
  });

  it("rejects symbol indexes that cannot be rendered", () => {
    const puzzle = fixturePuzzle();
    const invalid: SymbolGridPuzzle = {
      ...puzzle,
      grid: [[12]],
      numSymbols: 13,
      symbolValues: Array.from({ length: 13 }, (_, index) => index + 1),
      hints: [],
    };

    expect(() => buildSymbolGridPresentation(invalid)).toThrow(
      "Symbol count exceeds the configured symbol palette.",
    );
  });

  it("matches Python last-write-wins behavior for duplicate hints", () => {
    const puzzle = fixturePuzzle();
    const invalid: SymbolGridPuzzle = {
      ...puzzle,
      hints: [
        { axis: "row", index: 0, total: 9 },
        { axis: "row", index: 0, total: 10 },
      ],
    };

    expect(buildSymbolGridPresentation(invalid).hintLookup.row[0]).toBe(10);
  });
});
