import { describe, expect, it } from "vitest";

import { buildKenKenPresentation } from "../../lib/presentation/kenken";
import type { KenKenPuzzle } from "../../lib/puzzles/kenken/types";
import parityFixtures from "../fixtures/parity.json";

function fixturePuzzle(): KenKenPuzzle {
  return parityFixtures.kenKen.presentation.puzzle as unknown as KenKenPuzzle;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
  }
  return value;
}

describe("buildKenKenPresentation", () => {
  it("matches the Python cage-border parity fixture", () => {
    const presentation = buildKenKenPresentation(fixturePuzzle());

    expect(
      presentation.rows.map((row) =>
        row.map(({ edges, classes }) => ({ edges, classes })),
      ),
    ).toEqual(parityFixtures.kenKen.presentation.expectedBorderCells);
  });

  it("puts each cage label on its top-left cell", () => {
    const presentation = buildKenKenPresentation(fixturePuzzle());

    const labels = presentation.rows
      .flat()
      .filter((cell) => cell.label !== null)
      .map(({ row, column, label }) => ({ cell: [row, column], label }));

    expect(labels).toEqual(
      parityFixtures.kenKen.presentation.expectedCageLabels,
    );
  });

  it("gives every cage member the same accessible cage metadata", () => {
    const presentation = buildKenKenPresentation(fixturePuzzle());
    const [firstMember, secondMember] = [
      presentation.rows[0][0],
      presentation.rows[0][1],
    ];

    expect(firstMember).toMatchObject({
      cageNumber: 1,
      cageLabel: "3+",
      label: "3+",
    });
    expect(secondMember).toMatchObject({
      cageNumber: 1,
      cageLabel: "3+",
      label: null,
    });
  });

  it("returns copied answer rows and render metadata", () => {
    const puzzle = deepFreeze(fixturePuzzle());

    const presentation = buildKenKenPresentation(puzzle);

    expect(presentation.answerRows).toEqual(puzzle.solution);
    expect(presentation.answerRows).not.toBe(puzzle.solution);
    expect(presentation.answerRows[0]).not.toBe(puzzle.solution[0]);
    expect(presentation.sizeLabel).toBe("3×3");
    expect(presentation.rows[0][0]).toMatchObject({ row: 0, column: 0 });
  });

  it("does not mutate frozen cage data", () => {
    const puzzle = deepFreeze(fixturePuzzle());
    const cageSnapshot = JSON.stringify(puzzle.cages);

    buildKenKenPresentation(puzzle);

    expect(JSON.stringify(puzzle.cages)).toBe(cageSnapshot);
  });

  it("rejects overlapping cages before deriving borders", () => {
    const puzzle = fixturePuzzle();
    const invalid: KenKenPuzzle = {
      ...puzzle,
      cages: [
        ...puzzle.cages,
        { cells: [[0, 0]], target: 1, operation: "" },
      ],
    };

    expect(() => buildKenKenPresentation(invalid)).toThrow(
      "KenKen cages overlap at cell 0,0.",
    );
  });

  it("rejects cage sets that leave a cell without render metadata", () => {
    const puzzle = fixturePuzzle();
    const invalid: KenKenPuzzle = {
      ...puzzle,
      cages: puzzle.cages.slice(0, -1),
    };

    expect(() => buildKenKenPresentation(invalid)).toThrow(
      "KenKen cages do not cover cell 2,2.",
    );
  });
});
