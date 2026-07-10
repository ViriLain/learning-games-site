import type { RandomSource } from "../random";
import type {
  KenKenArithmeticOperation,
  KenKenCage,
  KenKenCell,
} from "./types";

const SUPPORTED_OPERATIONS = new Set<KenKenArithmeticOperation>([
  "+",
  "-",
  "×",
  "÷",
]);

function isArithmeticOperation(
  operation: unknown,
): operation is KenKenArithmeticOperation {
  return (
    typeof operation === "string" &&
    SUPPORTED_OPERATIONS.has(operation as KenKenArithmeticOperation)
  );
}

function requireDenseArray(values: readonly unknown[], label: string) {
  for (let index = 0; index < values.length; index += 1) {
    if (!(index in values)) {
      throw new TypeError(`${label} must be dense.`);
    }
  }
}

function validateSize(size: number) {
  if (!Number.isSafeInteger(size) || size < 2 || size > 9) {
    throw new RangeError("KenKen size must be a safe integer between 2 and 9.");
  }
}

function cellKey([row, column]: KenKenCell) {
  return `${row},${column}`;
}

export function partitionIntoCages(
  size: number,
  maxCageSize: number,
  random: RandomSource,
): readonly (readonly KenKenCell[])[] {
  validateSize(size);
  if (
    !Number.isSafeInteger(maxCageSize) ||
    maxCageSize < 1 ||
    maxCageSize > size * size
  ) {
    throw new RangeError(
      "Maximum cage size must be a safe integer between 1 and size squared.",
    );
  }

  const cells: KenKenCell[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      cells.push([row, column]);
    }
  }

  const assigned = new Set<string>();
  const cages: KenKenCell[][] = [];

  for (const start of random.shuffle(cells)) {
    if (assigned.has(cellKey(start))) {
      continue;
    }

    const targetSize = random.int(1, maxCageSize);
    const cage: KenKenCell[] = [start];
    assigned.add(cellKey(start));

    while (cage.length < targetSize) {
      const neighborByKey = new Map<string, KenKenCell>();
      for (const [row, column] of cage) {
        for (const neighbor of [
          [row - 1, column],
          [row + 1, column],
          [row, column - 1],
          [row, column + 1],
        ] as const) {
          const [nextRow, nextColumn] = neighbor;
          const key = cellKey(neighbor);
          if (
            nextRow >= 0 &&
            nextRow < size &&
            nextColumn >= 0 &&
            nextColumn < size &&
            !assigned.has(key)
          ) {
            neighborByKey.set(key, neighbor);
          }
        }
      }

      const neighbors = [...neighborByKey.values()];
      if (neighbors.length === 0) {
        break;
      }

      const chosen = neighbors[random.int(0, neighbors.length - 1)];
      cage.push(chosen);
      assigned.add(cellKey(chosen));
    }

    cages.push(cage);
  }

  return cages;
}

export function tryOperation(
  operation: KenKenArithmeticOperation,
  values: readonly number[],
): number | null {
  if (!isArithmeticOperation(operation)) {
    throw new TypeError("KenKen operation must be one of +, -, ×, or ÷.");
  }
  if (!Array.isArray(values)) {
    throw new TypeError("KenKen operation values must be an array.");
  }
  if (values.length === 0) {
    throw new RangeError("KenKen operation values cannot be empty.");
  }
  requireDenseArray(values, "KenKen operation values");
  for (const value of values) {
    if (typeof value !== "number") {
      throw new TypeError("KenKen operation values must be numbers.");
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new RangeError(
        "KenKen operation values must be positive safe integers.",
      );
    }
  }

  switch (operation) {
    case "+": {
      let sum = 0;
      for (const value of values) {
        if (value > Number.MAX_SAFE_INTEGER - sum) {
          return null;
        }
        sum += value;
      }
      return sum;
    }
    case "×": {
      let product = 1;
      for (const value of values) {
        if (product > Number.MAX_SAFE_INTEGER / value) {
          return null;
        }
        product *= value;
      }
      return product;
    }
    case "-":
      return values.length === 2 ? Math.abs(values[0] - values[1]) : null;
    case "÷": {
      if (values.length !== 2) {
        return null;
      }
      const larger = Math.max(values[0], values[1]);
      const smaller = Math.min(values[0], values[1]);
      return smaller !== 0 && larger % smaller === 0 ? larger / smaller : null;
    }
  }
}

