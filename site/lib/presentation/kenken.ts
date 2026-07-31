import type {
  KenKenCageOperation,
  KenKenPuzzle,
} from "../puzzles/kenken/types";

export type KenKenCageEdge = "top" | "right" | "bottom" | "left";

export type KenKenCageClass = `cage-${KenKenCageEdge}`;

export interface KenKenRenderCell {
  readonly row: number;
  readonly column: number;
  readonly cageNumber: number;
  readonly cageLabel: string;
  readonly edges: readonly KenKenCageEdge[];
  readonly classes: readonly KenKenCageClass[];
  readonly label: string | null;
}

export interface KenKenPresentation {
  readonly size: number;
  readonly sizeLabel: string;
  readonly rows: readonly (readonly KenKenRenderCell[])[];
  readonly answerRows: readonly (readonly number[])[];
}

const EDGE_ORDER = ["top", "right", "bottom", "left"] as const;

const CAGE_OPERATIONS = new Set<KenKenCageOperation>([
  "",
  "+",
  "-",
  "×",
  "÷",
]);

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

function validateSolution(puzzle: KenKenPuzzle) {
  if (!Array.isArray(puzzle.solution)) {
    throw new TypeError("KenKen solution must be an array.");
  }
  requireDenseArray(puzzle.solution, "KenKen solution");
  if (puzzle.solution.length !== puzzle.size) {
    throw new RangeError("KenKen solution must match the puzzle size.");
  }

  for (const [rowIndex, row] of puzzle.solution.entries()) {
    if (!Array.isArray(row)) {
      throw new TypeError(`KenKen solution row ${rowIndex} must be an array.`);
    }
    requireDenseArray(row, `KenKen solution row ${rowIndex}`);
    if (row.length !== puzzle.size) {
      throw new RangeError("KenKen solution must be square.");
    }
    for (const [columnIndex, value] of row.entries()) {
      requireSafeInteger(value, `KenKen answer at cell ${rowIndex},${columnIndex}`);
      if (value < 1 || value > puzzle.size) {
        throw new RangeError(
          `KenKen answer at cell ${rowIndex},${columnIndex} is outside the grid range.`,
        );
      }
    }
  }
}

function buildCageLookups(puzzle: KenKenPuzzle) {
  if (!Array.isArray(puzzle.cages)) {
    throw new TypeError("KenKen cages must be an array.");
  }
  requireDenseArray(puzzle.cages, "KenKen cages");
  if (puzzle.cages.length === 0) {
    throw new RangeError("KenKen puzzle must contain at least one cage.");
  }

  const cellToCage = Array.from(
    { length: puzzle.size * puzzle.size },
    () => -1,
  );
  const labels = new Map<number, string>();
  const cageLabels: string[] = [];

  for (const [cageIndex, cage] of puzzle.cages.entries()) {
    if (cage === null || typeof cage !== "object") {
      throw new TypeError(`KenKen cage ${cageIndex} must be an object.`);
    }
    if (!Array.isArray(cage.cells)) {
      throw new TypeError(`KenKen cage ${cageIndex} cells must be an array.`);
    }
    requireDenseArray(cage.cells, `KenKen cage ${cageIndex} cells`);
    if (cage.cells.length === 0) {
      throw new RangeError(`KenKen cage ${cageIndex} must contain a cell.`);
    }
    requireSafeInteger(cage.target, `KenKen cage ${cageIndex} target`);
    if (typeof cage.operation !== "string" || !CAGE_OPERATIONS.has(cage.operation)) {
      throw new TypeError(`KenKen cage ${cageIndex} has an invalid operation.`);
    }

    let labelOffset = Number.POSITIVE_INFINITY;
    for (const [cellIndex, cell] of cage.cells.entries()) {
      if (!Array.isArray(cell) || cell.length !== 2) {
        throw new TypeError(
          `KenKen cage ${cageIndex} cell ${cellIndex} must be a row-column pair.`,
        );
      }
      requireDenseArray(cell, `KenKen cage ${cageIndex} cell ${cellIndex}`);
      const [row, column] = cell;
      requireSafeInteger(row, `KenKen cage ${cageIndex} cell ${cellIndex} row`);
      requireSafeInteger(
        column,
        `KenKen cage ${cageIndex} cell ${cellIndex} column`,
      );
      if (row < 0 || row >= puzzle.size || column < 0 || column >= puzzle.size) {
        throw new RangeError(
          `KenKen cage ${cageIndex} cell ${cellIndex} is outside the grid.`,
        );
      }

      const offset = row * puzzle.size + column;
      if (cellToCage[offset] !== -1) {
        throw new RangeError(`KenKen cages overlap at cell ${row},${column}.`);
      }
      cellToCage[offset] = cageIndex;
      labelOffset = Math.min(labelOffset, offset);
    }

    const cageLabel = `${cage.target}${cage.operation}`;
    labels.set(labelOffset, cageLabel);
    cageLabels[cageIndex] = cageLabel;
  }

  const missingOffset = cellToCage.indexOf(-1);
  if (missingOffset !== -1) {
    const row = Math.floor(missingOffset / puzzle.size);
    const column = missingOffset % puzzle.size;
    throw new RangeError(`KenKen cages do not cover cell ${row},${column}.`);
  }

  return { cageLabels, cellToCage, labels };
}

function edgeClasses(edges: readonly KenKenCageEdge[]): KenKenCageClass[] {
  return edges.map((edge) => `cage-${edge}` as KenKenCageClass);
}

export function buildKenKenPresentation(
  puzzle: KenKenPuzzle,
): KenKenPresentation {
  if (puzzle === null || typeof puzzle !== "object") {
    throw new TypeError("KenKen puzzle must be an object.");
  }
  requireSafeInteger(puzzle.size, "KenKen puzzle size");
  if (puzzle.size < 1) {
    throw new RangeError("KenKen puzzle size must be positive.");
  }

  validateSolution(puzzle);
  const { cageLabels, cellToCage, labels } = buildCageLookups(puzzle);
  const rows = Array.from({ length: puzzle.size }, (_, row) =>
    Array.from({ length: puzzle.size }, (_, column) => {
      const offset = row * puzzle.size + column;
      const cageIndex = cellToCage[offset];
      const edges = EDGE_ORDER.filter((edge) => {
        if (edge === "top") {
          return row === 0 || cellToCage[offset - puzzle.size] !== cageIndex;
        }
        if (edge === "right") {
          return (
            column === puzzle.size - 1 || cellToCage[offset + 1] !== cageIndex
          );
        }
        if (edge === "bottom") {
          return (
            row === puzzle.size - 1 ||
            cellToCage[offset + puzzle.size] !== cageIndex
          );
        }
        return column === 0 || cellToCage[offset - 1] !== cageIndex;
      });

      return {
        row,
        column,
        cageNumber: cageIndex + 1,
        cageLabel: cageLabels[cageIndex],
        edges,
        classes: edgeClasses(edges),
        label: labels.get(offset) ?? null,
      };
    }),
  );

  return {
    size: puzzle.size,
    sizeLabel: `${puzzle.size}×${puzzle.size}`,
    rows,
    answerRows: puzzle.solution.map((row) => [...row]),
  };
}
