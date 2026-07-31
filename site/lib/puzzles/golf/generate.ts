import type { Result } from "../result";
import { createSeededRandom, type RandomSource } from "../random";
import {
  GOLF_DIRECTIONS,
  enumerateSpeedGolfStrokes,
  traceGolfSlopeChain,
} from "./rules";
import {
  deriveGolfHoleSeed,
  isGolfGeneratorVersion,
  isGolfHoleCount,
  isGolfPar,
  parseGolfCourseInput,
} from "./seed";
import { solveGolfHole } from "./solver";
import {
  chebyshevDistance,
  coordinateKey,
  isInBounds,
  ordinaryTerrainAt,
  pointInPatch,
  sameCoordinate,
  translate,
} from "./terrain";
import type {
  GolfCandidateFeatureIssue,
  GolfCandidateRejection,
  GolfClub,
  GolfCoordinate,
  GolfCourseIdentity,
  GolfDirection,
  GolfGenerationFailure,
  GolfGenerationResult,
  GolfHole,
  GolfHoleLayout,
  GolfPar,
  GolfSlope,
  GolfSlopeRegion,
  GolfStroke,
  GolfTerrainPatch,
} from "./types";

const MAX_GENERATION_ATTEMPTS = 250;
const DEFAULT_MAX_ATTEMPTS = MAX_GENERATION_ATTEMPTS;
const DEFAULT_SOLVER_NODE_BUDGET = 1_000;

/**
 * Wall-clock safety valve for a whole course. The attempt cap is the primary
 * bound and is what keeps generation reproducible; this only exists so a slow
 * device cannot walk the full retry budget into the 30s Worker request timeout.
 */
const DEFAULT_TIME_BUDGET_MS = 6_000;

const DIMENSIONS_BY_PAR: Readonly<
  Record<GolfPar, Readonly<{ width: number; height: number }>>
> = {
  3: { width: 13, height: 17 },
  4: { width: 15, height: 21 },
  5: { width: 17, height: 25 },
};

const PUTTER_ONLY: readonly GolfClub[] = ["putter"];
const PATCH_TERRAINS = new Set<GolfTerrainPatch["terrain"]>([
  "fairway",
  "sand",
  "water",
]);

const MINIMUM_FAIRWAY_POINTS = 5;
const MINIMUM_SAND_POINTS = 2;
const MINIMUM_WATER_POINTS = 3;
const MINIMUM_TREES = 4;
const MINIMUM_SLOPES = 1;
const MINIMUM_SLOPE_REGIONS = 2;
const MAXIMUM_SLOPE_REGIONS = 3;
const MINIMUM_SLOPE_REGION_POINTS = 6;
const MAXIMUM_SLOPE_REGION_POINTS = 15;
const MINIMUM_ENDPOINT_CLEARANCE = 2;

/** How far off the tee-to-hole line a point feature still counts as "on route". */
const CORRIDOR_RADIUS = 2.5;

interface PatchPlan {
  readonly terrain: GolfTerrainPatch["terrain"];
  readonly minimumCount: number;
  readonly maximumCount: number;
  readonly minimumRadius: number;
  readonly maximumRadius: number;
}

/**
 * Hazards are sampled along the tee-to-hole corridor rather than parked off it,
 * so terrain actually constrains the route the solver finds.
 */
const PATCH_PLANS: readonly PatchPlan[] = [
  {
    terrain: "fairway",
    minimumCount: 2,
    maximumCount: 3,
    minimumRadius: 1,
    maximumRadius: 3,
  },
  {
    terrain: "sand",
    minimumCount: 1,
    maximumCount: 2,
    minimumRadius: 1,
    maximumRadius: 2,
  },
  {
    terrain: "water",
    minimumCount: 1,
    maximumCount: 2,
    minimumRadius: 1,
    maximumRadius: 2,
  },
];

/**
 * Straight-line par needs a separation of exactly `3 * par - 2` through
 * `3 * par`. Allowing shorter separations means some candidates only reach par
 * by detouring around hazards, which is what makes the retry search meaningful.
 */
function separationBounds(par: GolfPar): {
  readonly minimum: number;
  readonly maximum: number;
} {
  return { minimum: 3 * par - 4, maximum: 3 * par };
}

function defaultClock(): number {
  return typeof performance === "undefined"
    ? Date.now()
    : performance.now();
}

export function validateGolfCandidate(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
  solverNodeBudget: number = DEFAULT_SOLVER_NODE_BUDGET,
): Result<readonly GolfStroke[], GolfCandidateRejection> {
  if (layout.slopeRegions !== undefined) {
    return validateVersionTwoGolfCandidate(
      layout,
      expectedPar,
      solverNodeBudget,
    );
  }

  assertGolfPar(expectedPar);
  assertPositiveSafeInteger(solverNodeBudget, "Golf solver node budget");

  const reasons = validateStaticFeatures(layout, expectedPar);
  if (reasons.length > 0) {
    return { ok: false, error: { code: "invalid_features", reasons } };
  }

  if (!hasPuttOnlyRoute(layout)) {
    return {
      ok: false,
      error: { code: "invalid_features", reasons: ["no_putt_route"] },
    };
  }

  const solution = solveGolfHole(layout, solverNodeBudget);
  if (solution === null) {
    throw new Error(
      "Golf solver returned no solution after putt-only connectivity was established.",
    );
  }

  if (solution.length !== expectedPar) {
    return {
      ok: false,
      error: {
        code: "wrong_par",
        expectedPar,
        actualPar: solution.length,
      },
    };
  }

  return { ok: true, value: solution };
}

