const PIVOT_EPSILON = 1e-10;

/**
 * Computes rank for dense, small-integer Symbol Grid coefficient matrices.
 * This domain helper intentionally uses a fixed absolute 1e-10 pivot tolerance.
 */
export function matrixRank(
  matrix: readonly (readonly number[])[],
): number {
  if (!Array.isArray(matrix)) {
    throw new TypeError("Matrix must be an array of rows.");
  }

  if (matrix.length === 0) {
    return 0;
  }

  for (const row of matrix) {
    if (!Array.isArray(row)) {
      throw new TypeError("Matrix rows must be arrays.");
    }
  }

  const columnCount = matrix[0].length;
  for (const row of matrix) {
    if (row.length !== columnCount) {
      throw new RangeError("Matrix rows must all have the same length.");
    }
  }

  const workingMatrix = matrix.map((row) =>
    Array.from(row, (entry: unknown) => {
      if (typeof entry !== "number" || !Number.isFinite(entry)) {
        throw new TypeError("Matrix entries must be finite numbers.");
      }

      return entry;
    }),
  );

  if (columnCount === 0) {
    return 0;
  }

  let pivotCount = 0;

  for (
    let column = 0;
    column < columnCount && pivotCount < workingMatrix.length;
    column += 1
  ) {
    let pivotRow = pivotCount;
    let pivotMagnitude = Math.abs(workingMatrix[pivotRow][column]);

    for (let row = pivotCount + 1; row < workingMatrix.length; row += 1) {
      const candidateMagnitude = Math.abs(workingMatrix[row][column]);
      if (candidateMagnitude > pivotMagnitude) {
        pivotRow = row;
        pivotMagnitude = candidateMagnitude;
      }
    }

    if (pivotMagnitude <= PIVOT_EPSILON) {
      continue;
    }

    if (pivotRow !== pivotCount) {
      [workingMatrix[pivotCount], workingMatrix[pivotRow]] = [
        workingMatrix[pivotRow],
        workingMatrix[pivotCount],
      ];
    }

    const pivotValue = workingMatrix[pivotCount][column];
    for (let row = pivotCount + 1; row < workingMatrix.length; row += 1) {
      const factor = workingMatrix[row][column] / pivotValue;
      workingMatrix[row][column] = 0;

      for (
        let trailingColumn = column + 1;
        trailingColumn < columnCount;
        trailingColumn += 1
      ) {
        workingMatrix[row][trailingColumn] -=
          factor * workingMatrix[pivotCount][trailingColumn];
      }
    }

    pivotCount += 1;
  }

  return pivotCount;
}
