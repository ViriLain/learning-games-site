import type { Result } from "../result";
import {
  createSeededRandom,
  type RandomSource,
} from "../random";
import { GOLF_DIRECTIONS, enumerateSpeedGolfStrokes } from "./rules";
import { deriveGolfHoleSeed, parseGolfCourseInput } from "./seed";
import { solveGolfHole } from "./solver";
import {
  coordinateKey,
  isInBounds,
  pointInPatch,
  sameCoordinate,
} from "./terrain";
import type {
  GolfCandidateFeatureIssue,
  GolfCandidateRejection,
  GolfCoordinate,
  GolfCourse,
  GolfCourseIdentity,
  GolfDirection,
  GolfGenerationFailure,
  GolfGenerationResult,
  GolfHole,
  GolfHoleLayout,
  GolfPar,
  GolfSlope,
  GolfStroke,
  GolfTerrain,
  GolfTerrainPatch,
} from "./types";

const MAX_GENERATION_ATTEMPTS = 250;
const DEFAULT_MAX_ATTEMPTS = MAX_GENERATION_ATTEMPTS;
const DEFAULT_SOLVER_NODE_BUDGET = 1_000;

const DIMENSIONS_BY_PAR: Readonly<
  Record<GolfPar, Readonly<{ width: number; height: number }>>
> = {
  3: { width: 13, height: 17 },
  4: { width: 15, height: 21 },
  5: { width: 17, height: 25 },
};

const DIRECTION_DELTAS: Readonly<
  Record<GolfDirection, Readonly<GolfCoordinate>>
> = {
  N: { column: 0, row: 1 },
  NE: { column: 1, row: 1 },
  E: { column: 1, row: 0 },
  SE: { column: 1, row: -1 },
  S: { column: 0, row: -1 },
  SW: { column: -1, row: -1 },
  W: { column: -1, row: 0 },
  NW: { column: -1, row: 1 },
};

const TERRAIN_PRECEDENCE: Readonly<Record<GolfTerrain, number>> = {
  rough: 0,
  fairway: 1,
  sand: 2,
  water: 3,
};

const PATCH_TERRAINS = new Set<GolfTerrainPatch["terrain"]>([
  "fairway",
  "sand",
  "water",
]);
const DIRECTION_SET = new Set<GolfDirection>(GOLF_DIRECTIONS);

export function validateGolfCandidate(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
  solverNodeBudget: number = DEFAULT_SOLVER_NODE_BUDGET,
): Result<readonly GolfStroke[], GolfCandidateRejection> {
  assertGolfPar(expectedPar);
  assertPositiveSafeInteger(
    solverNodeBudget,
    "Golf solver node budget",
  );

  const reasons = validateStaticFeatures(layout, expectedPar);
  if (reasons.length > 0) {
    return {
      ok: false,
      error: {
        code: "invalid_features",
        reasons,
      },
    };
  }

  if (!hasPuttOnlyRoute(layout)) {
    return {
      ok: false,
      error: {
        code: "invalid_features",
        reasons: ["no_putt_route"],
      },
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

  return {
    ok: true,
    value: solution,
  };
}

export function generateGolfCourse(
  identity: GolfCourseIdentity,
  maxAttempts: number = DEFAULT_MAX_ATTEMPTS,
  solverNodeBudget: number = DEFAULT_SOLVER_NODE_BUDGET,
): GolfGenerationResult {
  validateIdentity(identity);
  assertMaxAttempts(maxAttempts);
  assertPositiveSafeInteger(
    solverNodeBudget,
    "Golf solver node budget",
  );

  switch (identity.generatorVersion as number) {
    case 1:
      return generateVersionOneCourse(
        identity,
        maxAttempts,
        solverNodeBudget,
      );
    default:
      throw new RangeError(
        `Unsupported Golf generator version ${String(identity.generatorVersion)}.`,
      );
  }
}

function generateVersionOneCourse(
  identity: GolfCourseIdentity,
  maxAttempts: number,
  solverNodeBudget: number,
): GolfGenerationResult {
  const holes: GolfHole[] = [];

  for (let holeNumber = 1; holeNumber <= identity.holeCount; holeNumber += 1) {
    const random = createSeededRandom(
      deriveGolfHoleSeed(identity.seed, holeNumber),
    );
    let acceptedHole: GolfHole | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const layout = buildVersionOneCandidate(identity.par, random);
      const validation = validateGolfCandidate(
        layout,
        identity.par,
        solverNodeBudget,
      );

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
        error: retryExhausted(identity, holeNumber, maxAttempts),
      };
    }

    holes.push(acceptedHole);
  }

  const course: GolfCourse = {
    ...identity,
    holes,
  };
  return {
    ok: true,
    value: course,
  };
}

