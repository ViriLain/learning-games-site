import { checkCageConstraint } from "./cages";
import type {
  KenKenArithmeticOperation,
  KenKenCage,
  KenKenCell,
  KenKenPuzzle,
} from "./types";

const ARITHMETIC_OPERATIONS = new Set<KenKenArithmeticOperation>([
  "+",
  "-",
  "×",
  "÷",
]);

export class KenKenSearchBudgetExhausted extends Error {
  readonly maxNodes: number;
  readonly visitedNodes: number;

  constructor(maxNodes: number, visitedNodes: number) {
    super(
      `KenKen search exhausted its ${maxNodes}-node budget after visiting ${visitedNodes} nodes.`,
    );
    this.name = "KenKenSearchBudgetExhausted";
    this.maxNodes = maxNodes;
    this.visitedNodes = visitedNodes;
  }
}

function isArithmeticOperation(
  operation: string,
): operation is KenKenArithmeticOperation {
  return ARITHMETIC_OPERATIONS.has(operation as KenKenArithmeticOperation);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function cellKey([row, column]: KenKenCell) {
  return `${row},${column}`;
}

function validateCageTarget(cage: KenKenCage, size: number, cageIndex: number) {
  if (typeof cage.target !== "number") {
    throw new TypeError(`Cage ${cageIndex} target must be a number.`);
  }
  if (!Number.isSafeInteger(cage.target)) {
    throw new RangeError(`Cage ${cageIndex} target must be a safe integer.`);
  }

  const cellCount = cage.cells.length;
  let minimum: number;
  let maximum: number;

  switch (cage.operation) {
    case "":
      minimum = 1;
      maximum = size;
      break;
    case "+":
      minimum = cellCount;
      maximum = cellCount * size;
      break;
    case "×":
      minimum = 1;
      maximum = Number.MAX_SAFE_INTEGER;
      break;
    case "-":
      minimum = 0;
      maximum = size - 1;
      break;
    case "÷":
      minimum = 1;
      maximum = size;
      break;
  }

  if (cage.target < minimum || cage.target > maximum) {
    throw new RangeError(
      `Cage ${cageIndex} target is outside the valid range for its operation.`,
    );
  }
}

function validateCageArity(cage: KenKenCage, cageIndex: number) {
  const cellCount = cage.cells.length;
  const valid =
    (cage.operation === "" && cellCount === 1) ||
    ((cage.operation === "-" || cage.operation === "÷") &&
      cellCount === 2) ||
    ((cage.operation === "+" || cage.operation === "×") && cellCount >= 2);

  if (!valid) {
    throw new RangeError(
      `Cage ${cageIndex} has invalid arity for operation ${cage.operation || "single"}.`,
    );
  }
}

function validateConnected(cells: readonly KenKenCell[], cageIndex: number) {
  const remaining = new Set(cells.map(cellKey));
  const pending = [cells[0]];
  remaining.delete(cellKey(cells[0]));

  while (pending.length > 0) {
    const [row, column] = pending.pop()!;
    for (const neighbor of [
      [row - 1, column],
      [row + 1, column],
      [row, column - 1],
      [row, column + 1],
    ] as const) {
      if (remaining.delete(cellKey(neighbor))) {
        pending.push(neighbor);
      }
    }
  }

  if (remaining.size > 0) {
    throw new RangeError(`Cage ${cageIndex} must be orthogonally connected.`);
  }
}

function validatePuzzle(puzzle: KenKenPuzzle): readonly KenKenCage[] {
  if (!isRecord(puzzle)) {
    throw new TypeError("KenKen puzzle must be an object.");
  }
  if (
    typeof puzzle.size !== "number" ||
    !Number.isSafeInteger(puzzle.size) ||
    puzzle.size < 2 ||
    puzzle.size > 9
  ) {
    throw new RangeError(
      "KenKen puzzle size must be a safe integer between 2 and 9.",
    );
  }
  if (!Array.isArray(puzzle.cages)) {
    throw new TypeError("KenKen puzzle cages must be an array.");
  }

  const cellToCage: (KenKenCage | undefined)[] = Array(
    puzzle.size * puzzle.size,
  ).fill(undefined);

  for (const [cageIndex, cage] of puzzle.cages.entries()) {
    if (!isRecord(cage)) {
      throw new TypeError(`Cage ${cageIndex} must be an object.`);
    }
    if (!Array.isArray(cage.cells)) {
      throw new TypeError(`Cage ${cageIndex} cells must be an array.`);
    }
    if (cage.cells.length === 0) {
      throw new RangeError(`Cage ${cageIndex} must contain at least one cell.`);
    }
    if (typeof cage.operation !== "string") {
      throw new TypeError(`Cage ${cageIndex} operation must be a string.`);
    }
    if (cage.operation !== "" && !isArithmeticOperation(cage.operation)) {
      throw new TypeError(`Cage ${cageIndex} has an invalid operation.`);
    }

    const typedCage = cage as unknown as KenKenCage;
    validateCageArity(typedCage, cageIndex);
    validateCageTarget(typedCage, puzzle.size, cageIndex);

    const typedCells: KenKenCell[] = [];
    for (const [cellIndex, cell] of cage.cells.entries()) {
      if (!Array.isArray(cell) || cell.length !== 2) {
        throw new TypeError(
          `Cage ${cageIndex} cell ${cellIndex} must be a row-column pair.`,
        );
      }
      const [row, column] = cell;
      if (
        typeof row !== "number" ||
        typeof column !== "number" ||
        !Number.isSafeInteger(row) ||
        !Number.isSafeInteger(column)
      ) {
        throw new TypeError(
          `Cage ${cageIndex} cell ${cellIndex} coordinates must be safe integers.`,
        );
      }
      if (
        row < 0 ||
        row >= puzzle.size ||
        column < 0 ||
        column >= puzzle.size
      ) {
        throw new RangeError(
          `Cage ${cageIndex} cell ${cellIndex} is outside the puzzle grid.`,
        );
      }

      const offset = row * puzzle.size + column;
      if (cellToCage[offset] !== undefined) {
        throw new RangeError(`Puzzle cages overlap at cell ${row},${column}.`);
      }
      cellToCage[offset] = typedCage;
      typedCells.push([row, column]);
    }

    validateConnected(typedCells, cageIndex);
  }

  const missingOffset = cellToCage.findIndex((cage) => cage === undefined);
  if (missingOffset !== -1) {
    const row = Math.floor(missingOffset / puzzle.size);
    const column = missingOffset % puzzle.size;
    throw new RangeError(`Puzzle cages do not cover cell ${row},${column}.`);
  }

  return cellToCage as readonly KenKenCage[];
}

function cageIsPossible(
  cage: KenKenCage,
  grid: readonly (readonly number[])[],
  size: number,
): boolean {
  const values = cage.cells.map(([row, column]) => grid[row][column]);
  const filled = values.filter((value) => value !== 0);
  const unfilledCount = values.length - filled.length;
  const operation = cage.operation;

  if (unfilledCount === 0) {
    if (operation === "") {
      return values[0] === cage.target;
    }
    return checkCageConstraint(operation, cage.target, values);
  }

  switch (operation) {
    case "":
      return true;
    case "+": {
      const remaining = cage.target - filled.reduce((sum, value) => sum + value, 0);
      return remaining >= unfilledCount && remaining <= unfilledCount * size;
    }
    case "×": {
      const product = filled.reduce((result, value) => result * value, 1);
      if (product === 0 || cage.target % product !== 0) {
        return false;
      }
      const remainingFactor = cage.target / product;
      return remainingFactor >= 1 && remainingFactor <= size ** unfilledCount;
    }
    case "-":
    case "÷":
      if (filled.length === 0) {
        return true;
      }
      return Array.from({ length: size }, (_, index) => index + 1).some(
        (candidate) =>
          checkCageConstraint(operation, cage.target, [filled[0], candidate]),
      );
  }
}

export function solveKenKen(
  puzzle: KenKenPuzzle,
  maxSolutions = 2,
  maxNodes = 250_000,
): number[][][] {
  if (!Number.isSafeInteger(maxSolutions) || maxSolutions < 0) {
    throw new RangeError("maxSolutions must be a nonnegative safe integer.");
  }
  if (!Number.isSafeInteger(maxNodes) || maxNodes <= 0) {
    throw new RangeError("maxNodes must be a positive safe integer.");
  }

  const cellToCage = validatePuzzle(puzzle);
  if (maxSolutions === 0) {
    return [];
  }

  const grid = Array.from({ length: puzzle.size }, () =>
    Array<number>(puzzle.size).fill(0),
  );
  const solutions: number[][][] = [];
  let visitedNodes = 0;

  const search = (offset: number): void => {
    if (visitedNodes >= maxNodes) {
      throw new KenKenSearchBudgetExhausted(maxNodes, visitedNodes);
    }
    visitedNodes += 1;

    if (solutions.length >= maxSolutions) {
      return;
    }
    if (offset === puzzle.size * puzzle.size) {
      solutions.push(grid.map((row) => [...row]));
      return;
    }

    const row = Math.floor(offset / puzzle.size);
    const column = offset % puzzle.size;
    const usedInRow = new Set(grid[row]);
    const usedInColumn = new Set(grid.map((candidateRow) => candidateRow[column]));

    for (let value = 1; value <= puzzle.size; value += 1) {
      if (usedInRow.has(value) || usedInColumn.has(value)) {
        continue;
      }

      grid[row][column] = value;
      const cage = cellToCage[offset];
      if (cageIsPossible(cage, grid, puzzle.size)) {
        search(offset + 1);
      }
      grid[row][column] = 0;

      if (solutions.length >= maxSolutions) {
        return;
      }
    }
  };

  search(0);
  return solutions;
}
