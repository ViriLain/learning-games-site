import {
  KENKEN_PRESETS,
  KENKEN_PRESET_NAMES,
  type KenKenPresetName,
} from "../../lib/puzzles/kenken/config";
import {
  SYMBOL_GRID_PRESETS,
  SYMBOL_GRID_PRESET_NAMES,
  type SymbolGridPresetName,
} from "../../lib/puzzles/symbol-grid/config";
import {
  createGenerationWorkerClient,
  type GenerationWorkerClient,
} from "../../lib/puzzles/worker/client";
import { summarizeBenchmarkChecks } from "./status";

const SAMPLES_PER_WORKLOAD = 100;
const COUNT_ONE_P95_THRESHOLD_MS = 75;
const EXPERT_COUNT_FOUR_P95_THRESHOLD_MS = 100;
const SAMPLE_MAX_THRESHOLD_MS = 200;
const PERCENTILE = 0.95;

type SymbolGridWorkload = {
  readonly type: "symbol-grid";
  readonly preset: SymbolGridPresetName;
  readonly count: 1 | 4;
};

type KenKenWorkload = {
  readonly type: "kenken";
  readonly preset: KenKenPresetName;
  readonly count: 1 | 4;
};

type BenchmarkWorkload = SymbolGridWorkload | KenKenWorkload;

type BatchResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: string };

interface WorkloadResult {
  readonly id: string;
  readonly type: BenchmarkWorkload["type"];
  readonly preset: SymbolGridPresetName | KenKenPresetName;
  readonly count: 1 | 4;
  readonly sampleCount: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly failures: number;
  readonly failureDetails: readonly string[];
  readonly thresholdsMs: {
    readonly p95: number;
    readonly max: number;
  };
  readonly checks: {
    readonly p95: boolean;
    readonly max: boolean;
    readonly generation: boolean;
  };
  readonly status: "pass" | "fail";
}

const WORKLOADS: readonly BenchmarkWorkload[] = [
  ...SYMBOL_GRID_PRESET_NAMES.map((preset) => ({
    type: "symbol-grid" as const,
    preset,
    count: 1 as const,
  })),
  ...KENKEN_PRESET_NAMES.map((preset) => ({
    type: "kenken" as const,
    preset,
    count: 1 as const,
  })),
  { type: "symbol-grid", preset: "Expert", count: 4 },
  { type: "kenken", preset: "Expert", count: 4 },
];

function getResultsElement(): HTMLElement {
  const existing = document.querySelector<HTMLElement>("#benchmark-results");
  if (existing) {
    return existing;
  }

  const fallback = document.createElement("pre");
  fallback.id = "benchmark-results";
  document.body.appendChild(fallback);
  return fallback;
}

function renderJson(status: "running" | "pass" | "fail", value: unknown) {
  const resultsElement = getResultsElement();
  resultsElement.dataset.status = status;
  resultsElement.textContent = JSON.stringify(value, null, 2);
}

function formatError(error: unknown) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }

  return { name: "UnknownError", message: String(error) };
}

function workloadId(workload: BenchmarkWorkload) {
  return `${workload.type}-${workload.preset.toLowerCase()}-count-${workload.count}`;
}

function benchmarkSeed(workloadIndex: number, sampleIndex: number) {
  return (
    0x6a09_e667 ^
    Math.imul(workloadIndex + 1, 0x9e37_79b1) ^
    Math.imul(sampleIndex + 2, 0x85eb_ca6b)
  ) >>> 0;
}

async function runBatch(
  client: GenerationWorkerClient,
  workload: BenchmarkWorkload,
  seed: number,
): Promise<BatchResult> {
  const response =
    workload.type === "symbol-grid"
      ? await client.generate({
          puzzleType: workload.type,
          settings: SYMBOL_GRID_PRESETS[workload.preset],
          count: workload.count,
          seed,
        })
      : await client.generate({
          puzzleType: workload.type,
          settings: KENKEN_PRESETS[workload.preset],
          count: workload.count,
          seed,
        });

  if (response.type !== "result" || response.puzzleType !== workload.type) {
    return {
      ok: false,
      error: `${workloadId(workload)} returned an invalid Worker response.`,
    };
  }

  if (!response.result.ok) {
    return {
      ok: false,
      error: `${workloadId(workload)}: ${JSON.stringify(response.result.error)}`,
    };
  }

  return { ok: true };
}

function nearestRank(values: readonly number[], percentile: number) {
  if (values.length === 0) {
    throw new RangeError("Cannot calculate a percentile without samples.");
  }
  if (!(percentile > 0 && percentile <= 1)) {
    throw new RangeError("Percentile must be greater than 0 and at most 1.");
  }

  const sorted = [...values].sort((left, right) => left - right);
  const rank = Math.ceil(percentile * sorted.length);
  return sorted[rank - 1];
}

function roundMilliseconds(value: number) {
  return Math.round(value * 1_000) / 1_000;
}

