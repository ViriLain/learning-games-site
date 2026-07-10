export interface BenchmarkChecks {
  readonly p95: boolean;
  readonly max: boolean;
  readonly generation: boolean;
}

export function summarizeBenchmarkChecks(
  checks: readonly BenchmarkChecks[],
) {
  const computeBudgetPassed = checks.every(
    (result) => result.p95 && result.max,
  );
  const generationPassed = checks.every((result) => result.generation);

  return {
    computeBudgetPassed,
    generationPassed,
    benchmarkPassed: computeBudgetPassed && generationPassed,
  };
}