export function validateVersionTwoGolfCandidate(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
  solverNodeBudget: number = DEFAULT_SOLVER_NODE_BUDGET,
): Result<readonly GolfStroke[], GolfCandidateRejection> {
  assertGolfPar(expectedPar);
  assertPositiveSafeInteger(solverNodeBudget, "Golf solver node budget");

  const reasons = validateVersionTwoStaticFeatures(layout, expectedPar);
  if (reasons.length > 0) {
    return { ok: false, error: { code: "invalid_features", reasons } };
  }

  if (!hasPuttOnlyRoute(layout)) {
    return {
      ok: false,
      error: { code: "invalid_features", reasons: ["no_putt_route"] },
    };
  }

  const solution = solveGolfHole(layout, solverNodeBudget);
  if (solution === null) {
    throw new Error(
      "Golf solver returned no solution after putt-only connectivity was established.",
    );
  }

  if (solution.length !== expectedPar) {
    return {
      ok: false,
      error: {
        code: "wrong_par",
        expectedPar,
        actualPar: solution.length,
      },
    };
  }

  if (!solution.some((stroke) => (stroke.slopeRolls?.length ?? 0) > 0)) {
    return {
      ok: false,
      error: {
        code: "invalid_features",
        reasons: ["no_slope_interaction"],
      },
    };
  }

  return { ok: true, value: solution };
}

export interface GolfGenerationOptions {
  /** Candidates tried per hole. Bounds the work and keeps output reproducible. */
  readonly maxAttempts?: number;
  readonly solverNodeBudget?: number;
  /** Wall-clock safety valve for the whole course. */
  readonly timeBudgetMs?: number;
  /** Injectable monotonic clock; tests use this to drive the safety valve. */
  readonly clock?: () => number;
}

export function generateGolfCourse(
  identity: GolfCourseIdentity,
  options: GolfGenerationOptions = {},
): GolfGenerationResult {
  const {
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    solverNodeBudget = DEFAULT_SOLVER_NODE_BUDGET,
    timeBudgetMs = DEFAULT_TIME_BUDGET_MS,
    clock = defaultClock,
  } = options;

  validateIdentity(identity);
  assertMaxAttempts(maxAttempts);
  assertPositiveSafeInteger(solverNodeBudget, "Golf solver node budget");
  assertPositiveSafeInteger(timeBudgetMs, "Golf time budget");

  // No cast: the switch runs on the literal version union, so adding a version
  // to `GolfGeneratorVersion` without a branch here is a compile error rather
  // than a runtime string.
  switch (identity.generatorVersion) {
    case 1:
      return generateVersionOneCourse(
        identity,
        maxAttempts,
        solverNodeBudget,
        timeBudgetMs,
        clock,
      );
    case 2:
      return generateVersionTwoCourse(
        identity,
        maxAttempts,
        solverNodeBudget,
        timeBudgetMs,
        clock,
      );
    default:
      return assertNeverGeneratorVersion(identity.generatorVersion);
  }
}

function assertNeverGeneratorVersion(version: never): never {
  throw new RangeError(
    `Unsupported Golf generator version ${String(version)}.`,
  );
}

function generateVersionOneCourse(
  identity: GolfCourseIdentity,
  maxAttempts: number,
  solverNodeBudget: number,
  timeBudgetMs: number,
  clock: () => number,
): GolfGenerationResult {
  const startedAt = clock();
  const holes: GolfHole[] = [];
  const deadlineFailure = (
    holeNumber: number,
    attempts: number,
  ): GolfGenerationFailure | null => {
    const elapsedMs = clock() - startedAt;
    return elapsedMs >= timeBudgetMs
      ? timeBudgetExhausted(identity, holeNumber, attempts, elapsedMs)
      : null;
  };

  for (let holeNumber = 1; holeNumber <= identity.holeCount; holeNumber += 1) {
    const holeBoundaryFailure = deadlineFailure(holeNumber, 0);
    if (holeBoundaryFailure !== null) {
      return { ok: false, error: holeBoundaryFailure };
    }

    const random = createSeededRandom(
      deriveGolfHoleSeed(identity.seed, holeNumber),
    );
    let acceptedHole: GolfHole | null = null;
    let attempt = 0;

    for (; attempt < maxAttempts; attempt += 1) {
      if (attempt > 0) {
        const retryBoundaryFailure = deadlineFailure(holeNumber, attempt);
        if (retryBoundaryFailure !== null) {
          return { ok: false, error: retryBoundaryFailure };
        }
      }

      const layout = buildVersionOneCandidate(identity.par, random);
      const validation = validateGolfCandidate(
        layout,
        identity.par,
        solverNodeBudget,
      );

      const validationFailure = deadlineFailure(holeNumber, attempt + 1);
      if (validationFailure !== null) {
        return { ok: false, error: validationFailure };
      }

      if (validation.ok) {
        acceptedHole = {
          ...layout,
          holeNumber,
          solution: validation.value,
        };
        break;
      }
    }

    if (acceptedHole === null) {
      return {
        ok: false,
        error: retryExhausted(identity, holeNumber, attempt),
      };
    }

    holes.push(acceptedHole);
  }

  return { ok: true, value: { ...identity, holes } };
}

