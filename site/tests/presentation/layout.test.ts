import { describe, expect, it } from "vitest";

import {
  MIN_PRINTABLE_CELL_INCHES,
  PRINT_PUZZLE_GAP_INCHES,
  PRINT_PUZZLE_HEADING_BUDGET_INCHES,
  PRINT_SAFE_HEIGHT_INCHES,
  PRINT_SYMBOL_PALETTE_BUDGET_INCHES,
  PRINT_WORKSHEET_HEADING_BUDGET_INCHES,
  SYMBOL_GRID_HINT_ROW_FACTOR,
  calculateWorksheetLayout,
  worksheetLayoutCssVariables,
} from "../../lib/presentation/layout";
import { KENKEN_PRESET_NAMES, KENKEN_PRESETS } from "../../lib/puzzles/kenken/config";
import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
} from "../../lib/puzzles/symbol-grid/config";

describe("printable worksheet layout", () => {
  it("uses one comfortable puzzle per page for count one", () => {
    expect(
      calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size: SYMBOL_GRID_PRESETS.Easy.gridSize,
        count: 1,
      }),
    ).toEqual({
      columns: 1,
      puzzlesPerPage: 1,
      cellSizeInches: 0.75,
      paginates: false,
    });
  });

  it("uses one column and two puzzles per page for count two", () => {
    expect(
      calculateWorksheetLayout({
        puzzleType: "kenken",
        size: KENKEN_PRESETS.Expert.size,
        count: 2,
      }),
    ).toEqual({
      columns: 1,
      puzzlesPerPage: 2,
      cellSizeInches: 0.5,
      paginates: false,
    });
  });

  it.each([2, 7, 8])(
    "height-fits two Custom Symbol Grids at supported size %i",
    (size) => {
      const layout = calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size,
        count: 2,
      });
      const fixedPuzzleBudget =
        PRINT_PUZZLE_HEADING_BUDGET_INCHES +
        PRINT_SYMBOL_PALETTE_BUDGET_INCHES;
      const usedHeight =
        PRINT_WORKSHEET_HEADING_BUDGET_INCHES +
        PRINT_PUZZLE_GAP_INCHES +
        2 *
          (fixedPuzzleBudget +
            (size + SYMBOL_GRID_HINT_ROW_FACTOR) * layout.cellSizeInches);

      expect(layout).toMatchObject({
        columns: 1,
        puzzlesPerPage: 2,
        paginates: false,
      });
      expect(layout.cellSizeInches).toBeGreaterThanOrEqual(
        MIN_PRINTABLE_CELL_INCHES,
      );
      expect(usedHeight).toBeLessThanOrEqual(
        PRINT_SAFE_HEIGHT_INCHES + Number.EPSILON,
      );
    },
  );

  it("uses the vertical budget, not the absolute cap, for the largest Custom count-two grid", () => {
    const layout = calculateWorksheetLayout({
      puzzleType: "symbol-grid",
      size: 8,
      count: 2,
    });

    expect(layout.cellSizeInches).toBeCloseTo(7.47 / 17.3, 10);
    expect(layout.cellSizeInches).toBeLessThan(0.5);
  });

  it("fits every shipped Symbol Grid preset in the safe two-column width", () => {
    for (const name of SYMBOL_GRID_PRESET_NAMES) {
      const layout = calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size: SYMBOL_GRID_PRESETS[name].gridSize,
        count: 4,
      });

      expect(layout.columns, name).toBe(2);
      expect(layout.puzzlesPerPage, name).toBe(4);
      expect(layout.cellSizeInches, name).toBeGreaterThanOrEqual(
        MIN_PRINTABLE_CELL_INCHES,
      );
      expect(layout.paginates, name).toBe(false);
    }
  });

  it("fits every shipped KenKen preset in the safe two-column width", () => {
    for (const name of KENKEN_PRESET_NAMES) {
      const layout = calculateWorksheetLayout({
        puzzleType: "kenken",
        size: KENKEN_PRESETS[name].size,
        count: 4,
      });

      expect(layout.columns, name).toBe(2);
      expect(layout.puzzlesPerPage, name).toBe(4);
      expect(layout.cellSizeInches, name).toBeGreaterThanOrEqual(
        MIN_PRINTABLE_CELL_INCHES,
      );
      expect(layout.paginates, name).toBe(false);
    }
  });

  it.each([2, 8])(
    "fits supported Custom Symbol Grid size %i without shrinking below the minimum",
    (size) => {
      const layout = calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size,
        count: 4,
      });

      expect(layout.columns).toBe(2);
      expect(layout.cellSizeInches).toBeGreaterThanOrEqual(
        MIN_PRINTABLE_CELL_INCHES,
      );
    },
  );

  it("accepts the exact two-column threshold", () => {
    expect(
      calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size: 9,
        count: 4,
      }),
    ).toEqual({
      columns: 2,
      puzzlesPerPage: 4,
      cellSizeInches: 0.35,
      paginates: false,
    });
  });

  it("falls back to two physical pages before cells become unreadable", () => {
    const layout = calculateWorksheetLayout({
      puzzleType: "symbol-grid",
      size: 10,
      count: 4,
    });

    expect(layout).toMatchObject({
      columns: 1,
      puzzlesPerPage: 2,
      paginates: true,
    });
    expect(layout.cellSizeInches).toBeCloseTo(7.47 / 21.3, 10);
    expect(layout.cellSizeInches).toBeGreaterThanOrEqual(
      MIN_PRINTABLE_CELL_INCHES,
    );
  });

  it("exposes layout decisions as CSS custom properties", () => {
    const layout = calculateWorksheetLayout({
      puzzleType: "kenken",
      size: 4,
      count: 4,
    });

    expect(worksheetLayoutCssVariables(layout)).toEqual({
      "--worksheet-columns": "2",
      "--worksheet-cell-size": "0.5in",
      "--worksheet-gutter": "0.25in",
      "--worksheet-heading-budget": "0.65in",
      "--worksheet-palette-budget": "0.55in",
      "--worksheet-puzzle-gap": "0.28in",
      "--worksheet-puzzle-heading-budget": "0.25in",
      "--worksheet-safe-height": "10in",
    });
  });

  it("rejects invalid layout requests", () => {
    expect(() =>
      calculateWorksheetLayout({
        puzzleType: "kenken",
        size: 0,
        count: 1,
      }),
    ).toThrow(/size/i);
    expect(() =>
      calculateWorksheetLayout({
        puzzleType: "kenken",
        size: 4,
        count: 3 as 1,
      }),
    ).toThrow(/count/i);
  });

  it("rejects a puzzle that cannot meet the cell minimum at full width", () => {
    expect(() =>
      calculateWorksheetLayout({
        puzzleType: "symbol-grid",
        size: 21,
        count: 1,
      }),
    ).toThrow(/printable width/i);
  });
});
