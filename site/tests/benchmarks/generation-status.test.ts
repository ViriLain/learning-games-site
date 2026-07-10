import { describe, expect, it } from "vitest";

import { summarizeBenchmarkChecks } from "../../benchmarks/generation/status";

describe("generation benchmark status", () => {
  it("fails when a timing threshold fails even if every puzzle generates", () => {
    expect(
      summarizeBenchmarkChecks([
        { p95: false, max: true, generation: true },
        { p95: true, max: true, generation: true },
      ]),
    ).toEqual({
      computeBudgetPassed: false,
      generationPassed: true,
      benchmarkPassed: false,
    });
  });

  it("fails when generation fails even if every timing threshold passes", () => {
    expect(
      summarizeBenchmarkChecks([
        { p95: true, max: true, generation: true },
        { p95: true, max: true, generation: false },
      ]),
    ).toEqual({
      computeBudgetPassed: true,
      generationPassed: false,
      benchmarkPassed: false,
    });
  });

  it("passes only when timing and generation checks all pass", () => {
    expect(
      summarizeBenchmarkChecks([
        { p95: true, max: true, generation: true },
        { p95: true, max: true, generation: true },
      ]),
    ).toEqual({
      computeBudgetPassed: true,
      generationPassed: true,
      benchmarkPassed: true,
    });
  });
});