function generateVersionTwoCourse(
  identity: GolfCourseIdentity,
  maxAttempts: number,
  solverNodeBudget: number,
  timeBudgetMs: number,
  clock: () => number,
): GolfGenerationResult {
  const startedAt = clock();
  const holes: GolfHole[] = [];
  const deadlineFailure = (
    holeNumber: number,
    attempts: number,
  ): GolfGenerationFailure | null => {
    const elapsedMs = clock() - startedAt;
    return elapsedMs >= timeBudgetMs
      ? timeBudgetExhausted(identity, holeNumber, attempts, elapsedMs)
      : null;
  };

  for (let holeNumber = 1; holeNumber <= identity.holeCount; holeNumber += 1) {
    const holeBoundaryFailure = deadlineFailure(holeNumber, 0);
    if (holeBoundaryFailure !== null) {
      return { ok: false, error: holeBoundaryFailure };
    }

    const random = createSeededRandom(
      deriveGolfHoleSeed(identity.seed, holeNumber),
    );
    let acceptedHole: GolfHole | null = null;
    let attempt = 0;

    for (; attempt < maxAttempts; attempt += 1) {
      if (attempt > 0) {
        const retryBoundaryFailure = deadlineFailure(holeNumber, attempt);
        if (retryBoundaryFailure !== null) {
          return { ok: false, error: retryBoundaryFailure };
        }
      }

      const layout = buildVersionTwoCandidate(identity.par, random);
      const validation = validateGolfCandidate(
        layout,
        identity.par,
        solverNodeBudget,
      );

      const validationFailure = deadlineFailure(holeNumber, attempt + 1);
      if (validationFailure !== null) {
        return { ok: false, error: validationFailure };
      }

      if (validation.ok) {
        acceptedHole = {
          ...layout,
          holeNumber,
          solution: validation.value,
        };
        break;
      }
    }

    if (acceptedHole === null) {
      return {
        ok: false,
        error: retryExhausted(identity, holeNumber, attempt),
      };
    }

    holes.push(acceptedHole);
  }

  return { ok: true, value: { ...identity, holes } };
}

function buildVersionOneCandidate(
  par: GolfPar,
  random: RandomSource,
): GolfHoleLayout {
  const { width, height } = DIMENSIONS_BY_PAR[par];
  const { minimum, maximum } = separationBounds(par);
  const separation = random.int(minimum, maximum);

  // Centre the corridor on the board so the printed page is not mostly empty
  // grid, then jitter both ends so holes do not all look alike.
  const lastRow = height - 2;
  const lastColumn = width - 2;
  const teeRow = clamp(
    Math.round((height - 1 - separation) / 2) + random.int(-2, 2),
    1,
    lastRow - separation,
  );
  const drift = random.int(-1, 1) * random.int(2, Math.min(separation, width - 3));
  const corridorCenter = Math.round((width - 1) / 2) + random.int(-2, 2);
  const teeColumn = clamp(
    corridorCenter - Math.round(drift / 2),
    1,
    lastColumn,
  );
  const tee: GolfCoordinate = { column: teeColumn, row: teeRow };
  const hole: GolfCoordinate = {
    column: clamp(teeColumn + drift, 1, lastColumn),
    row: teeRow + separation,
  };

  const dimensions = { width, height };
  const terrainPatches = sampleTerrainPatches(random, dimensions, tee, hole);
  const featureless: GolfHoleLayout = {
    width,
    height,
    tee,
    hole,
    terrainPatches,
    trees: [],
    slopes: [],
    par,
  };
  const pool = pointFeaturePool(featureless);
  // Trees mostly line the corridor so they actually block strokes, with a few
  // scattered wide to keep the map from looking like an avenue.
  const trees = [
    ...random.shuffle(pool.near).slice(0, random.int(3, 5)),
    ...random.shuffle(pool.far).slice(0, random.int(1, 2)),
  ];
  const withTrees: GolfHoleLayout = { ...featureless, trees };

  return {
    ...withTrees,
    slopes: sampleSlopes(random, withTrees, pool),
  };
}

function buildVersionTwoCandidate(
  par: GolfPar,
  random: RandomSource,
): GolfHoleLayout {
  const { width, height } = DIMENSIONS_BY_PAR[par];
  const { minimum, maximum } = separationBounds(par);
  const separation = random.int(minimum, maximum);
  const lastRow = height - 2;
  const lastColumn = width - 2;
  const teeRow = clamp(
    Math.round((height - 1 - separation) / 2) + random.int(-2, 2),
    1,
    lastRow - separation,
  );
  const drift =
    random.int(-1, 1) * random.int(2, Math.min(separation, width - 3));
  const corridorCenter = Math.round((width - 1) / 2) + random.int(-2, 2);
  const teeColumn = clamp(
    corridorCenter - Math.round(drift / 2),
    1,
    lastColumn,
  );
  const tee: GolfCoordinate = { column: teeColumn, row: teeRow };
  const hole: GolfCoordinate = {
    column: clamp(teeColumn + drift, 1, lastColumn),
    row: teeRow + separation,
  };

  const dimensions = { width, height };
  const terrainPatches = sampleTerrainPatches(random, dimensions, tee, hole);
  const featureless: GolfHoleLayout = {
    width,
    height,
    tee,
    hole,
    terrainPatches,
    trees: [],
    slopeRegions: [],
    par,
  };
  const pool = pointFeaturePool(featureless);
  const topology = sampleSlopeRegions(random, featureless, pool);
  const reservedKeys = new Set([
    ...topology.regions.flatMap(({ cells }) => cells.map(coordinateKey)),
    ...topology.terminals.map(coordinateKey),
  ]);
  const trees = [
    ...random
      .shuffle(pool.near.filter((point) => !reservedKeys.has(coordinateKey(point))))
      .slice(0, random.int(3, 5)),
    ...random
      .shuffle(pool.far.filter((point) => !reservedKeys.has(coordinateKey(point))))
      .slice(0, random.int(1, 2)),
  ];

  return {
    ...featureless,
    trees,
    slopeRegions: topology.regions,
  };
}

