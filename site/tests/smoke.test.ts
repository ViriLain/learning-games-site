import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import GolfPage from "../app/golf/page";
import parityFixtures from "./fixtures/parity.json";

describe("parity fixture harness", () => {
  it("loads the versioned fixture categories", () => {
    expect(parityFixtures.schemaVersion).toBe(1);
    expect(parityFixtures.matrixRankCases.map(({ id }) => id)).toEqual([
      "rectangular-rank-two",
      "duplicate-rows",
      "full-column-rank",
    ]);
    expect(parityFixtures.symbolGrid.expectedAnswerRows).toHaveLength(3);
    expect(
      parityFixtures.kenKen.arithmeticTargetCases.map(({ id }) => id),
    ).toEqual([
      "addition",
      "subtraction",
      "multiplication",
      "division",
      "non-divisible-division",
      "invalid-subtraction-arity",
    ]);
    expect(parityFixtures.kenKen.assignmentCases.map(({ id }) => id)).toEqual([
      "single-cell",
      "fallback-to-addition",
      "forced-subtraction",
      "forced-multiplication",
      "forced-division",
      "multi-cell-filters-binary-operations",
    ]);
    expect(parityFixtures.kenKen.solverCases.map(({ id }) => id)).toEqual([
      "unique",
      "ambiguous",
      "mixed-operations-unique",
    ]);
    expect(parityFixtures.kenKen.presentation.expectedBorderCells).toHaveLength(
      3,
    );
  });
});

describe("route smoke tests", () => {
  it("renders the Golf route initial page shell and form", () => {
    const html = renderToStaticMarkup(createElement(GolfPage));

    expect(html).toContain("Make a Golf course");
    expect(html).toContain('class="generator-form"');
    expect(html).toContain('href="/"');
  });
});