function buildVersionOneCandidate(
  par: GolfPar,
  random: RandomSource,
): GolfHoleLayout {
  const { width, height } = DIMENSIONS_BY_PAR[par];
  const routeOnLeft = random.int(0, 1) === 0;
  const routeColumn = routeOnLeft ? 2 : width - 3;
  const tee = {
    column: routeColumn,
    row: random.int(1, 2),
  };
  const separation = random.int(3 * par - 2, 3 * par);
  const hole = {
    column: routeColumn,
    row: tee.row + separation,
  };
  const oppositeColumn = routeOnLeft ? width - 2 : 1;
  const terrainPatches: readonly GolfTerrainPatch[] = [
    {
      terrain: "fairway",
      center: {
        column: oppositeColumn,
        row: tee.row + random.int(0, 2),
      },
      radiusColumns: 1,
      radiusRows: 1,
    },
    {
      terrain: "sand",
      center: {
        column: routeOnLeft ? width - 5 : 4,
        row: height - 6,
      },
      radiusColumns: 1,
      radiusRows: 1,
    },
    {
      terrain: "water",
      center: {
        column: oppositeColumn,
        row: height - 2,
      },
      radiusColumns: 1,
      radiusRows: 1,
    },
  ];
  const protectedKeys = routeKeys(tee, hole);
  const featurelessLayout: GolfHoleLayout = {
    width,
    height,
    tee,
    hole,
    terrainPatches,
    trees: [],
    slopes: [],
    par,
  };
  const offRouteRough = allCoordinates(featurelessLayout).filter(
    (coordinate) =>
      !protectedKeys.has(coordinateKey(coordinate)) &&
      Math.abs(coordinate.column - routeColumn) >= 4 &&
      chebyshevDistance(coordinate, tee) >= 2 &&
      chebyshevDistance(coordinate, hole) >= 2 &&
      ordinaryTerrainAt(featurelessLayout, coordinate) === "rough",
  );
  const trees = random.shuffle(offRouteRough).slice(0, 4);
  const treeKeys = new Set(trees.map(coordinateKey));
  const slopes = chooseSlope(
    featurelessLayout,
    random,
    offRouteRough,
    protectedKeys,
    treeKeys,
  );

  return {
    ...featurelessLayout,
    trees,
    slopes,
  };
}

function chooseSlope(
  layout: GolfHoleLayout,
  random: RandomSource,
  candidates: readonly GolfCoordinate[],
  protectedKeys: ReadonlySet<string>,
  treeKeys: ReadonlySet<string>,
): readonly GolfSlope[] {
  for (const position of random.shuffle(candidates)) {
    const positionKey = coordinateKey(position);
    if (treeKeys.has(positionKey)) {
      continue;
    }

    for (const direction of random.shuffle(GOLF_DIRECTIONS)) {
      const exit = move(position, direction);
      const exitKey = coordinateKey(exit);
      if (
        isInBounds(layout, exit) &&
        !protectedKeys.has(exitKey) &&
        !treeKeys.has(exitKey) &&
        ordinaryTerrainAt(layout, exit) !== "water"
      ) {
        return [{ position, direction }];
      }
    }
  }

  throw new Error("Golf generator could not place a valid slope.");
}

function validateStaticFeatures(
  layout: GolfHoleLayout,
  expectedPar: GolfPar,
): readonly GolfCandidateFeatureIssue[] {
  const reasons = new Set<GolfCandidateFeatureIssue>();
  const dimensions = DIMENSIONS_BY_PAR[expectedPar];
  const dimensionsValid =
    isPositiveSafeInteger(layout.width) &&
    isPositiveSafeInteger(layout.height);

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

  const terrainPatches = Array.isArray(layout.terrainPatches)
    ? layout.terrainPatches
    : [];
  const trees = Array.isArray(layout.trees) ? layout.trees : [];
  const slopes = Array.isArray(layout.slopes) ? layout.slopes : [];
  const patchesValid =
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

  if (
    !Array.isArray(layout.terrainPatches) ||
    !patchesValid
  ) {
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
    Array.isArray(layout.trees) &&
    trees.every(
      (tree) =>
        isCoordinate(tree) &&
        dimensionsValid &&
        isCoordinateInBounds(layout, tree),
    );
  const slopesValid =
    Array.isArray(layout.slopes) &&
    slopes.every(
      (slope) =>
        slope !== null &&
        typeof slope === "object" &&
        isCoordinate(slope.position) &&
        dimensionsValid &&
        isCoordinateInBounds(layout, slope.position) &&
        DIRECTION_SET.has(slope.direction),
    );

  if (!teeValid || !holeValid || !treesValid || !slopesValid) {
    reasons.add("invalid_point_feature");
  }

  if (teeValid && holeValid) {
    const separation = chebyshevDistance(layout.tee, layout.hole);
    if (
      layout.tee.row >= layout.hole.row ||
      separation < 3 * expectedPar - 2 ||
      separation > 3 * expectedPar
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

    for (const feature of [
      ...trees,
      ...slopes.map(({ position }) => position),
    ]) {
      if (
        chebyshevDistance(feature, layout.tee) < 2 ||
        chebyshevDistance(feature, layout.hole) < 2
      ) {
        reasons.add("feature_too_close_to_endpoint");
        break;
      }
    }
  }

  if (new Set(trees.filter(isCoordinate).map(coordinateKey)).size < 4) {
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
            DIRECTION_SET.has(slope.direction),
        )
        .map(({ position }) => coordinateKey(position)),
    ).size < 1
  ) {
    reasons.add("insufficient_slopes");
  }

  if (dimensionsValid && patchesValid) {
    const terrainCounts = countEffectiveTerrain(layout);
    if (terrainCounts.fairway < 5) {
      reasons.add("insufficient_fairway");
    }
    if (terrainCounts.sand < 2) {
      reasons.add("insufficient_sand");
    }
    if (terrainCounts.water < 3) {
      reasons.add("insufficient_water");
    }

    if (
      teeValid &&
      ordinaryTerrainAt(layout, layout.tee) !== "rough"
    ) {
      reasons.add("tee_not_on_rough");
    }
    if (
      holeValid &&
      (ordinaryTerrainAt(layout, layout.hole) === "water" ||
        trees.some(
          (tree) =>
            isCoordinate(tree) && sameCoordinate(tree, layout.hole),
        ))
    ) {
      reasons.add("illegal_hole");
    }
  }

  if (
    dimensionsValid &&
    patchesValid &&
    treesValid &&
    slopesValid
  ) {
    const slopeKeys = new Set(
      slopes.map(({ position }) => coordinateKey(position)),
    );
    for (const slope of slopes) {
      const exit = move(slope.position, slope.direction);
      if (
        !isCoordinateInBounds(layout, exit) ||
        trees.some((tree) => sameCoordinate(tree, exit)) ||
        ordinaryTerrainAt(layout, exit) === "water" ||
        slopeKeys.has(coordinateKey(exit))
      ) {
        reasons.add("invalid_slope_exit");
        break;
      }
    }
  }

  return [...reasons];
}