function sampleTerrainPatches(
  random: RandomSource,
  dimensions: Pick<GolfHoleLayout, "width" | "height">,
  tee: GolfCoordinate,
  hole: GolfCoordinate,
): readonly GolfTerrainPatch[] {
  const patches: GolfTerrainPatch[] = [];

  for (const plan of PATCH_PLANS) {
    const count = random.int(plan.minimumCount, plan.maximumCount);

    for (let index = 0; index < count; index += 1) {
      const patch: GolfTerrainPatch = {
        terrain: plan.terrain,
        center: corridorPoint(random, dimensions, tee, hole),
        radiusColumns: random.int(plan.minimumRadius, plan.maximumRadius),
        radiusRows: random.int(plan.minimumRadius, plan.maximumRadius),
      };

      // The tee must resolve to rough, and the hole must stay playable.
      if (pointInPatch(tee, patch)) {
        continue;
      }
      if (plan.terrain === "water" && pointInPatch(hole, patch)) {
        continue;
      }

      patches.push(patch);
    }
  }

  return patches;
}

/** A jittered point along the tee-to-hole line, kept one space inside the edge. */
function corridorPoint(
  random: RandomSource,
  dimensions: Pick<GolfHoleLayout, "width" | "height">,
  tee: GolfCoordinate,
  hole: GolfCoordinate,
): GolfCoordinate {
  const progress = random.int(10, 90) / 100;
  return {
    column: clamp(
      Math.round(tee.column + (hole.column - tee.column) * progress) +
        random.int(-5, 5),
      1,
      dimensions.width - 2,
    ),
    row: clamp(
      Math.round(tee.row + (hole.row - tee.row) * progress) +
        random.int(-3, 3),
      1,
      dimensions.height - 2,
    ),
  };
}

interface PointFeaturePool {
  readonly near: readonly GolfCoordinate[];
  readonly far: readonly GolfCoordinate[];
}

/**
 * Every point a tree or slope may legally occupy, split by proximity to the
 * tee-to-hole corridor. Features placed near the corridor are the ones that
 * change the route; features placed wide are decoration.
 */
function pointFeaturePool(layout: GolfHoleLayout): PointFeaturePool {
  const near: GolfCoordinate[] = [];
  const far: GolfCoordinate[] = [];

  for (let row = 0; row < layout.height; row += 1) {
    for (let column = 0; column < layout.width; column += 1) {
      const coordinate = { column, row };
      if (
        chebyshevDistance(coordinate, layout.tee) <
          MINIMUM_ENDPOINT_CLEARANCE ||
        chebyshevDistance(coordinate, layout.hole) <
          MINIMUM_ENDPOINT_CLEARANCE ||
        ordinaryTerrainAt(layout, coordinate) === "water"
      ) {
        continue;
      }

      if (
        distanceToCorridor(coordinate, layout.tee, layout.hole) <=
        CORRIDOR_RADIUS
      ) {
        near.push(coordinate);
      } else {
        far.push(coordinate);
      }
    }
  }

  return { near, far };
}

/** Perpendicular distance from a grid point to the tee-to-hole line segment. */
function distanceToCorridor(
  point: GolfCoordinate,
  tee: GolfCoordinate,
  hole: GolfCoordinate,
): number {
  const deltaColumn = hole.column - tee.column;
  const deltaRow = hole.row - tee.row;
  const lengthSquared = deltaColumn * deltaColumn + deltaRow * deltaRow;
  if (lengthSquared === 0) {
    return chebyshevDistance(point, tee);
  }

  const projection = clamp(
    ((point.column - tee.column) * deltaColumn +
      (point.row - tee.row) * deltaRow) /
      lengthSquared,
    0,
    1,
  );

  return Math.hypot(
    point.column - (tee.column + projection * deltaColumn),
    point.row - (tee.row + projection * deltaRow),
  );
}

function sampleSlopes(
  random: RandomSource,
  layout: GolfHoleLayout,
  pool: PointFeaturePool,
): readonly GolfSlope[] {
  const target = random.int(2, 4);
  const treeKeys = new Set(layout.trees.map(coordinateKey));
  const slopes: GolfSlope[] = [];
  const slopeKeys = new Set<string>();
  // Corridor slopes first: a slope only fires when a stroke lands exactly on it.
  const candidates = [
    ...random.shuffle(pool.near),
    ...random.shuffle(pool.far),
  ];

  for (const position of candidates) {
    if (slopes.length >= target) {
      break;
    }

    const positionKey = coordinateKey(position);
    if (treeKeys.has(positionKey) || slopeKeys.has(positionKey)) {
      continue;
    }

    for (const direction of random.shuffle(GOLF_DIRECTIONS)) {
      const exit = translate(position, direction, 1);
      if (exit === null || !isInBounds(layout, exit)) {
        continue;
      }

      const exitKey = coordinateKey(exit);
      if (
        treeKeys.has(exitKey) ||
        slopeKeys.has(exitKey) ||
        ordinaryTerrainAt(layout, exit) === "water"
      ) {
        continue;
      }

      slopes.push({ position, direction });
      slopeKeys.add(positionKey);
      break;
    }
  }

  return slopes;
}

interface SampledSlopeRegions {
  readonly regions: readonly GolfSlopeRegion[];
  readonly terminals: readonly GolfCoordinate[];
}

function sampleSlopeRegions(
  random: RandomSource,
  layout: GolfHoleLayout,
  pool: PointFeaturePool,
): SampledSlopeRegions {
  const targetRegions = random.int(2, 3);
  const occupiedCellKeys = new Set<string>();
  const reservedTerminalKeys = new Set<string>();
  const regions: GolfSlopeRegion[] = [];
  const terminals: GolfCoordinate[] = [];
  const candidates = [
    ...random.shuffle(pool.near),
    ...random.shuffle(pool.far),
  ];

  for (let regionIndex = 0; regionIndex < targetRegions; regionIndex += 1) {
    let accepted: SlopeRegionCandidate | null = null;

    for (const frontCenter of candidates) {
      for (const direction of random.shuffle(GOLF_DIRECTIONS)) {
        const depth = random.int(2, 3);
        const halfWidth = random.int(1, 2);
        const candidate = buildSlopeRegion(
          layout,
          frontCenter,
          direction,
          depth,
          halfWidth,
          occupiedCellKeys,
          reservedTerminalKeys,
        );
        if (candidate !== null) {
          accepted = candidate;
          break;
        }
      }
      if (accepted !== null) {
        break;
      }
    }

    if (accepted === null) {
      break;
    }

    regions.push(accepted.region);
    for (const cell of accepted.region.cells) {
      occupiedCellKeys.add(coordinateKey(cell));
    }
    for (const terminal of accepted.terminals) {
      const key = coordinateKey(terminal);
      if (!reservedTerminalKeys.has(key)) {
        reservedTerminalKeys.add(key);
        terminals.push(terminal);
      }
    }
  }

  return { regions, terminals };
}