function p95Threshold(workload: BenchmarkWorkload) {
  return workload.count === 1
    ? COUNT_ONE_P95_THRESHOLD_MS
    : EXPERT_COUNT_FOUR_P95_THRESHOLD_MS;
}

function yieldToBrowser() {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

async function runBenchmark(workerClient: GenerationWorkerClient) {
  renderJson("running", {
    status: "running",
    executionMode: "module-worker",
    workloadCount: WORKLOADS.length,
    expectedSampleCount: WORKLOADS.length * SAMPLES_PER_WORKLOAD,
  });

  for (
    let workloadIndex = 0;
    workloadIndex < WORKLOADS.length;
    workloadIndex += 1
  ) {
    const workload = WORKLOADS[workloadIndex];
    const warmup = await runBatch(
      workerClient,
      workload,
      benchmarkSeed(workloadIndex, -1),
    );

    if (!warmup.ok) {
      throw new Error(`Benchmark warm-up failed: ${warmup.error}`);
    }
  }

  await yieldToBrowser();

  const workloadResults: WorkloadResult[] = [];

  for (
    let workloadIndex = 0;
    workloadIndex < WORKLOADS.length;
    workloadIndex += 1
  ) {
    const workload = WORKLOADS[workloadIndex];
    const durations: number[] = [];
    const failureDetails: string[] = [];

    for (
      let sampleIndex = 0;
      sampleIndex < SAMPLES_PER_WORKLOAD;
      sampleIndex += 1
    ) {
      const seed = benchmarkSeed(workloadIndex, sampleIndex);
      const startedAt = performance.now();
      const batch = await runBatch(workerClient, workload, seed);
      const duration = performance.now() - startedAt;

      durations.push(duration);
      if (!batch.ok) {
        failureDetails.push(batch.error);
      }
    }

    const rawP95 = nearestRank(durations, PERCENTILE);
    const rawMax = Math.max(...durations);
    const requiredP95 = p95Threshold(workload);
    const checks = {
      p95: rawP95 <= requiredP95,
      max: durations.every(
        (duration) => duration <= SAMPLE_MAX_THRESHOLD_MS,
      ),
      generation: failureDetails.length === 0,
    };
    const passed = checks.p95 && checks.max && checks.generation;

    workloadResults.push({
      id: workloadId(workload),
      type: workload.type,
      preset: workload.preset,
      count: workload.count,
      sampleCount: durations.length,
      p95Ms: roundMilliseconds(rawP95),
      maxMs: roundMilliseconds(rawMax),
      failures: failureDetails.length,
      failureDetails: failureDetails.slice(0, 5),
      thresholdsMs: {
        p95: requiredP95,
        max: SAMPLE_MAX_THRESHOLD_MS,
      },
      checks,
      status: passed ? "pass" : "fail",
    });

    await yieldToBrowser();
  }

  const { computeBudgetPassed, generationPassed, benchmarkPassed } =
    summarizeBenchmarkChecks(workloadResults.map((result) => result.checks));
  const summary = {
    status: benchmarkPassed ? "pass" : "fail",
    computeBudgetStatus: computeBudgetPassed ? "pass" : "fail",
    releasePolicyApproval: {
      approved: generationPassed,
      policy:
        "Main-thread compute budget must pass or the typed Worker path must be active.",
      reason: computeBudgetPassed
        ? "Worker round-trip timings also pass every compute threshold."
        : "Worker fallback is active; generation stays off the main thread while wall times remain reported unchanged.",
    },
    thresholds: {
      nearestRankPercentile: 95,
      countOneP95Ms: COUNT_ONE_P95_THRESHOLD_MS,
      expertCountFourP95Ms: EXPERT_COUNT_FOUR_P95_THRESHOLD_MS,
      everySampleMaxMs: SAMPLE_MAX_THRESHOLD_MS,
    },
    timingPolicy: {
      warmupsPerWorkload: 1,
      samplesPerWorkload: SAMPLES_PER_WORKLOAD,
      seedCalculation: "outside the Worker round-trip timed region",
      seededRandomCreation: "inside the Worker round-trip timed region",
      seedPolicy: "deterministic, varied by workload and sample",
      measuredScope:
        "full count-1 or count-4 module Worker round trip, including generation and structured clone",
    },
    worker: {
      active: true,
      kind: "module",
      instances: 1,
      reuse: "one Worker client reused across all warmups and samples",
      mainThreadGeneration: false,
    },
    environment: {
      userAgent: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    },
    sampleCount: workloadResults.reduce(
      (total, result) => total + result.sampleCount,
      0,
    ),
    workloads: workloadResults,
  };

  renderJson(benchmarkPassed ? "pass" : "fail", summary);
}

const workerClient = createGenerationWorkerClient();

void runBenchmark(workerClient)
  .catch((error: unknown) => {
    renderJson("fail", {
      status: "fail",
      error: formatError(error),
    });
  })
  .finally(() => {
    workerClient.dispose();
  });
