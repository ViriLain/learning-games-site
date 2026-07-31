import { describe, expect, it } from "vitest";

import {
  CALIBRATION_MAX_SLOWDOWN,
  CALIBRATION_REFERENCE_MS,
  deriveGolfBenchmarkSampleIdentity,
  describeEngineCalibration,
  GOLF_BENCHMARK_WORKLOADS,
  golfBenchmarkThresholds,
  runCalibrationSpin,
  summarizeBenchmarkChecks,
} from "../../benchmarks/generation/status";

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

  it("covers each one-hole par and the nine-hole worst case", () => {
    expect(
      GOLF_BENCHMARK_WORKLOADS.map(({ identity }) => ({
        par: identity.par,
        holeCount: identity.holeCount,
      })),
    ).toEqual([
      { par: 3, holeCount: 1 },
      { par: 4, holeCount: 1 },
      { par: 5, holeCount: 1 },
      { par: 5, holeCount: 9 },
    ]);

    for (const { identity } of GOLF_BENCHMARK_WORKLOADS) {
      expect(identity).toEqual({
        generatorVersion: 2,
        par: identity.par,
        holeCount: identity.holeCount,
        seed: `benchmark-golf-par-${identity.par}-holes-${identity.holeCount}`,
        courseCode: `g2-p${identity.par}-h${identity.holeCount}:benchmark-golf-par-${identity.par}-holes-${identity.holeCount}`,
      });
    }
  });

  it("enforces separate one-hole and nine-hole Golf timing budgets", () => {
    expect(golfBenchmarkThresholds(1)).toEqual({
      p95: 150,
      max: 400,
    });
    expect(golfBenchmarkThresholds(9)).toEqual({
      p95: 500,
      max: 1_500,
    });
  });

  it("derives distinct deterministic complete identities for Golf samples", () => {
    const baseIdentity = GOLF_BENCHMARK_WORKLOADS[1].identity;
    const first = deriveGolfBenchmarkSampleIdentity(baseIdentity, 0x12);
    const second = deriveGolfBenchmarkSampleIdentity(baseIdentity, 0x13);

    expect(first).toEqual({
      generatorVersion: 2,
      par: 4,
      holeCount: 1,
      seed: "benchmark-golf-par-4-holes-1-sample-00000012",
      courseCode:
        "g2-p4-h1:benchmark-golf-par-4-holes-1-sample-00000012",
    });
    expect(second).toEqual({
      generatorVersion: 2,
      par: 4,
      holeCount: 1,
      seed: "benchmark-golf-par-4-holes-1-sample-00000013",
      courseCode:
        "g2-p4-h1:benchmark-golf-par-4-holes-1-sample-00000013",
    });
    expect(
      deriveGolfBenchmarkSampleIdentity(baseIdentity, 0x12),
    ).toEqual(first);
    expect(second).not.toEqual(first);
  });

  it("preserves an explicit g1 identity when deriving a compatibility sample", () => {
    const legacyIdentity = {
      generatorVersion: 1,
      par: 4,
      holeCount: 1,
      seed: "benchmark-golf-g1-compatibility",
      courseCode: "g1-p4-h1:benchmark-golf-g1-compatibility",
    } as const;

    expect(deriveGolfBenchmarkSampleIdentity(legacyIdentity, 0x12)).toEqual({
      ...legacyIdentity,
      seed: "benchmark-golf-g1-compatibility-sample-00000012",
      courseCode:
        "g1-p4-h1:benchmark-golf-g1-compatibility-sample-00000012",
    });
  });

  describe("engine calibration", () => {
    it("computes a deterministic result so a slow run cannot be a slow workload", () => {
      // Same input, same output: the probe measures the engine, not the data.
      expect(runCalibrationSpin(1_000)).toBe(runCalibrationSpin(1_000));
      expect(runCalibrationSpin(1_000)).not.toBe(runCalibrationSpin(2_000));
    });

    it("treats a release-speed engine as meaningful", () => {
      expect(describeEngineCalibration(CALIBRATION_REFERENCE_MS)).toEqual({
        elapsedMs: CALIBRATION_REFERENCE_MS,
        slowdown: 1,
        timingsAreMeaningful: true,
      });
      expect(
        describeEngineCalibration(
          CALIBRATION_REFERENCE_MS * CALIBRATION_MAX_SLOWDOWN,
        ).timingsAreMeaningful,
      ).toBe(true);
    });

    it("rejects timings from an engine slower than the allowed factor", () => {
      // An instrumented/automation browser measures ~40x the reference, which
      // would otherwise be reported as a generator latency regression.
      const instrumented = describeEngineCalibration(
        CALIBRATION_REFERENCE_MS * 40,
      );

      expect(instrumented.slowdown).toBe(40);
      expect(instrumented.timingsAreMeaningful).toBe(false);
      expect(
        describeEngineCalibration(
          CALIBRATION_REFERENCE_MS * (CALIBRATION_MAX_SLOWDOWN + 0.1),
        ).timingsAreMeaningful,
      ).toBe(false);
    });

    it("rejects a nonsensical elapsed time instead of reporting a bogus factor", () => {
      expect(() => describeEngineCalibration(0)).toThrow(RangeError);
      expect(() => describeEngineCalibration(-1)).toThrow(RangeError);
      expect(() => describeEngineCalibration(Number.NaN)).toThrow(RangeError);
    });
  });
});