interface SlopeRegionCandidate {
  readonly region: GolfSlopeRegion;
  readonly terminals: readonly GolfCoordinate[];
}

function buildSlopeRegion(
  layout: GolfHoleLayout,
  frontCenter: GolfCoordinate,
  direction: GolfDirection,
  depth: number,
  halfWidth: number,
  occupiedCellKeys: ReadonlySet<string>,
  reservedTerminalKeys: ReadonlySet<string>,
): SlopeRegionCandidate | null {
  const directionIndex = GOLF_DIRECTIONS.indexOf(direction);
  // Cardinal flows use a perpendicular cardinal cross-axis. Diagonal flows use
  // an adjacent cardinal cross-axis so their parallel lanes still form one
  // edge-connected printable mask instead of checkerboard islands.
  const crossOffset = directionIndex % 2 === 0 ? 2 : 1;
  const crossDirection = GOLF_DIRECTIONS[(directionIndex + crossOffset) % 8];
  const cells: GolfCoordinate[] = [];
  const cellKeys = new Set<string>();
  const terminals: GolfCoordinate[] = [];

  for (let lateral = -halfWidth; lateral <= halfWidth; lateral += 1) {
    const laneFront = translate(frontCenter, crossDirection, lateral);
    if (laneFront === null) {
      return null;
    }

    const terminal = translate(laneFront, direction, 1);
    if (
      terminal === null ||
      !isInBounds(layout, terminal) ||
      sameCoordinate(terminal, layout.tee) ||
      ordinaryTerrainAt(layout, terminal) === "water" ||
      occupiedCellKeys.has(coordinateKey(terminal))
    ) {
      return null;
    }
    terminals.push(terminal);

    for (let step = 0; step < depth; step += 1) {
      const position = translate(laneFront, direction, -step);
      if (position === null) {
        return null;
      }
      const positionKey = coordinateKey(position);
      const terrain = ordinaryTerrainAt(layout, position);
      if (
        !isInBounds(layout, position) ||
        occupiedCellKeys.has(positionKey) ||
        reservedTerminalKeys.has(positionKey) ||
        cellKeys.has(positionKey) ||
        terrain === "water" ||
        terrain === "sand" ||
        chebyshevDistance(position, layout.tee) <
          MINIMUM_ENDPOINT_CLEARANCE ||
        chebyshevDistance(position, layout.hole) < MINIMUM_ENDPOINT_CLEARANCE
      ) {
        return null;
      }

      cellKeys.add(positionKey);
      cells.push(position);
    }
  }

  const orderedCells = [...cells].sort(
    (first, second) =>
      first.row - second.row || first.column - second.column,
  );
  return { region: { cells: orderedCells, direction }, terminals };
}

