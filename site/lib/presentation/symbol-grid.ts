import {
  SYMBOLS,
  SYMBOL_CSS_COLORS,
} from "../puzzles/symbol-grid/config";
import type {
  SymbolGridHint,
  SymbolGridPuzzle,
} from "../puzzles/symbol-grid/types";

export interface SymbolGridRenderSymbol {
  readonly symbolIndex: number;
  readonly symbol: string;
  readonly color: string;
}

export interface SymbolGridAnswerRow extends SymbolGridRenderSymbol {
  readonly value: number;
}

export interface SymbolGridHintLookup {
  readonly row: Readonly<Record<number, number>>;
  readonly col: Readonly<Record<number, number>>;
}

export interface SymbolGridPresentation {
  readonly size: number;
  readonly valueRangeLabel: string;
  readonly symbols: readonly SymbolGridRenderSymbol[];
  readonly rows: readonly (readonly SymbolGridRenderSymbol[])[];
  readonly hintLookup: SymbolGridHintLookup;
  readonly answerRows: readonly SymbolGridAnswerRow[];
}

function requireDenseArray(value: readonly unknown[], name: string) {
  for (let index = 0; index < value.length; index += 1) {
    if (!(index in value)) {
      throw new TypeError(`${name} must be a dense array.`);
    }
  }
}

function requireSafeInteger(value: unknown, name: string): asserts value is number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new TypeError(`${name} must be a safe integer.`);
  }
}

function validatePuzzle(puzzle: SymbolGridPuzzle) {
  if (puzzle === null || typeof puzzle !== "object") {
    throw new TypeError("Symbol Grid puzzle must be an object.");
  }

  requireSafeInteger(puzzle.numSymbols, "Symbol count");
  if (puzzle.numSymbols < 1) {
    throw new RangeError("Symbol count must be positive.");
  }
  if (puzzle.numSymbols > SYMBOLS.length) {
    throw new RangeError("Symbol count exceeds the configured symbol palette.");
  }

  requireSafeInteger(puzzle.valueMin, "Minimum symbol value");
  requireSafeInteger(puzzle.valueMax, "Maximum symbol value");
  if (puzzle.valueMin > puzzle.valueMax) {
    throw new RangeError("Minimum symbol value cannot exceed maximum symbol value.");
  }

  if (!Array.isArray(puzzle.symbolValues)) {
    throw new TypeError("Symbol values must be an array.");
  }
  requireDenseArray(puzzle.symbolValues, "Symbol values");
  if (puzzle.symbolValues.length !== puzzle.numSymbols) {
    throw new RangeError("Symbol values must match the symbol count.");
  }
  for (const [index, value] of puzzle.symbolValues.entries()) {
    requireSafeInteger(value, `Symbol value ${index}`);
  }

  if (!Array.isArray(puzzle.grid)) {
    throw new TypeError("Symbol Grid rows must be an array.");
  }
  requireDenseArray(puzzle.grid, "Symbol Grid rows");
  if (puzzle.grid.length === 0) {
    throw new RangeError("Symbol Grid must contain at least one row.");
  }
  const size = puzzle.grid.length;
  for (const [rowIndex, row] of puzzle.grid.entries()) {
    if (!Array.isArray(row)) {
      throw new TypeError(`Symbol Grid row ${rowIndex} must be an array.`);
    }
    requireDenseArray(row, `Symbol Grid row ${rowIndex}`);
    if (row.length !== size) {
      throw new RangeError("Symbol Grid must be square.");
    }
    for (const [columnIndex, symbolIndex] of row.entries()) {
      requireSafeInteger(
        symbolIndex,
        `Symbol index at cell ${rowIndex},${columnIndex}`,
      );
      if (symbolIndex < 0 || symbolIndex >= puzzle.numSymbols) {
        throw new RangeError(
          `Symbol index at cell ${rowIndex},${columnIndex} is outside the palette.`,
        );
      }
    }
  }

  if (!Array.isArray(puzzle.hints)) {
    throw new TypeError("Symbol Grid hints must be an array.");
  }
  requireDenseArray(puzzle.hints, "Symbol Grid hints");
}

function buildHintLookup(
  hints: readonly SymbolGridHint[],
  size: number,
): SymbolGridHintLookup {
  const row: Record<number, number> = {};
  const col: Record<number, number> = {};

  for (const [hintIndex, hint] of hints.entries()) {
    if (hint === null || typeof hint !== "object") {
      throw new TypeError(`Hint ${hintIndex} must be an object.`);
    }
    if (hint.axis !== "row" && hint.axis !== "col") {
      throw new TypeError(`Hint ${hintIndex} has an invalid axis.`);
    }
    requireSafeInteger(hint.index, `Hint ${hintIndex} index`);
    if (hint.index < 0 || hint.index >= size) {
      throw new RangeError(`Hint ${hintIndex} index is outside the grid.`);
    }
    requireSafeInteger(hint.total, `Hint ${hintIndex} total`);

    const axisLookup = hint.axis === "row" ? row : col;
    if (Object.hasOwn(axisLookup, hint.index)) {
      throw new RangeError(`Duplicate ${hint.axis} hint at index ${hint.index}.`);
    }
    axisLookup[hint.index] = hint.total;
  }

  return { row, col };
}

function selectSymbol(symbolIndex: number): SymbolGridRenderSymbol {
  const symbol = SYMBOLS[symbolIndex];
  const color = SYMBOL_CSS_COLORS[symbolIndex];
  if (symbol === undefined || color === undefined) {
    throw new RangeError(`Symbol index ${symbolIndex} is outside the palette.`);
  }
  return { symbolIndex, symbol, color };
}

export function buildSymbolGridPresentation(
  puzzle: SymbolGridPuzzle,
): SymbolGridPresentation {
  validatePuzzle(puzzle);

  const symbols = Array.from({ length: puzzle.numSymbols }, (_, symbolIndex) =>
    selectSymbol(symbolIndex),
  );
  const rows = puzzle.grid.map((row) =>
    row.map((symbolIndex) => symbols[symbolIndex]),
  );
  const answerRows = symbols.map((symbol, symbolIndex) => ({
    ...symbol,
    value: puzzle.symbolValues[symbolIndex],
  }));

  return {
    size: puzzle.grid.length,
    valueRangeLabel: `Values: ${puzzle.valueMin}–${puzzle.valueMax}`,
    symbols,
    rows,
    hintLookup: buildHintLookup(puzzle.hints, puzzle.grid.length),
    answerRows,
  };
}