function hasPuttOnlyRoute(layout: GolfHoleLayout): boolean {
  const teeKey = coordinateKey(layout.tee);
  const visited = new Set([teeKey]);
  const queue = [layout.tee];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;

    for (const stroke of enumerateSpeedGolfStrokes(layout, current)) {
      if (stroke.club !== "putter") {
        continue;
      }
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
): Readonly<Record<Exclude<GolfTerrain, "rough">, number>> {
  const counts = {
    fairway: 0,
    sand: 0,
    water: 0,
  };

  for (const coordinate of allCoordinates(layout)) {
    const terrain = ordinaryTerrainAt(layout, coordinate);
    if (terrain !== "rough") {
      counts[terrain] += 1;
    }
  }

  return counts;
}

function ordinaryTerrainAt(
  layout: GolfHoleLayout,
  coordinate: GolfCoordinate,
): GolfTerrain {
  let terrain: GolfTerrain = "rough";
  for (const patch of layout.terrainPatches) {
    if (
      pointInPatch(coordinate, patch) &&
      TERRAIN_PRECEDENCE[patch.terrain] > TERRAIN_PRECEDENCE[terrain]
    ) {
      terrain = patch.terrain;
    }
  }
  return terrain;
}

function allCoordinates(
  layout: Pick<GolfHoleLayout, "width" | "height">,
): readonly GolfCoordinate[] {
  const coordinates: GolfCoordinate[] = [];
  for (let row = 0; row < layout.height; row += 1) {
    for (let column = 0; column < layout.width; column += 1) {
      coordinates.push({ column, row });
    }
  }
  return coordinates;
}

function routeKeys(
  tee: GolfCoordinate,
  hole: GolfCoordinate,
): ReadonlySet<string> {
  const keys = new Set<string>();
  for (let row = tee.row; row <= hole.row; row += 1) {
    keys.add(coordinateKey({ column: tee.column, row }));
  }
  return keys;
}

function move(
  coordinate: GolfCoordinate,
  direction: GolfDirection,
): GolfCoordinate {
  const delta = DIRECTION_DELTAS[direction];
  return {
    column: coordinate.column + delta.column,
    row: coordinate.row + delta.row,
  };
}

function chebyshevDistance(
  first: GolfCoordinate,
  second: GolfCoordinate,
): number {
  return Math.max(
    Math.abs(first.column - second.column),
    Math.abs(first.row - second.row),
  );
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

function validateIdentity(identity: GolfCourseIdentity): void {
  if ((identity.generatorVersion as number) !== 1) {
    throw new RangeError(
      `Unsupported Golf generator version ${String(identity.generatorVersion)}.`,
    );
  }
  assertGolfPar(identity.par);
  if (
    identity.holeCount !== 1 &&
    identity.holeCount !== 3 &&
    identity.holeCount !== 6 &&
    identity.holeCount !== 9
  ) {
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

  const parsedIdentity = parseGolfCourseInput(
    expectedCourseCode,
    identity.par,
    identity.holeCount,
  );
  if (
    !parsedIdentity.ok ||
    parsedIdentity.value.seed !== identity.seed ||
    parsedIdentity.value.courseCode !== expectedCourseCode
  ) {
    throw new RangeError(
      "Golf seed must be valid, trimmed, and NFC-normalized.",
    );
  }
}

function assertGolfPar(value: number): asserts value is GolfPar {
  if (!isGolfPar(value)) {
    throw new RangeError("Golf par must be 3, 4, or 5.");
  }
}

function isGolfPar(value: number): value is GolfPar {
  return value === 3 || value === 4 || value === 5;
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