function validateStaticFeatures(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
): readonly GolfCandidateFeatureIssue[] {
  const reasons = new Set<GolfCandidateFeatureIssue>();
  const dimensions = DIMENSIONS_BY_PAR[expectedPar];
  // Well-formed dimensions are what make bounds checks meaningful; matching the
  // par's exact grid is a separate requirement that must not cascade into every
  // other reason.
  const dimensionsValid =
    isPositiveSafeInteger(layout.width) && isPositiveSafeInteger(layout.height);

  if (
    !dimensionsValid ||
    layout.width !== dimensions.width ||
    layout.height !== dimensions.height
  ) {
    reasons.add("invalid_dimensions");
  }
  if (!isGolfPar(layout.par) || layout.par !== expectedPar) {
    reasons.add("invalid_par");
  }

  const terrainPatchesAreArray = Array.isArray(layout.terrainPatches);
  const treesAreArray = Array.isArray(layout.trees);
  const slopesAreArray = Array.isArray(layout.slopes);
  // Spreading also materializes sparse slots as `undefined`, so malformed
  // collections cannot bypass `.every` and reach assertion-heavy helpers.
  const terrainPatches = terrainPatchesAreArray
    ? [...layout.terrainPatches]
    : [];
  const trees = treesAreArray ? [...layout.trees] : [];
  const slopes = slopesAreArray ? [...layout.slopes] : [];
  const patchesValid =
    terrainPatchesAreArray &&
    dimensionsValid &&
    terrainPatches.every(
      (patch) =>
        patch !== null &&
        typeof patch === "object" &&
        PATCH_TERRAINS.has(patch.terrain) &&
        isCoordinate(patch.center) &&
        isCoordinateInBounds(layout, patch.center) &&
        isPositiveSafeInteger(patch.radiusColumns) &&
        patch.radiusColumns <= layout.width &&
        isPositiveSafeInteger(patch.radiusRows) &&
        patch.radiusRows <= layout.height,
    );
  if (!patchesValid) {
    reasons.add("invalid_terrain_patch");
  }

  const teeValid =
    dimensionsValid &&
    isCoordinate(layout.tee) &&
    isCoordinateInBounds(layout, layout.tee);
  const holeValid =
    dimensionsValid &&
    isCoordinate(layout.hole) &&
    isCoordinateInBounds(layout, layout.hole);
  const treesValid =
    treesAreArray &&
    dimensionsValid &&
    trees.every(
      (tree) => isCoordinate(tree) && isCoordinateInBounds(layout, tree),
    );
  const slopesValid =
    slopesAreArray &&
    dimensionsValid &&
    slopes.every(
      (slope) =>
        slope !== null &&
        typeof slope === "object" &&
        isCoordinate(slope.position) &&
        isCoordinateInBounds(layout, slope.position) &&
        GOLF_DIRECTIONS.includes(slope.direction),
    );

  if (!teeValid || !holeValid || !treesValid || !slopesValid) {
    reasons.add("invalid_point_feature");
  }

  if (teeValid && holeValid) {
    const { minimum, maximum } = separationBounds(expectedPar);
    const separation = chebyshevDistance(layout.tee, layout.hole);
    if (
      layout.tee.row >= layout.hole.row ||
      separation < minimum ||
      separation > maximum
    ) {
      reasons.add("invalid_endpoint_placement");
    }
  }

  if (teeValid && holeValid && treesValid && slopesValid) {
    const pointKeys = [
      coordinateKey(layout.tee),
      coordinateKey(layout.hole),
      ...trees.map(coordinateKey),
      ...slopes.map(({ position }) => coordinateKey(position)),
    ];
    if (new Set(pointKeys).size !== pointKeys.length) {
      reasons.add("duplicate_point_feature");
    }

    const tooCloseToEndpoint = [
      ...trees,
      ...slopes.map(({ position }) => position),
    ].some(
      (feature) =>
        chebyshevDistance(feature, layout.tee) < MINIMUM_ENDPOINT_CLEARANCE ||
        chebyshevDistance(feature, layout.hole) < MINIMUM_ENDPOINT_CLEARANCE,
    );
    if (tooCloseToEndpoint) {
      reasons.add("feature_too_close_to_endpoint");
    }
  }

  if (new Set(trees.filter(isCoordinate).map(coordinateKey)).size < MINIMUM_TREES) {
    reasons.add("insufficient_trees");
  }
  if (
    new Set(
      slopes
        .filter(
          (slope): slope is GolfSlope =>
            slope !== null &&
            typeof slope === "object" &&
            isCoordinate(slope.position) &&
            GOLF_DIRECTIONS.includes(slope.direction),
        )
        .map(({ position }) => coordinateKey(position)),
    ).size < MINIMUM_SLOPES
  ) {
    reasons.add("insufficient_slopes");
  }

  if (dimensionsValid && patchesValid) {
    const terrainCounts = countEffectiveTerrain(layout);
    if (terrainCounts.fairway < MINIMUM_FAIRWAY_POINTS) {
      reasons.add("insufficient_fairway");
    }
    if (terrainCounts.sand < MINIMUM_SAND_POINTS) {
      reasons.add("insufficient_sand");
    }
    if (terrainCounts.water < MINIMUM_WATER_POINTS) {
      reasons.add("insufficient_water");
    }

    if (teeValid && ordinaryTerrainAt(layout, layout.tee) !== "rough") {
      reasons.add("tee_not_on_rough");
    }
    if (
      holeValid &&
      (ordinaryTerrainAt(layout, layout.hole) === "water" ||
        trees.some(
          (tree) => isCoordinate(tree) && sameCoordinate(tree, layout.hole),
        ))
    ) {
      reasons.add("illegal_hole");
    }
  }

  if (dimensionsValid && patchesValid && treesValid && slopesValid) {
    const slopeKeys = new Set(
      slopes.map(({ position }) => coordinateKey(position)),
    );
    const invalidExit = slopes.some((slope) => {
      const exit = translate(slope.position, slope.direction, 1);
      return (
        exit === null ||
        !isCoordinateInBounds(layout, exit) ||
        trees.some((tree) => sameCoordinate(tree, exit)) ||
        ordinaryTerrainAt(layout, exit) === "water" ||
        slopeKeys.has(coordinateKey(exit))
      );
    });
    if (invalidExit) {
      reasons.add("invalid_slope_exit");
    }
  }

  return [...reasons];
}

