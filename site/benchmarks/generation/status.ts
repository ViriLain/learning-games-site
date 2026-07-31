import type {
  GolfCourseIdentity,
  GolfHoleCount,
  GolfPar,
} from "../../lib/puzzles/golf/types";
import { CURRENT_GOLF_GENERATOR_VERSION } from "../../lib/puzzles/golf/seed";

export interface BenchmarkChecks {
  readonly p95: boolean;
  readonly max: boolean;
  readonly generation: boolean;
}

type GolfBenchmarkHoleCount = Extract<GolfHoleCount, 1 | 9>;

export interface GolfBenchmarkWorkload {
  readonly type: "golf";
  readonly identity: GolfCourseIdentity & {
    readonly par: GolfPar;
    readonly holeCount: GolfBenchmarkHoleCount;
  };
}

function golfBenchmarkIdentity(
  par: GolfPar,
  holeCount: GolfBenchmarkHoleCount,
): GolfBenchmarkWorkload {
  const seed = `benchmark-golf-par-${par}-holes-${holeCount}`;

  return {
    type: "golf",
    identity: {
      generatorVersion: CURRENT_GOLF_GENERATOR_VERSION,
      par,
      holeCount,
      seed,
      courseCode: `g${CURRENT_GOLF_GENERATOR_VERSION}-p${par}-h${holeCount}:${seed}`,
    },
  };
}

export const GOLF_BENCHMARK_WORKLOADS: readonly GolfBenchmarkWorkload[] = [
  golfBenchmarkIdentity(3, 1),
  golfBenchmarkIdentity(4, 1),
  golfBenchmarkIdentity(5, 1),
  golfBenchmarkIdentity(5, 9),
];

export function deriveGolfBenchmarkSampleIdentity(
  baseIdentity: GolfCourseIdentity,
  sampleSeed: number,
): GolfCourseIdentity {
  if (
    !Number.isSafeInteger(sampleSeed) ||
    sampleSeed < 0 ||
    sampleSeed > 0xffff_ffff
  ) {
    throw new RangeError(
      "Golf benchmark sample seed must be an unsigned 32-bit integer.",
    );
  }

  const seed = `${baseIdentity.seed}-sample-${sampleSeed
    .toString(16)
    .padStart(8, "0")}`;

  return {
    ...baseIdentity,
    seed,
    courseCode: `g${baseIdentity.generatorVersion}-p${baseIdentity.par}-h${baseIdentity.holeCount}:${seed}`,
  };
}

export function golfBenchmarkThresholds(
  holeCount: GolfBenchmarkHoleCount,
): {
  readonly p95: number;
  readonly max: number;
} {
  return holeCount === 1
    ? { p95: 150, max: 400 }
    : { p95: 500, max: 1_500 };
}

/**
 * Reference wall time for `runCalibrationSpin` on an ordinary release engine.
 * Measured at 20 ms on Node 26 / V8 on an M-series Mac.
 */
export const CALIBRATION_REFERENCE_MS = 20;

/**
 * How much slower than the reference engine a run may be before its latency
 * numbers stop meaning anything. Instrumented and automation-driven browsers
 * run this workload 40x slower, which inflates every threshold check into a
 * false failure; a real browser sits near 1x.
 */
export const CALIBRATION_MAX_SLOWDOWN = 4;

/**
 * Fixed integer workload shaped like the seeded PRNG the generators lean on.
 * Kept in the pure module so the threshold policy and its test share it.
 */
export function runCalibrationSpin(iterations = 20_000_000): number {
  let state = 12_345 >>> 0;
  let accumulator = 0;

  for (let index = 0; index < iterations; index += 1) {
    state = (state + 0x6d2b_79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    accumulator = (accumulator + ((value ^ (value >>> 14)) >>> 0)) >>> 0;
  }

  return accumulator;
}

export interface EngineCalibration {
  readonly elapsedMs: number;
  readonly slowdown: number;
  /** False when the host engine is too slow for the timings to mean anything. */
  readonly timingsAreMeaningful: boolean;
}

export function describeEngineCalibration(elapsedMs: number): EngineCalibration {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    throw new RangeError("Calibration elapsed time must be a positive number.");
  }

  const slowdown = elapsedMs / CALIBRATION_REFERENCE_MS;
  return {
    elapsedMs,
    slowdown,
    timingsAreMeaningful: slowdown <= CALIBRATION_MAX_SLOWDOWN,
  };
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
