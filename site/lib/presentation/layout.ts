import type { WorksheetCount } from "../puzzles/validation";

export const SAFE_PRINTABLE_WIDTH_INCHES = 7.25;
export const TWO_COLUMN_GUTTER_INCHES = 0.25;
export const MIN_PRINTABLE_CELL_INCHES = 0.35;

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
    return {
      columns: 1,
      puzzlesPerPage: 2,
      cellSizeInches: boundedCellSize(
        SAFE_PRINTABLE_WIDTH_INCHES,
        puzzleColumns,
        MULTI_PUZZLE_CELL_CAP_INCHES,
      ),
      paginates: false,
    };
  }

  const twoColumnWidth =
    (SAFE_PRINTABLE_WIDTH_INCHES - TWO_COLUMN_GUTTER_INCHES) / 2;
  const twoColumnCellSize = twoColumnWidth / puzzleColumns;
  if (twoColumnCellSize >= MIN_PRINTABLE_CELL_INCHES) {
    return {
      columns: 2,
      puzzlesPerPage: 4,
      cellSizeInches: boundedCellSize(
        twoColumnWidth,
        puzzleColumns,
        MULTI_PUZZLE_CELL_CAP_INCHES,
      ),
      paginates: false,
    };
  }

  return {
    columns: 1,
    puzzlesPerPage: 2,
    cellSizeInches: boundedCellSize(
      SAFE_PRINTABLE_WIDTH_INCHES,
      puzzleColumns,
      MULTI_PUZZLE_CELL_CAP_INCHES,
    ),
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