function validateVersionTwoStaticFeatures(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
): readonly GolfCandidateFeatureIssue[] {
  const reasons = new Set<GolfCandidateFeatureIssue>();
  const dimensions = DIMENSIONS_BY_PAR[expectedPar];
  const dimensionsValid =
    isPositiveSafeInteger(layout.width) && isPositiveSafeInteger(layout.height);

  if (
    !dimensionsValid ||
    layout.width !== dimensions.width ||
    layout.height !== dimensions.height
  ) {
    reasons.add("invalid_dimensions");
  }
  if (!isGolfPar(layout.par) || layout.par !== expectedPar) {
    reasons.add("invalid_par");
  }

  const terrainPatchesAreArray = Array.isArray(layout.terrainPatches);
  const treesAreArray = Array.isArray(layout.trees);
  const hasLegacySlopes = Object.prototype.hasOwnProperty.call(
    layout,
    "slopes",
  );
  const slopeRegionsValue = (
    layout as { readonly slopeRegions?: unknown }
  ).slopeRegions;
  const slopeRegionsAreArray = Array.isArray(slopeRegionsValue);
  const terrainPatches = terrainPatchesAreArray
    ? [...layout.terrainPatches]
    : [];
  const trees = treesAreArray ? [...layout.trees] : [];
  const slopeRegions = slopeRegionsAreArray
    ? ([...slopeRegionsValue] as GolfSlopeRegion[])
    : [];
  const patchesValid =
    terrainPatchesAreArray &&
    dimensionsValid &&
    terrainPatches.every(
      (patch) =>
        patch !== null &&
        typeof patch === "object" &&
        PATCH_TERRAINS.has(patch.terrain) &&
        isCoordinate(patch.center) &&
        isCoordinateInBounds(layout, patch.center) &&
        isPositiveSafeInteger(patch.radiusColumns) &&
        patch.radiusColumns <= layout.width &&
        isPositiveSafeInteger(patch.radiusRows) &&
        patch.radiusRows <= layout.height,
    );
  if (!patchesValid) {
    reasons.add("invalid_terrain_patch");
  }

  const teeValid =
    dimensionsValid &&
    isCoordinate(layout.tee) &&
    isCoordinateInBounds(layout, layout.tee);
  const holeValid =
    dimensionsValid &&
    isCoordinate(layout.hole) &&
    isCoordinateInBounds(layout, layout.hole);
  const treesValid =
    treesAreArray &&
    dimensionsValid &&
    trees.every(
      (tree) => isCoordinate(tree) && isCoordinateInBounds(layout, tree),
    );
  const regionCollectionSizeValid =
    slopeRegionsAreArray &&
    slopeRegions.length >= MINIMUM_SLOPE_REGIONS &&
    slopeRegions.length <= MAXIMUM_SLOPE_REGIONS;
  const slopeRegionsValid =
    regionCollectionSizeValid &&
    dimensionsValid &&
    slopeRegions.every(
      (region) =>
        region !== null &&
        typeof region === "object" &&
        GOLF_DIRECTIONS.includes(region.direction) &&
        Array.isArray(region.cells) &&
        region.cells.length >= MINIMUM_SLOPE_REGION_POINTS &&
        region.cells.length <= MAXIMUM_SLOPE_REGION_POINTS &&
        [...region.cells].every(
          (cell) =>
            isCoordinate(cell) && isCoordinateInBounds(layout, cell),
        ),
    );
  const slopeCells = slopeRegionsValid
    ? slopeRegions.flatMap(({ cells }) => [...cells])
    : [];

  if (!teeValid || !holeValid || !treesValid || !slopeRegionsValid) {
    reasons.add("invalid_point_feature");
  }
  if (hasLegacySlopes) {
    reasons.add("invalid_slope_region");
  }
  if (
    !slopeRegionsAreArray ||
    slopeRegions.length < MINIMUM_SLOPE_REGIONS
  ) {
    reasons.add("insufficient_slope_regions");
  }
  if (!slopeRegionsValid) {
    reasons.add("invalid_slope_region");
  }

  if (teeValid && holeValid) {
    const { minimum, maximum } = separationBounds(expectedPar);
    const separation = chebyshevDistance(layout.tee, layout.hole);
    if (
      layout.tee.row >= layout.hole.row ||
      separation < minimum ||
      separation > maximum
    ) {
      reasons.add("invalid_endpoint_placement");
    }
  }

  if (teeValid && holeValid && treesValid && slopeRegionsValid) {
    const pointKeys = [
      coordinateKey(layout.tee),
      coordinateKey(layout.hole),
      ...trees.map(coordinateKey),
      ...slopeCells.map(coordinateKey),
    ];
    if (new Set(pointKeys).size !== pointKeys.length) {
      reasons.add("duplicate_point_feature");
    }

    if (
      [...trees, ...slopeCells].some(
        (feature) =>
          chebyshevDistance(feature, layout.tee) <
            MINIMUM_ENDPOINT_CLEARANCE ||
          chebyshevDistance(feature, layout.hole) <
            MINIMUM_ENDPOINT_CLEARANCE,
      )
    ) {
      reasons.add("feature_too_close_to_endpoint");
    }
  }

  if (new Set(trees.filter(isCoordinate).map(coordinateKey)).size < MINIMUM_TREES) {
    reasons.add("insufficient_trees");
  }
  if (new Set(slopeCells.map(coordinateKey)).size < MINIMUM_SLOPES) {
    reasons.add("insufficient_slopes");
  }

  if (dimensionsValid && patchesValid) {
    const terrainCounts = countEffectiveTerrain(layout);
    if (terrainCounts.fairway < MINIMUM_FAIRWAY_POINTS) {
      reasons.add("insufficient_fairway");
    }
    if (terrainCounts.sand < MINIMUM_SAND_POINTS) {
      reasons.add("insufficient_sand");
    }
    if (terrainCounts.water < MINIMUM_WATER_POINTS) {
      reasons.add("insufficient_water");
    }
    if (teeValid && ordinaryTerrainAt(layout, layout.tee) !== "rough") {
      reasons.add("tee_not_on_rough");
    }
    if (
      holeValid &&
      (ordinaryTerrainAt(layout, layout.hole) === "water" ||
        trees.some(
          (tree) => isCoordinate(tree) && sameCoordinate(tree, layout.hole),
        ))
    ) {
      reasons.add("illegal_hole");
    }
  }

  if (dimensionsValid && patchesValid && treesValid && slopeRegionsValid) {
    const invalidRegion = slopeRegions.some(
      ({ cells }) =>
        !hasCanonicalSlopeCellOrder(cells) ||
        !isConnectedSlopeRegion(cells) ||
        !hasOccupiedTwoByTwoBlock(cells) ||
        cells.some((cell) => {
          const terrain = ordinaryTerrainAt(layout, cell);
          return terrain === "water" || terrain === "sand";
        }),
    );
    if (invalidRegion) {
      reasons.add("invalid_slope_region");
    }

    if (
      slopeCells.some(
        (cell) => traceGolfSlopeChain(layout, cell) === null,
      )
    ) {
      reasons.add("invalid_slope_exit");
    }
  }

  return [...reasons];
}

function isConnectedSlopeRegion(cells: readonly GolfCoordinate[]): boolean {
  if (cells.length === 0) {
    return false;
  }

  const visited = new Set([coordinateKey(cells[0])]);
  const queue = [cells[0]];
  let cursor = 0;
  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    for (const cell of cells) {
      const key = coordinateKey(cell);
      if (!visited.has(key) && manhattanDistance(current, cell) === 1) {
        visited.add(key);
        queue.push(cell);
      }
    }
  }
  return visited.size === cells.length;
}

