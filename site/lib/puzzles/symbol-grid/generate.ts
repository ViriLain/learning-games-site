import type { RandomSource } from "../random";
import { matrixRank } from "./matrix-rank";
import type {
  SymbolGridGenerationResult,
  SymbolGridGenerationSettings,
  SymbolGridHint,
} from "./types";

export function buildCoefficientMatrix(
  grid: readonly (readonly number[])[],
  numSymbols: number,
): number[][] {
  const gridSize = grid.length;
  const matrix = Array.from({ length: 2 * gridSize }, () =>
    Array.from({ length: numSymbols }, () => 0),
  );

  for (let row = 0; row < gridSize; row += 1) {
    for (let column = 0; column < gridSize; column += 1) {
      const symbol = grid[row][column];
      matrix[row][symbol] += 1;
      matrix[gridSize + column][symbol] += 1;
    }
  }

  return matrix;
}

export function assignSymbolValues(
  settings: SymbolGridGenerationSettings,
  random: RandomSource,
): number[] {
  const valuePool = Array.from(
    { length: settings.valueMax - settings.valueMin + 1 },
    (_, index) => settings.valueMin + index,
  );

  if (settings.distinctValues) {
    return random
      .shuffle(valuePool)
      .slice(0, settings.numSymbols)
      .sort((left, right) => left - right);
  }

  const values = Array.from({ length: settings.numSymbols }, () =>
    random.int(settings.valueMin, settings.valueMax),
  );

  if (new Set(values).size < 2) {
    const repeatedValue = values[0];
    const rangeSize = valuePool.length;
    const offset = random.int(1, rangeSize - 1);
    const replacement =
      settings.valueMin +
      ((repeatedValue - settings.valueMin + offset) % rangeSize);
    values[random.int(0, values.length - 1)] = replacement;
  }

  return values;
}

export function generateCandidateGrid(
  settings: SymbolGridGenerationSettings,
  random: RandomSource,
): number[][] {
  const cellCount = settings.gridSize * settings.gridSize;
  const cells = Array.from(
    { length: settings.numSymbols },
    (_, symbol) => symbol,
  );

  while (cells.length < cellCount) {
    cells.push(random.int(0, settings.numSymbols - 1));
  }

  const shuffledCells = random.shuffle(cells);
  return Array.from({ length: settings.gridSize }, (_, row) =>
    shuffledCells.slice(
      row * settings.gridSize,
      (row + 1) * settings.gridSize,
    ),
  );
}

function roundHalfToEven(value: number): number {
  const integerPart = Math.floor(value);
  const fractionalPart = value - integerPart;

  if (fractionalPart < 0.5) {
    return integerPart;
  }
  if (fractionalPart > 0.5) {
    return integerPart + 1;
  }

  return integerPart % 2 === 0 ? integerPart : integerPart + 1;
}

export function selectHints(
  grid: readonly (readonly number[])[],
  symbolValues: readonly number[],
  numSymbols: number,
  hintFraction: number,
  random: RandomSource,
): SymbolGridHint[] {
  const gridSize = grid.length;
  const coefficientMatrix = buildCoefficientMatrix(grid, numSymbols);
  const allHints: SymbolGridHint[] = [];

  for (let row = 0; row < gridSize; row += 1) {
    const total = grid[row].reduce(
      (sum, symbol) => sum + symbolValues[symbol],
      0,
    );
    allHints.push({ axis: "row", index: row, total });
  }

  for (let column = 0; column < gridSize; column += 1) {
    let total = 0;
    for (let row = 0; row < gridSize; row += 1) {
      total += symbolValues[grid[row][column]];
    }
    allHints.push({ axis: "col", index: column, total });
  }

  if (hintFraction >= 1) {
    return allHints;
  }

  const totalEquationCount = allHints.length;
  const targetCount = Math.min(
    totalEquationCount,
    hintFraction <= 0
      ? numSymbols
      : Math.max(
          numSymbols,
          roundHalfToEven(hintFraction * totalEquationCount),
        ),
  );
  const shuffledIndices = random.shuffle(
    Array.from({ length: totalEquationCount }, (_, index) => index),
  );
  const selectedIndices: number[] = [];

  for (const index of shuffledIndices) {
    const candidateRows = [...selectedIndices, index].map(
      (selectedIndex) => coefficientMatrix[selectedIndex],
    );

    if (matrixRank(candidateRows) > selectedIndices.length) {
      selectedIndices.push(index);
      if (selectedIndices.length === numSymbols) {
        break;
      }
    }
  }

  const selectedRows = selectedIndices.map(
    (index) => coefficientMatrix[index],
  );
  if (matrixRank(selectedRows) < numSymbols) {
    throw new Error("Could not find a solvable Symbol Grid hint subset.");
  }

  const selectedSet = new Set(selectedIndices);
  const remainingIndices = random.shuffle(
    shuffledIndices.filter((index) => !selectedSet.has(index)),
  );

  for (const index of remainingIndices) {
    if (selectedIndices.length >= targetCount) {
      break;
    }
    selectedIndices.push(index);
  }

  return selectedIndices
    .sort((left, right) => left - right)
    .map((index) => allHints[index]);
}

export function generateSymbolGrid(
  settings: SymbolGridGenerationSettings,
  random: RandomSource,
  maxRetries = 100,
): SymbolGridGenerationResult {
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) {
    throw new RangeError("maxRetries must be a non-negative safe integer.");
  }

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const symbolValues = assignSymbolValues(settings, random);
    const grid = generateCandidateGrid(settings, random);
    const coefficientMatrix = buildCoefficientMatrix(grid, settings.numSymbols);

    if (matrixRank(coefficientMatrix) < settings.numSymbols) {
      continue;
    }

    return {
      ok: true,
      value: {
        grid,
        symbolValues,
        hints: selectHints(
          grid,
          symbolValues,
          settings.numSymbols,
          settings.hintFraction,
          random,
        ),
        numSymbols: settings.numSymbols,
        valueMin: settings.valueMin,
        valueMax: settings.valueMax,
      },
    };
  }

  return {
    ok: false,
    error: {
      code: "retry_exhausted",
      attempts: maxRetries,
      message: `Failed to generate a solvable Symbol Grid after ${maxRetries} attempts.`,
    },
  };
}
