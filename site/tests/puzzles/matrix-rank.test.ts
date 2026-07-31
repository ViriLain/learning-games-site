import { describe, expect, it } from "vitest";

import { matrixRank } from "../../lib/puzzles/symbol-grid/matrix-rank";
import parityFixtures from "../fixtures/parity.json";

describe("matrixRank", () => {
  it.each([
    { matrix: [], expectedRank: 0 },
    { matrix: [[], []], expectedRank: 0 },
    {
      matrix: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      expectedRank: 0,
    },
  ])("returns rank zero for $matrix", ({ matrix, expectedRank }) => {
    expect(matrixRank(matrix)).toBe(expectedRank);
  });

  it("computes the rank of a rectangular matrix", () => {
    expect(
      matrixRank([
        [1, 2, 3],
        [4, 5, 6],
      ]),
    ).toBe(2);
  });

  it("skips an entirely zero leading column", () => {
    expect(
      matrixRank([
        [0, 1, 0],
        [0, 0, 1],
      ]),
    ).toBe(2);
  });

  it("does not count duplicate or linearly dependent rows", () => {
    expect(
      matrixRank([
        [1, 2],
        [1, 2],
        [2, 4],
      ]),
    ).toBe(1);
  });

  it("computes full rank when every row and column is independent", () => {
    expect(
      matrixRank([
        [2, 1, 0],
        [0, 3, 1],
        [1, 0, 4],
      ]),
    ).toBe(3);
  });

  it("uses partial pivoting when the leading candidate is nearly zero", () => {
    expect(
      matrixRank([
        [1e-12, 1],
        [1, 1],
      ]),
    ).toBe(2);
  });

  it("treats pivots at or below the fixed 1e-10 epsilon as zero", () => {
    expect(matrixRank([[1e-10]])).toBe(0);
    expect(matrixRank([[1e-11]])).toBe(0);
    expect(matrixRank([[1e-9]])).toBe(1);
  });

  it.each([
    { label: "below", delta: 1e-11, expectedRank: 1 },
    { label: "above", delta: 1e-9, expectedRank: 2 },
  ])(
    "classifies a near-dependent residual pivot $label epsilon",
    ({ delta, expectedRank }) => {
      expect(
        matrixRank([
          [1, 1],
          [1, 1 + delta],
        ]),
      ).toBe(expectedRank);
    },
  );

  it("handles the maximum 16x12 dense coefficient-matrix shape", () => {
    const matrix = Array.from({ length: 16 }, (_, row) =>
      Array.from({ length: 12 }, (_, column) => {
        const offset = (column - (row % 12) + 12) % 12;
        return offset === 0 ? 5 : Number(offset <= 3);
      }),
    );

    expect(matrix).toHaveLength(16);
    expect(matrix.every((row) => row.length === 12)).toBe(true);
    expect(matrix.every((row) => row.reduce((sum, value) => sum + value) === 8)).toBe(
      true,
    );
    expect(matrixRank(matrix)).toBe(12);
  });

  it("does not mutate the input matrix", () => {
    const matrix = Object.freeze([
      Object.freeze([0, 2, 1]),
      Object.freeze([3, 4, 5]),
    ]);
    const snapshot = matrix.map((row) => [...row]);

    expect(matrixRank(matrix)).toBe(2);
    expect(matrix).toEqual(snapshot);
  });

  it.each([
    { matrix: [[1, 2], [3]] },
    { matrix: [[], [1]] },
  ])("rejects ragged rows: $matrix", ({ matrix }) => {
    expect(() => matrixRank(matrix)).toThrow(
      new RangeError("Matrix rows must all have the same length."),
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects the non-finite entry %s",
    (entry) => {
      expect(() => matrixRank([[entry]])).toThrow(
        new TypeError("Matrix entries must be finite numbers."),
      );
    },
  );

  it("rejects non-numeric entries received at runtime", () => {
    const matrix = [["1"]] as unknown as readonly (readonly number[])[];

    expect(() => matrixRank(matrix)).toThrow(
      new TypeError("Matrix entries must be finite numbers."),
    );
  });

  it("rejects a sparse row hole as a non-numeric entry", () => {
    const sparseRow = Array<number>(1);

    expect(() => matrixRank([sparseRow])).toThrow(
      new TypeError("Matrix entries must be finite numbers."),
    );
  });

  it.each(parityFixtures.matrixRankCases)(
    "matches the $id parity fixture",
    ({ matrix, expectedRank }) => {
      expect(matrixRank(matrix)).toBe(expectedRank);
    },
  );
});