function hasOccupiedTwoByTwoBlock(
  cells: readonly GolfCoordinate[],
): boolean {
  const keys = new Set(cells.map(coordinateKey));
  return cells.some(({ column, row }) =>
    [
      `${column + 1},${row}`,
      `${column},${row + 1}`,
      `${column + 1},${row + 1}`,
    ].every((key) => keys.has(key)),
  );
}

function hasCanonicalSlopeCellOrder(
  cells: readonly GolfCoordinate[],
): boolean {
  for (let index = 1; index < cells.length; index += 1) {
    const previous = cells[index - 1];
    const current = cells[index];
    if (
      previous.row > current.row ||
      (previous.row === current.row && previous.column >= current.column)
    ) {
      return false;
    }
  }
  return true;
}

function manhattanDistance(
  first: GolfCoordinate,
  second: GolfCoordinate,
): number {
  return (
    Math.abs(first.column - second.column) +
    Math.abs(first.row - second.row)
  );
}

/**
 * Dice Golf can always fall back to a one-space putt, so a putt-connected route
 * is what guarantees the hole is completable in that mode.
 */
function hasPuttOnlyRoute(layout: GolfHoleLayout): boolean {
  const visited = new Set([coordinateKey(layout.tee)]);
  const queue = [layout.tee];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;

    for (const stroke of enumerateSpeedGolfStrokes(
      layout,
      current,
      PUTTER_ONLY,
    )) {
      if (stroke.completesHole) {
        return true;
      }

      const landingKey = coordinateKey(stroke.resolvedLanding);
      if (!visited.has(landingKey)) {
        visited.add(landingKey);
        queue.push(stroke.resolvedLanding);
      }
    }
  }

  return false;
}

function countEffectiveTerrain(
  layout: GolfHoleLayout,
): Readonly<Record<GolfTerrainPatch["terrain"], number>> {
  const counts = { fairway: 0, sand: 0, water: 0 };

  for (let row = 0; row < layout.height; row += 1) {
    for (let column = 0; column < layout.width; column += 1) {
      const terrain = ordinaryTerrainAt(layout, { column, row });
      if (terrain !== "rough") {
        counts[terrain] += 1;
      }
    }
  }

  return counts;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function retryExhausted(
  identity: GolfCourseIdentity,
  holeNumber: number,
  attempts: number,
): GolfGenerationFailure {
  return {
    code: "retry_exhausted",
    seed: identity.seed,
    holeNumber,
    par: identity.par,
    attempts,
    message: `Unable to generate Golf hole ${holeNumber} at Par ${identity.par} for seed "${identity.seed}" after ${attempts} attempts.`,
  };
}

function timeBudgetExhausted(
  identity: GolfCourseIdentity,
  holeNumber: number,
  attempts: number,
  elapsedMs: number,
): GolfGenerationFailure {
  return {
    code: "time_budget_exhausted",
    seed: identity.seed,
    holeNumber,
    par: identity.par,
    attempts,
    elapsedMs,
    message: `Golf hole ${holeNumber} at Par ${identity.par} ran out of time after ${attempts} attempts.`,
  };
}

function validateIdentity(identity: GolfCourseIdentity): void {
  if (!isGolfGeneratorVersion(identity.generatorVersion as number)) {
    throw new RangeError(
      `Unsupported Golf generator version ${String(identity.generatorVersion)}.`,
    );
  }
  assertGolfPar(identity.par);
  if (!isGolfHoleCount(identity.holeCount)) {
    throw new RangeError("Golf hole count must be 1, 3, 6, or 9.");
  }
  if (typeof identity.seed !== "string") {
    throw new RangeError("Golf seed must be a string.");
  }

  const expectedCourseCode =
    `g${identity.generatorVersion}-p${identity.par}` +
    `-h${identity.holeCount}:${identity.seed}`;
  if (identity.courseCode !== expectedCourseCode) {
    throw new RangeError(
      "Golf course code must exactly match its generator identity.",
    );
  }

  // The seed itself still has to satisfy the printable-seed contract.
  const parsedIdentity = parseGolfCourseInput(
    expectedCourseCode,
    identity.par,
    identity.holeCount,
  );
  if (!parsedIdentity.ok || parsedIdentity.value.seed !== identity.seed) {
    throw new RangeError(
      "Golf seed must be valid and canonically normalized.",
    );
  }
}

function assertGolfPar(value: number): asserts value is GolfPar {
  if (!isGolfPar(value)) {
    throw new RangeError("Golf par must be 3, 4, or 5.");
  }
}

function assertMaxAttempts(value: number): void {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_GENERATION_ATTEMPTS
  ) {
    throw new RangeError(
      `Golf maximum attempts must be a safe integer from 0 through ${MAX_GENERATION_ATTEMPTS}.`,
    );
  }
}

function assertPositiveSafeInteger(value: number, label: string): void {
  if (!isPositiveSafeInteger(value)) {
    throw new RangeError(`${label} must be a positive safe integer.`);
  }
}

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function isCoordinate(value: unknown): value is GolfCoordinate {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const coordinate = value as Partial<GolfCoordinate>;
  return (
    Number.isSafeInteger(coordinate.column) &&
    Number.isSafeInteger(coordinate.row)
  );
}

function isCoordinateInBounds(
  layout: Pick<GolfHoleLayout, "width" | "height">,
  coordinate: GolfCoordinate,
): boolean {
  return (
    coordinate.column >= 0 &&
    coordinate.column < layout.width &&
    coordinate.row >= 0 &&
    coordinate.row < layout.height
  );
}