export function checkCageConstraint(
  operation: KenKenArithmeticOperation,
  target: number,
  values: readonly number[],
): boolean {
  return tryOperation(operation, values) === target;
}

export function assignCageOperations(
  grid: readonly (readonly number[])[],
  cageCells: readonly KenKenCell[],
  allowedOperations: readonly KenKenArithmeticOperation[],
  random: RandomSource,
): KenKenCage {
  if (!Array.isArray(grid)) {
    throw new TypeError("KenKen solution grid must be an array.");
  }
  const rowCount = grid.length;
  if (rowCount === 0) {
    throw new RangeError("KenKen value grid cannot be empty.");
  }
  requireDenseArray(grid, "KenKen solution grid");
  const firstRow = grid[0];
  if (!Array.isArray(firstRow)) {
    throw new TypeError("KenKen solution grid row 0 must be an array.");
  }
  const columnCount = firstRow.length;
  if (columnCount === 0) {
    throw new RangeError("KenKen value grid rows cannot be empty.");
  }
  for (const [rowIndex, row] of grid.entries()) {
    if (!Array.isArray(row)) {
      throw new TypeError(`KenKen solution grid row ${rowIndex} must be an array.`);
    }
    if (row.length !== columnCount) {
      throw new RangeError("KenKen value grid must be rectangular.");
    }
    requireDenseArray(row, `KenKen solution grid row ${rowIndex}`);
    for (const value of row) {
      if (typeof value !== "number") {
        throw new TypeError("KenKen solution grid values must be numbers.");
      }
      if (!Number.isSafeInteger(value) || value < 1) {
        throw new RangeError(
          "KenKen value grid values must be positive safe integers.",
        );
      }
    }
  }

  if (!Array.isArray(cageCells)) {
    throw new TypeError("KenKen cage cells must be an array.");
  }
  if (cageCells.length === 0) {
    throw new RangeError("KenKen cage cells cannot be empty.");
  }
  requireDenseArray(cageCells, "KenKen cage cells");
  const seenCells = new Set<string>();
  const cells = cageCells.map((cell, cellIndex) => {
    if (!Array.isArray(cell) || cell.length !== 2) {
      throw new TypeError(
        `KenKen cage cell ${cellIndex} must be a row-column pair.`,
      );
    }
    requireDenseArray(cell, `KenKen cage cell ${cellIndex}`);
    const [row, column] = cell;
    if (typeof row !== "number" || typeof column !== "number") {
      throw new TypeError("KenKen cage cell coordinates must be numbers.");
    }
    if (!Number.isSafeInteger(row) || !Number.isSafeInteger(column)) {
      throw new RangeError("KenKen cage cell coordinates must be safe integers.");
    }
    if (
      row < 0 ||
      row >= rowCount ||
      column < 0 ||
      column >= columnCount
    ) {
      throw new RangeError("KenKen cage cell is outside the solution grid.");
    }
    const key = `${row},${column}`;
    if (seenCells.has(key)) {
      throw new RangeError("KenKen cage cells must be unique.");
    }
    seenCells.add(key);
    return [row, column] as const;
  });

  if (!Array.isArray(allowedOperations)) {
    throw new TypeError("Allowed KenKen operations must be an array.");
  }
  if (allowedOperations.length === 0) {
    throw new RangeError("Allowed KenKen operations cannot be empty.");
  }
  requireDenseArray(allowedOperations, "Allowed KenKen operations");
  const validatedOperations = allowedOperations.map((operation) => {
    if (!isArithmeticOperation(operation)) {
      throw new TypeError("Allowed KenKen operations contain an invalid value.");
    }
    return operation;
  });

  const values = cells.map(([row, column]) => grid[row][column]);

  if (cells.length === 1) {
    return { cells, target: values[0], operation: "" };
  }

  const eligibleOperations =
    cells.length > 2
      ? validatedOperations.filter(
          (operation): operation is "+" | "×" =>
            operation === "+" || operation === "×",
        )
      : validatedOperations;
  const operations =
    eligibleOperations.length > 1
      ? random.shuffle(eligibleOperations)
      : eligibleOperations;

  for (const operation of operations) {
    const target = tryOperation(operation, values);
    if (target !== null) {
      return { cells, target, operation };
    }
  }

  const fallbackTarget = tryOperation("+", values);
  if (fallbackTarget === null) {
    throw new RangeError("KenKen addition fallback exceeded safe integer range.");
  }

  return { cells, target: fallbackTarget, operation: "+" };
}
