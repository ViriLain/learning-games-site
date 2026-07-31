import type { WorksheetCount } from "../puzzles/validation";

export const SAFE_PRINTABLE_WIDTH_INCHES = 7.25;
export const TWO_COLUMN_GUTTER_INCHES = 0.25;
export const MIN_PRINTABLE_CELL_INCHES = 0.35;
export const PRINT_SAFE_HEIGHT_INCHES = 10;
export const PRINT_WORKSHEET_HEADING_BUDGET_INCHES = 0.65;
export const PRINT_PUZZLE_HEADING_BUDGET_INCHES = 0.25;
export const PRINT_SYMBOL_PALETTE_BUDGET_INCHES = 0.55;
export const PRINT_PUZZLE_GAP_INCHES = 0.28;
export const SYMBOL_GRID_HINT_ROW_FACTOR = 0.65;

// Bigger cells waste vertical page space without improving pencil usability.
// A single puzzle gets a generous 0.75in cap; denser worksheets use 0.5in.
const SINGLE_PUZZLE_CELL_CAP_INCHES = 0.75;
const MULTI_PUZZLE_CELL_CAP_INCHES = 0.5;

export type WorksheetPuzzleType = "symbol-grid" | "kenken";

export interface WorksheetLayoutRequest {
  readonly puzzleType: WorksheetPuzzleType;
  readonly size: number;
  readonly count: WorksheetCount;
}

export interface WorksheetLayout {
  readonly columns: 1 | 2;
  readonly puzzlesPerPage: 1 | 2 | 4;
  readonly cellSizeInches: number;
  readonly paginates: boolean;
}

export interface WorksheetLayoutCssVariables {
  readonly "--worksheet-columns": string;
  readonly "--worksheet-cell-size": string;
  readonly "--worksheet-gutter": string;
  readonly "--worksheet-heading-budget": string;
  readonly "--worksheet-palette-budget": string;
  readonly "--worksheet-puzzle-gap": string;
  readonly "--worksheet-puzzle-heading-budget": string;
  readonly "--worksheet-safe-height": string;
}

function requiredColumns(puzzleType: WorksheetPuzzleType, size: number) {
  return puzzleType === "symbol-grid" ? size + 1 : size;
}

function boundedCellSize(
  availableWidth: number,
  columnCount: number,
  cap: number,
) {
  return Math.min(cap, availableWidth / columnCount);
}

function verticalCellSizeLimit(
  puzzleType: WorksheetPuzzleType,
  size: number,
) {
  const rowFactor =
    size + (puzzleType === "symbol-grid" ? SYMBOL_GRID_HINT_ROW_FACTOR : 0);
  const fixedPuzzleBudget =
    PRINT_PUZZLE_HEADING_BUDGET_INCHES +
    (puzzleType === "symbol-grid"
      ? PRINT_SYMBOL_PALETTE_BUDGET_INCHES
      : 0);
  const gridBudget =
    PRINT_SAFE_HEIGHT_INCHES -
    PRINT_WORKSHEET_HEADING_BUDGET_INCHES -
    PRINT_PUZZLE_GAP_INCHES -
    2 * fixedPuzzleBudget;

  return gridBudget / (2 * rowFactor);
}

function requireReadableCellSize(cellSizeInches: number) {
  if (cellSizeInches < MIN_PRINTABLE_CELL_INCHES) {
    throw new RangeError(
      "Puzzle cannot meet the minimum cell size within the safe printable area.",
    );
  }
  return cellSizeInches;
}

export function calculateWorksheetLayout({
  puzzleType,
  size,
  count,
}: WorksheetLayoutRequest): WorksheetLayout {
  if (puzzleType !== "symbol-grid" && puzzleType !== "kenken") {
    throw new TypeError("Puzzle type must be Symbol Grid or KenKen.");
  }
  if (!Number.isSafeInteger(size) || size < 1) {
    throw new RangeError("Puzzle size must be a positive safe integer.");
  }
  if (count !== 1 && count !== 2 && count !== 4) {
    throw new RangeError("Worksheet count must be 1, 2, or 4.");
  }

  const puzzleColumns = requiredColumns(puzzleType, size);
  if (
    SAFE_PRINTABLE_WIDTH_INCHES / puzzleColumns <
    MIN_PRINTABLE_CELL_INCHES
  ) {
    throw new RangeError(
      "Puzzle cannot meet the minimum cell size within the safe printable width.",
    );
  }
  if (count === 1) {
    return {
      columns: 1,
      puzzlesPerPage: 1,
      cellSizeInches: boundedCellSize(
        SAFE_PRINTABLE_WIDTH_INCHES,
        puzzleColumns,
        SINGLE_PUZZLE_CELL_CAP_INCHES,
      ),
      paginates: false,
    };
  }

  if (count === 2) {
    const cellSizeInches = requireReadableCellSize(
      Math.min(
        boundedCellSize(
          SAFE_PRINTABLE_WIDTH_INCHES,
          puzzleColumns,
          MULTI_PUZZLE_CELL_CAP_INCHES,
        ),
        verticalCellSizeLimit(puzzleType, size),
      ),
    );
    return {
      columns: 1,
      puzzlesPerPage: 2,
      cellSizeInches,
      paginates: false,
    };
  }

  const twoColumnWidth =
    (SAFE_PRINTABLE_WIDTH_INCHES - TWO_COLUMN_GUTTER_INCHES) / 2;
  const twoColumnCellSize = twoColumnWidth / puzzleColumns;
  const verticalCellSize = verticalCellSizeLimit(puzzleType, size);
  if (
    twoColumnCellSize >= MIN_PRINTABLE_CELL_INCHES &&
    verticalCellSize >= MIN_PRINTABLE_CELL_INCHES
  ) {
    return {
      columns: 2,
      puzzlesPerPage: 4,
      cellSizeInches: Math.min(
        boundedCellSize(
          twoColumnWidth,
          puzzleColumns,
          MULTI_PUZZLE_CELL_CAP_INCHES,
        ),
        verticalCellSize,
      ),
      paginates: false,
    };
  }

  const fallbackCellSize = requireReadableCellSize(
    Math.min(
      boundedCellSize(
        SAFE_PRINTABLE_WIDTH_INCHES,
        puzzleColumns,
        MULTI_PUZZLE_CELL_CAP_INCHES,
      ),
      verticalCellSize,
    ),
  );
  return {
    columns: 1,
    puzzlesPerPage: 2,
    cellSizeInches: fallbackCellSize,
    paginates: true,
  };
}

export function worksheetLayoutCssVariables(
  layout: WorksheetLayout,
): WorksheetLayoutCssVariables {
  return {
    "--worksheet-columns": String(layout.columns),
    "--worksheet-cell-size": `${layout.cellSizeInches}in`,
    "--worksheet-gutter": `${TWO_COLUMN_GUTTER_INCHES}in`,
    "--worksheet-heading-budget": `${PRINT_WORKSHEET_HEADING_BUDGET_INCHES}in`,
    "--worksheet-palette-budget": `${PRINT_SYMBOL_PALETTE_BUDGET_INCHES}in`,
    "--worksheet-puzzle-gap": `${PRINT_PUZZLE_GAP_INCHES}in`,
    "--worksheet-puzzle-heading-budget": `${PRINT_PUZZLE_HEADING_BUDGET_INCHES}in`,
    "--worksheet-safe-height": `${PRINT_SAFE_HEIGHT_INCHES}in`,
  };
}

export function groupWorksheetPages<T>(
  items: readonly T[],
  layout: WorksheetLayout,
): readonly (readonly T[])[] {
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += layout.puzzlesPerPage) {
    pages.push(items.slice(index, index + layout.puzzlesPerPage));
  }
  return pages;
}
