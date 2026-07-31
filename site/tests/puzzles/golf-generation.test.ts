import { describe, expect, it } from "vitest";

import {
  generateGolfCourse,
  validateGolfCandidate,
  validateVersionTwoGolfCandidate,
} from "../../lib/puzzles/golf/generate";
import {
  enumerateSpeedGolfStrokes,
  traceGolfSlopeChain,
} from "../../lib/puzzles/golf/rules";
import { hashGolfSeed } from "../../lib/puzzles/golf/seed";
import {
  GolfSearchBudgetExhausted,
  solveGolfHole,
} from "../../lib/puzzles/golf/solver";
import {
  coordinateKey,
  isInBounds,
  sameCoordinate,
  slopeAt,
  terrainAt,
  translate,
  treeAt,
} from "../../lib/puzzles/golf/terrain";
import type {
  GolfCandidateFeatureIssue,
  GolfCoordinate,
  GolfCourseIdentity,
  GolfDirection,
  GolfHole,
  GolfHoleLayout,
  GolfPar,
  GolfSlope,
  GolfTerrain,
  GolfTerrainPatch,
  GolfVersionOneHoleLayout,
  GolfVersionTwoHoleLayout,
} from "../../lib/puzzles/golf/types";

const dimensionsByPar = {
  3: { width: 13, height: 17 },
  4: { width: 15, height: 21 },
  5: { width: 17, height: 25 },
} as const;

const directionDeltas: Readonly<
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

function identity(
  par: GolfPar,
  holeCount: 1 | 3 | 6 | 9 = 1,
  seed = "family-night",
): GolfCourseIdentity {
  return {
    generatorVersion: 1,
    par,
    holeCount,
    seed,
    courseCode: `g1-p${par}-h${holeCount}:${seed}`,
  };
}

function versionTwoIdentity(
  par: GolfPar,
  holeCount: 1 | 3 | 6 | 9 = 1,
  seed = "family-night",
): GolfCourseIdentity {
  return {
    generatorVersion: 2,
    par,
    holeCount,
    seed,
    courseCode: `g2-p${par}-h${holeCount}:${seed}`,
  };
}

function patch(
  terrain: GolfTerrainPatch["terrain"],
  column: number,
  row: number,
): GolfTerrainPatch {
  return {
    terrain,
    center: { column, row },
    radiusColumns: 1,
    radiusRows: 1,
  };
}

function validPar3Layout(
  overrides: Partial<GolfVersionOneHoleLayout> = {},
): GolfVersionOneHoleLayout {
  return {
    width: 13,
    height: 17,
    tee: { column: 1, row: 1 },
    hole: { column: 1, row: 8 },
    terrainPatches: [
      patch("fairway", 10, 2),
      patch("sand", 9, 10),
      patch("water", 9, 14),
    ],
    trees: [
      { column: 6, row: 4 },
      { column: 8, row: 6 },
      { column: 10, row: 8 },
      { column: 11, row: 11 },
    ],
    slopes: [
      {
        position: { column: 6, row: 12 },
        direction: "E",
      },
    ],
    par: 3,
    ...overrides,
  };
}

function withSparseFirstSlot<T>(values: readonly T[]): readonly T[] {
  const sparseValues = new Array<T>(values.length);
  for (let index = 1; index < values.length; index += 1) {
    sparseValues[index] = values[index];
  }
  return sparseValues;
}

function wrongParLayout(): GolfHoleLayout {
  return {
    width: 15,
    height: 21,
    tee: { column: 1, row: 1 },
    hole: { column: 1, row: 11 },
    terrainPatches: [
      {
        terrain: "fairway",
        center: { column: 1, row: 4 },
        radiusColumns: 1,
        radiusRows: 1,
      },
      patch("sand", 10, 11),
      patch("water", 11, 17),
    ],
    trees: [
      { column: 7, row: 3 },
      { column: 9, row: 6 },
      { column: 12, row: 9 },
      { column: 13, row: 14 },
    ],
    slopes: [
      {
        position: { column: 7, row: 15 },
        direction: "E",
      },
    ],
    par: 4,
  };
}

function noPuttRouteLayout(): GolfHoleLayout {
  const tee = { column: 4, row: 4 };
  const waterPatches = [
    patch("water", 4, 6),
    patch("water", 4, 2),
    patch("water", 6, 4),
    patch("water", 2, 4),
    patch("water", 5, 5),
    patch("water", 5, 3),
    patch("water", 3, 5),
    patch("water", 3, 3),
  ];
  const blockedIronLandings = Object.values(directionDeltas).map(
    ({ column, row }) => ({
      column: tee.column + column * 3,
      row: tee.row + row * 3,
    }),
  );

  return {
    width: 13,
    height: 17,
    tee,
    hole: { column: 4, row: 11 },
    terrainPatches: [
      patch("fairway", 10, 2),
      patch("sand", 9, 10),
      ...waterPatches,
    ],
    trees: blockedIronLandings,
    slopes: [
      {
        position: { column: 9, row: 14 },
        direction: "E",
      },
    ],
    par: 3,
  };
}

function expectSuccess<T>(
  result: { readonly ok: true; readonly value: T } | { readonly ok: false },
): T {
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error("Expected Golf generation to succeed.");
  }
  return result.value;
}

function ordinaryTerrainAt(
  layout: GolfHoleLayout,
  coordinate: GolfCoordinate,
): GolfTerrain {
  return terrainAt(
    {
      ...layout,
      tee: { column: -1, row: -1 },
    },
    coordinate,
  ) as GolfTerrain;
}

function effectiveTerrainCount(
  layout: GolfHoleLayout,
  terrain: Exclude<GolfTerrain, "rough">,
): number {
  let count = 0;
  for (let row = 0; row < layout.height; row += 1) {
    for (let column = 0; column < layout.width; column += 1) {
      if (ordinaryTerrainAt(layout, { column, row }) === terrain) {
        count += 1;
      }
    }
  }
  return count;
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

function layoutSignature(layout: GolfHoleLayout): object {
  const shared = {
    width: layout.width,
    height: layout.height,
    tee: layout.tee,
    hole: layout.hole,
    terrainPatches: layout.terrainPatches,
    trees: layout.trees,
    par: layout.par,
  };
  return layout.slopeRegions === undefined
    ? { ...shared, slopes: layout.slopes }
    : { ...shared, slopeRegions: layout.slopeRegions };
}

function versionOneSlopes(layout: GolfHoleLayout): readonly GolfSlope[] {
  if (layout.slopes === undefined) {
    throw new Error("Expected a g1 point-slope layout.");
  }
  return layout.slopes;
}

function versionTwoLayout(layout: GolfHoleLayout): GolfVersionTwoHoleLayout {
  if (layout.slopeRegions === undefined) {
    throw new Error("Expected a g2 slope-region layout.");
  }
  return layout;
}

function hasPuttOnlyRoute(layout: GolfHoleLayout): boolean {
  const queue = [layout.tee];
  const visited = new Set([coordinateKey(layout.tee)]);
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

      const key = coordinateKey(stroke.resolvedLanding);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(stroke.resolvedLanding);
      }
    }
  }

  return false;
}

function solutionCrossesHazard(hole: GolfHole): boolean {
  let start = hole.tee;

  for (const stroke of hole.solution) {
    for (let step = 1; step <= stroke.requestedDistance; step += 1) {
      const traversed = translate(start, stroke.direction, step);
      if (traversed === null) {
        break;
      }
      if (
        terrainAt(hole, traversed) === "water" ||
        treeAt(hole, traversed)
      ) {
        return true;
      }
      if (sameCoordinate(traversed, hole.hole)) {
        break;
      }
    }

    start = stroke.resolvedLanding;
  }

  return false;
}

function solutionInteractsWithFeatures(hole: GolfHole): boolean {
  let start = hole.tee;

  for (const stroke of hole.solution) {
    const startTerrain = terrainAt(hole, start);
    if (
      startTerrain === "fairway" ||
      startTerrain === "sand" ||
      stroke.slopeRoll !== null
    ) {
      return true;
    }
    start = stroke.resolvedLanding;
  }

  return solutionCrossesHazard(hole);
}

function routeSignature(hole: GolfHole): string {
  return hole.solution
    .map(
      ({ club, direction, slopeRoll }) =>
        `${club}:${direction}:${slopeRoll ?? "-"}`,
    )
    .join("|");
}

describe("generateGolfCourse", () => {
  it("generates the same deep-equal course from the same literal identity", () => {
    const courseIdentity: GolfCourseIdentity = {
      generatorVersion: 1,
      par: 4,
      holeCount: 3,
      seed: "repeatable",
      courseCode: "g1-p4-h3:repeatable",
    };

    expect(generateGolfCourse(courseIdentity)).toEqual(
      generateGolfCourse(courseIdentity),
    );
  });

  it.each([3, 4, 5] as const)(
    "uses the exact Par %i grid dimensions",
    (par) => {
      const course = expectSuccess(generateGolfCourse(identity(par)));

      expect(course.holes[0]).toMatchObject(dimensionsByPar[par]);
    },
  );

  it.each([3, 4, 5] as const)(
    "retains an exact Par %i shortest solution",
    (par) => {
      const course = expectSuccess(generateGolfCourse(identity(par)));

      expect(course.holes[0].solution).toHaveLength(par);
      expect(solveGolfHole(course.holes[0])).toEqual(
        course.holes[0].solution,
      );
    },
  );

  it.each([3, 4, 5] as const)(
    "accepts Par %i holes only when every explicit layout invariant holds",
    (par) => {
      const hole = expectSuccess(generateGolfCourse(identity(par))).holes[0];
      const slopes = versionOneSlopes(hole);
      const pointFeatures = [
        hole.tee,
        hole.hole,
        ...hole.trees,
        ...slopes.map(({ position }) => position),
      ];
      const pointKeys = pointFeatures.map(coordinateKey);
      const endpointDistance = chebyshevDistance(hole.tee, hole.hole);

      expect(hole.par).toBe(par);
      expect(hole.tee.row).toBeLessThan(hole.hole.row);
      // Separations below the straight-line band are legal: those holes only
      // reach par by detouring around hazards.
      expect(endpointDistance).toBeGreaterThanOrEqual(3 * par - 4);
      expect(endpointDistance).toBeLessThanOrEqual(3 * par);
      expect(effectiveTerrainCount(hole, "fairway")).toBeGreaterThanOrEqual(5);
      expect(effectiveTerrainCount(hole, "sand")).toBeGreaterThanOrEqual(2);
      expect(effectiveTerrainCount(hole, "water")).toBeGreaterThanOrEqual(3);
      expect(hole.trees.length).toBeGreaterThanOrEqual(4);
      expect(slopes.length).toBeGreaterThanOrEqual(1);
      expect(pointFeatures.every((point) => isInBounds(hole, point))).toBe(
        true,
      );
      expect(new Set(pointKeys).size).toBe(pointKeys.length);
      expect(ordinaryTerrainAt(hole, hole.tee)).toBe("rough");
      expect(ordinaryTerrainAt(hole, hole.hole)).not.toBe("water");
      expect(treeAt(hole, hole.hole)).toBe(false);

      for (const point of [
        ...hole.trees,
        ...slopes.map(({ position }) => position),
      ]) {
        expect(chebyshevDistance(point, hole.tee)).toBeGreaterThanOrEqual(2);
        expect(chebyshevDistance(point, hole.hole)).toBeGreaterThanOrEqual(2);
      }

      for (const slope of slopes) {
        const delta = directionDeltas[slope.direction];
        const exit = {
          column: slope.position.column + delta.column,
          row: slope.position.row + delta.row,
        };

        expect(isInBounds(hole, exit)).toBe(true);
        expect(treeAt(hole, exit)).toBe(false);
        expect(ordinaryTerrainAt(hole, exit)).not.toBe("water");
        expect(
          slopes.some(({ position }) => sameCoordinate(position, exit)),
        ).toBe(false);
      }

      expect(hasPuttOnlyRoute(hole)).toBe(true);
      expect(hole.solution).toHaveLength(par);
    },
  );

  it.each([1, 3, 6, 9] as const)("honors a %i-hole identity", (holeCount) => {
    const course = expectSuccess(
      generateGolfCourse(identity(4, holeCount, `count-${holeCount}`)),
    );

    expect(course.holes).toHaveLength(holeCount);
    expect(course.holes.map(({ holeNumber }) => holeNumber)).toEqual(
      Array.from({ length: holeCount }, (_, index) => index + 1),
    );
  });

  it("keeps earlier holes stable when the requested count increases", () => {
    const three = expectSuccess(
      generateGolfCourse(identity(5, 3, "count-prefix")),
    );
    const nine = expectSuccess(
      generateGolfCourse(identity(5, 9, "count-prefix")),
    );

    expect(nine.holes.slice(0, 3)).toEqual(three.holes);
  });

  it("uses the seed to change the generated layout", () => {
    const first = expectSuccess(
      generateGolfCourse(identity(4, 1, "layout-seed-alpha")),
    );
    const second = expectSuccess(
      generateGolfCourse(identity(4, 1, "layout-seed-beta")),
    );

    expect(layoutSignature(first.holes[0])).not.toEqual(
      layoutSignature(second.holes[0]),
    );
  });

  it("derives independent layouts for different holes of one course", () => {
    const course = expectSuccess(
      generateGolfCourse(identity(4, 3, "independent-holes")),
    );

    expect(layoutSignature(course.holes[0])).not.toEqual(
      layoutSignature(course.holes[1]),
    );
  });

  it.each([
    ["generator version", { generatorVersion: 99 }],
    ["par", { par: 2 }],
    ["hole count", { holeCount: 2 }],
  ] as const)("rejects an invalid runtime %s", (_case, overrides) => {
    const malformed = {
      ...identity(3),
      ...overrides,
    } as unknown as GolfCourseIdentity;

    expect(() => generateGolfCourse(malformed)).toThrow(RangeError);
  });

  it.each([
    ["empty", ""],
    ["leading whitespace", " family-night"],
    ["trailing whitespace", "family-night "],
    ["control character", "family\u0000night"],
    ["non-NFC", "Cafe\u0301"],
    ["overlong", "x".repeat(65)],
  ])("rejects an %s runtime seed", (_case, seed) => {
    const malformed = {
      ...identity(3),
      seed,
      courseCode: `g1-p3-h1:${seed}`,
    };

    expect(() => generateGolfCourse(malformed)).toThrow(RangeError);
  });

  it.each([
    ["generator version", "g2-p3-h1:family-night"],
    ["seed", "g1-p3-h1:other-seed"],
    ["par", "g1-p4-h1:family-night"],
    ["hole count", "g1-p3-h3:family-night"],
  ])("rejects a course code with mismatched %s metadata", (_case, courseCode) => {
    const malformed = {
      ...identity(3),
      courseCode,
    };

    expect(() => generateGolfCourse(malformed)).toThrow(RangeError);
  });

  it("treats a course-code-shaped seed as literal seed data", () => {
    const nestedSeed = "g1-p3-h1:nested";
    const nestedIdentity = identity(3, 1, nestedSeed);
    const course = expectSuccess(generateGolfCourse(nestedIdentity));

    expect(course.seed).toBe(nestedSeed);
    expect(course.courseCode).toBe(`g1-p3-h1:${nestedSeed}`);
  });

  it.each([
    ["negative max attempts", { maxAttempts: -1 }],
    ["fractional max attempts", { maxAttempts: 1.5 }],
    ["above retry ceiling", { maxAttempts: 251 }],
    ["maximum safe max attempts", { maxAttempts: Number.MAX_SAFE_INTEGER }],
    ["unsafe max attempts", { maxAttempts: Number.MAX_SAFE_INTEGER + 1 }],
    ["zero solver budget", { solverNodeBudget: 0 }],
    ["negative solver budget", { solverNodeBudget: -1 }],
    ["fractional solver budget", { solverNodeBudget: 1.5 }],
    ["unsafe solver budget", { solverNodeBudget: Number.MAX_SAFE_INTEGER + 1 }],
    ["zero time budget", { timeBudgetMs: 0 }],
    ["negative time budget", { timeBudgetMs: -1 }],
  ] as const)("rejects %s", (_case, options) => {
    expect(() => generateGolfCourse(identity(3), options)).toThrow(RangeError);
  });

  it("allows the documented maximum of 250 attempts", () => {
    expect(generateGolfCourse(identity(3), { maxAttempts: 250 }).ok).toBe(true);
  });

  it("returns typed retry exhaustion without making an attempt", () => {
    expect(
      generateGolfCourse(identity(5, 9, "no-attempts"), { maxAttempts: 0 }),
    ).toEqual({
      ok: false,
      error: {
        code: "retry_exhausted",
        seed: "no-attempts",
        holeNumber: 1,
        par: 5,
        attempts: 0,
        message:
          'Unable to generate Golf hole 1 at Par 5 for seed "no-attempts" after 0 attempts.',
      },
    });
  });

  it("retries rejected candidates instead of accepting the first one built", () => {
    // This seed's first candidate fails validation; the search must continue.
    const retrying = identity(4, 1, "probe-1");

    expect(generateGolfCourse(retrying, { maxAttempts: 1 }).ok).toBe(false);
    expect(generateGolfCourse(retrying).ok).toBe(true);
  });

  it("stops with a typed time-budget failure before exhausting attempts", () => {
    const clockReadings = [0, 0, 10_000];
    let clockIndex = 0;
    const clock = () => clockReadings[clockIndex++] ?? 10_000;

    expect(
      generateGolfCourse(identity(4, 1, "probe-1"), {
        timeBudgetMs: 5_000,
        clock,
      }),
    ).toMatchObject({
      ok: false,
      error: {
        code: "time_budget_exhausted",
        seed: "probe-1",
        holeNumber: 1,
        par: 4,
        attempts: 1,
      },
    });
  });

  it("rejects a valid first candidate that finishes after the time deadline", () => {
    const courseIdentity = identity(3, 1, "deadline-first-2");
    const clockReadings = [0, 0, 5_001];
    let clockIndex = 0;
    const clock = () => clockReadings[clockIndex++] ?? 5_001;

    expect(
      generateGolfCourse(courseIdentity, { maxAttempts: 1, clock: () => 0 })
        .ok,
    ).toBe(true);
    expect(
      generateGolfCourse(courseIdentity, {
        maxAttempts: 1,
        timeBudgetMs: 5_000,
        clock,
      }),
    ).toMatchObject({
      ok: false,
      error: {
        code: "time_budget_exhausted",
        holeNumber: 1,
        attempts: 1,
      },
    });
  });

  it("does not start hole 2 after the whole-course deadline", () => {
    const clockReadings = [0, 0, 0, 5_001];
    let clockIndex = 0;
    const clock = () => clockReadings[clockIndex++] ?? 5_001;

    expect(
      generateGolfCourse(identity(3, 3, "deadline-first-2"), {
        maxAttempts: 1,
        timeBudgetMs: 5_000,
        clock,
      }),
    ).toEqual({
      ok: false,
      error: {
        code: "time_budget_exhausted",
        seed: "deadline-first-2",
        holeNumber: 2,
        par: 3,
        attempts: 0,
        elapsedMs: 5_001,
        message: "Golf hole 2 at Par 3 ran out of time after 0 attempts.",
      },
    });
    expect(clockIndex).toBe(4);
  });

  it.each(["family-night", "rainy:sunday", "Café"])(
    "generates the fixed corpus for seed %s at every supported par",
    (seed) => {
      for (const par of [3, 4, 5] as const) {
        const course = expectSuccess(generateGolfCourse(identity(par, 1, seed)));
        expect(course.holes[0].solution).toHaveLength(par);
      }
    },
  );

  it.each([3, 4, 5] as const)(
    "preserves route quality across the deterministic Par %i corpus",
    (par) => {
      const failures: string[] = [];
      const holes: GolfHole[] = [];

      for (let index = 0; index < 20; index += 1) {
        const seed = `quality-${par}-${index}`;
        const result = generateGolfCourse(identity(par, 1, seed));
        if (!result.ok) {
          failures.push(`${seed}: ${result.error.code}`);
          continue;
        }
        holes.push(result.value.holes[0]);
      }

      const turningRoutes = holes.filter(
        (hole) =>
          new Set(hole.solution.map(({ direction }) => direction)).size > 1,
      ).length;
      const featureInteractingRoutes = holes.filter(
        solutionInteractsWithFeatures,
      ).length;
      const uniqueRouteSignatures = new Set(holes.map(routeSignature)).size;

      expect(failures, `Par ${par} generation failures`).toEqual([]);
      expect(turningRoutes, `Par ${par} routes that change direction`).toBeGreaterThanOrEqual(
        14,
      );
      expect(
        featureInteractingRoutes,
        `Par ${par} routes that interact with terrain or point features`,
      ).toBeGreaterThanOrEqual(12);
      expect(
        uniqueRouteSignatures,
        `Par ${par} distinct club/direction/slope route signatures`,
      ).toBeGreaterThanOrEqual(16);
    },
  );

  it.each([
    [3, 1561611790],
    [4, 1366270748],
    [5, 3057883332],
  ] as const)(
    "locks the first released g1 Par %i course fingerprint",
    (par, expectedFingerprint) => {
      const course = expectSuccess(
        generateGolfCourse(identity(par, 3, `g1-lock-par-${par}`)),
      );

      expect(hashGolfSeed(JSON.stringify(course))).toBe(expectedFingerprint);
    },
  );

  it("does not silently dispatch an unsupported generator version to v1", () => {
    const unsupported = {
      ...identity(3),
      generatorVersion: 99,
    } as unknown as GolfCourseIdentity;

    expect(() => generateGolfCourse(unsupported)).toThrow(RangeError);
  });

  it("retains stable solver stroke metadata on each generated hole", () => {
    const hole = expectSuccess(
      generateGolfCourse(identity(5, 1, "metadata")),
    ).holes[0];

    expect(hole.solution).toEqual(solveGolfHole(hole));
    expect(hole.solution[0]).toEqual(
      expect.objectContaining({
        club: expect.any(String),
        direction: expect.any(String),
        requestedDistance: expect.any(Number),
        requestedLanding: {
          column: expect.any(Number),
          row: expect.any(Number),
        },
        resolvedLanding: {
          column: expect.any(Number),
          row: expect.any(Number),
        },
        slopeRoll: null,
        overshoot: expect.any(Boolean),
        completesHole: expect.any(Boolean),
      }),
    );
  });
});

describe("generateGolfCourse g2 slope topology", () => {
  it("generates a deeply deterministic g2 course without changing g1 dispatch", () => {
    const courseIdentity = versionTwoIdentity(4, 3, "repeatable-topology");

    expect(generateGolfCourse(courseIdentity)).toEqual(
      generateGolfCourse(courseIdentity),
    );
    expect(
      generateGolfCourse(identity(4, 3, "repeatable-topology")),
    ).not.toEqual(generateGolfCourse(courseIdentity));
  });

  it.each([
    [3, 4268168498],
    [4, 38827717],
    [5, 3337807653],
  ] as const)(
    "locks the first released g2 Par %i course fingerprint",
    (par, expectedFingerprint) => {
      const course = expectSuccess(
        generateGolfCourse(
          versionTwoIdentity(par, 3, `g2-lock-par-${par}`),
        ),
      );

      expect(hashGolfSeed(JSON.stringify(course))).toBe(expectedFingerprint);
    },
  );

  it.each([3, 4, 5] as const)(
    "builds broad, coherent, safe Par %i slope regions",
    (par) => {
      const hole = expectSuccess(
        generateGolfCourse(versionTwoIdentity(par, 1, `topology-${par}`)),
      ).holes[0];
      const regions = hole.slopeRegions;
      const chainLengths: number[] = [];

      expect(regions).toEqual(expect.any(Array));
      if (regions === undefined) {
        throw new Error("Expected a g2 hole to contain slope regions.");
      }
      expect(hole.slopes).toBeUndefined();
      expect(hole.solution).toHaveLength(par);
      expect(validateVersionTwoGolfCandidate(hole, par)).toEqual({
        ok: true,
        value: hole.solution,
      });
      expect(validateGolfCandidate(hole, par)).toEqual({
        ok: true,
        value: hole.solution,
      });

      for (const region of regions) {
        for (const cell of region.cells) {
          expect(ordinaryTerrainAt(hole, cell)).not.toBe("sand");
          expect(ordinaryTerrainAt(hole, cell)).not.toBe("water");
          const chain = traceGolfSlopeChain(hole, cell);
          expect(chain).not.toBeNull();
          if (chain === null) {
            continue;
          }
          chainLengths.push(chain.slopeRolls.length);
          expect(chain.slopeRolls.length).toBeGreaterThanOrEqual(1);
          expect(chain.slopeRolls.length).toBeLessThanOrEqual(3);
          if (!chain.completesHole) {
            expect(
              terrainAt(hole, chain.resolvedLanding) === "sand" ||
                slopeAt(hole, chain.resolvedLanding) === undefined,
            ).toBe(true);
          }
        }
      }

      expect(regions.length).toBeGreaterThanOrEqual(2);
      expect(chainLengths.some((length) => length > 1)).toBe(true);

      for (const [regionIndex, region] of regions.entries()) {
        expect(
          region.cells.length,
          `region ${regionIndex + 1} breadth`,
        ).toBeGreaterThanOrEqual(6);

        const visited = new Set([coordinateKey(region.cells[0])]);
        const queue = [region.cells[0]];
        let cursor = 0;
        while (cursor < queue.length) {
          const current = queue[cursor];
          cursor += 1;
          for (const cell of region.cells) {
            const key = coordinateKey(cell);
            if (
              !visited.has(key) &&
              Math.abs(current.column - cell.column) +
                Math.abs(current.row - cell.row) ===
                1
            ) {
              visited.add(key);
              queue.push(cell);
            }
          }
        }
        expect(
          visited.size,
          `region ${regionIndex + 1} connected cells`,
        ).toBe(
          region.cells.length,
        );

        const cellKeys = new Set(region.cells.map(coordinateKey));
        expect(
          region.cells.some(({ column, row }) =>
            [
              `${column + 1},${row}`,
              `${column},${row + 1}`,
              `${column + 1},${row + 1}`,
            ].every((key) => cellKeys.has(key)),
          ),
          `region ${regionIndex + 1} contains a broad 2 by 2 area`,
        ).toBe(true);
        expect(region.cells).toEqual(
          [...region.cells].sort(
            (first, second) =>
              first.row - second.row || first.column - second.column,
          ),
        );
      }
    },
  );

  it.each([3, 4, 5] as const)(
    "preserves procedural topology and route interaction across the Par %i corpus",
    (par) => {
      const failures: string[] = [];
      const holes: GolfHole[] = [];

      for (let index = 0; index < 20; index += 1) {
        const seed = `topology-quality-${par}-${index}`;
        const result = generateGolfCourse(versionTwoIdentity(par, 1, seed));
        if (!result.ok) {
          failures.push(`${seed}: ${result.error.code}`);
          continue;
        }
        holes.push(result.value.holes[0]);
      }

      const slopeInteractingRoutes = holes.filter((hole) =>
        hole.solution.some((stroke) => (stroke.slopeRolls?.length ?? 0) > 0),
      ).length;
      const uniqueTopologies = new Set(
        holes.map((hole) =>
          (hole.slopeRegions ?? [])
            .map(({ cells, direction }, regionIndex) =>
              cells
                .map(
                  ({ column, row }) =>
                    `${regionIndex + 1}:${column},${row}:${direction}`,
                )
                .join(","),
            )
            .join("|"),
        ),
      ).size;
      const generatedDirections = new Set(
        holes.flatMap((hole) =>
          (hole.slopeRegions ?? []).map(({ direction }) => direction),
        ),
      );

      expect(failures, `Par ${par} generation failures`).toEqual([]);
      expect(
        slopeInteractingRoutes,
        `Par ${par} shortest routes using a slope region`,
      ).toBe(20);
      expect(uniqueTopologies, `Par ${par} distinct slope topologies`).toBe(20);
      expect(
        [...generatedDirections].some((direction) => direction.length === 2),
        `Par ${par} includes diagonal downhill regions`,
      ).toBe(true);
    },
  );

  it("keeps earlier g2 holes stable when the requested count increases", () => {
    const three = expectSuccess(
      generateGolfCourse(versionTwoIdentity(5, 3, "topology-prefix")),
    );
    const nine = expectSuccess(
      generateGolfCourse(versionTwoIdentity(5, 9, "topology-prefix")),
    );

    expect(nine.holes.slice(0, 3)).toEqual(three.holes);
  });
});

describe("validateVersionTwoGolfCandidate", () => {
  const validCandidate = versionTwoLayout(
    expectSuccess(
      generateGolfCourse(versionTwoIdentity(3, 1, "validation-topology")),
    ).holes[0],
  );
  const firstRegion = validCandidate.slopeRegions[0];
  const secondRegion = validCandidate.slopeRegions[1];

  it.each([
    {
      malformedFeature: "missing slope-region collection",
      layout: {
        ...validCandidate,
        slopeRegions: undefined,
      } as unknown as GolfHoleLayout,
      reasons: [
        "invalid_point_feature",
        "insufficient_slope_regions",
        "invalid_slope_region",
      ],
    },
    {
      malformedFeature: "non-array slope-region collection",
      layout: {
        ...validCandidate,
        slopeRegions: {},
      } as unknown as GolfHoleLayout,
      reasons: [
        "invalid_point_feature",
        "insufficient_slope_regions",
        "invalid_slope_region",
      ],
    },
    {
      malformedFeature: "sparse slope-region collection",
      layout: {
        ...validCandidate,
        slopeRegions: withSparseFirstSlot(validCandidate.slopeRegions),
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "invalid_slope_region"],
    },
    {
      malformedFeature: "sparse slope-region cells",
      layout: {
        ...validCandidate,
        slopeRegions: [
          { ...firstRegion, cells: withSparseFirstSlot(firstRegion.cells) },
          ...validCandidate.slopeRegions.slice(1),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "invalid_slope_region"],
    },
    {
      malformedFeature: "overlapping slope-region cells",
      layout: {
        ...validCandidate,
        slopeRegions: [
          firstRegion,
          {
            ...secondRegion,
            cells: [firstRegion.cells[0], ...secondRegion.cells.slice(1)],
          },
          ...validCandidate.slopeRegions.slice(2),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["duplicate_point_feature"],
    },
    {
      malformedFeature: "skinny slope region",
      layout: {
        ...validCandidate,
        slopeRegions: [
          {
            direction: "E",
            cells: Array.from({ length: 6 }, (_, column) => ({
              column,
              row: 14,
            })),
          },
          ...validCandidate.slopeRegions.slice(1),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_slope_region"],
    },
    {
      malformedFeature: "too many slope regions",
      layout: {
        ...validCandidate,
        slopeRegions: [
          ...validCandidate.slopeRegions,
          firstRegion,
          secondRegion,
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "invalid_slope_region"],
    },
    {
      malformedFeature: "unknown region direction",
      layout: {
        ...validCandidate,
        slopeRegions: [
          { ...firstRegion, direction: "DOWN" },
          ...validCandidate.slopeRegions.slice(1),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "invalid_slope_region"],
    },
    {
      malformedFeature: "mixed g1 and g2 slope schemas",
      layout: {
        ...validCandidate,
        slopes: [{ position: { column: 0, row: 0 }, direction: "N" }],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_slope_region"],
    },
    {
      malformedFeature: "empty legacy slopes property on a g2 layout",
      layout: {
        ...validCandidate,
        slopes: [],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_slope_region"],
    },
    {
      malformedFeature: "noncanonical slope-region cell order",
      layout: {
        ...validCandidate,
        slopeRegions: [
          { ...firstRegion, cells: [...firstRegion.cells].reverse() },
          ...validCandidate.slopeRegions.slice(1),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_slope_region"],
    },
  ] satisfies readonly {
    malformedFeature: string;
    layout: GolfHoleLayout;
    reasons: readonly GolfCandidateFeatureIssue[];
  }[])(
    "returns typed reasons for $malformedFeature",
    ({ layout, reasons }) => {
      const result = validateVersionTwoGolfCandidate(layout, 3);
      expect(result.ok).toBe(false);
      if (result.ok) {
        return;
      }
      expect(result.error).toMatchObject({
        code: "invalid_features",
        reasons: expect.arrayContaining(reasons),
      });
    },
  );
});

describe("validateGolfCandidate", () => {
  it("rejects a feature-invalid candidate with typed reasons", () => {
    const result = validateGolfCandidate(
      validPar3Layout({
        terrainPatches: [],
        trees: [],
        slopes: [],
      }),
      3,
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid_features",
        reasons: expect.arrayContaining([
          "insufficient_fairway",
          "insufficient_sand",
          "insufficient_water",
          "insufficient_trees",
          "insufficient_slopes",
        ]),
      },
    });
  });

  const validCandidate = validPar3Layout();
  it.each([
    {
      malformedFeature: "non-array terrain patches",
      layout: {
        ...validCandidate,
        terrainPatches: {},
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_terrain_patch"],
    },
    {
      malformedFeature: "non-array trees",
      layout: {
        ...validCandidate,
        trees: {},
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "insufficient_trees"],
    },
    {
      malformedFeature: "non-array slopes",
      layout: {
        ...validCandidate,
        slopes: {},
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "insufficient_slopes"],
    },
    {
      malformedFeature: "unknown terrain patch discriminant",
      layout: {
        ...validCandidate,
        terrainPatches: [
          {
            ...validCandidate.terrainPatches[0],
            terrain: "lava",
          },
          ...validCandidate.terrainPatches.slice(1),
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_terrain_patch"],
    },
    {
      malformedFeature: "sparse terrain patches",
      layout: {
        ...validCandidate,
        terrainPatches: withSparseFirstSlot(validCandidate.terrainPatches),
      },
      reasons: ["invalid_terrain_patch"],
    },
    {
      malformedFeature: "sparse trees",
      layout: {
        ...validCandidate,
        trees: withSparseFirstSlot(validCandidate.trees),
      },
      reasons: ["invalid_point_feature", "insufficient_trees"],
    },
    {
      malformedFeature: "sparse slopes",
      layout: {
        ...validCandidate,
        slopes: withSparseFirstSlot(validCandidate.slopes),
      },
      reasons: ["invalid_point_feature", "insufficient_slopes"],
    },
    {
      malformedFeature: "null terrain-patch collection",
      layout: {
        ...validCandidate,
        terrainPatches: null,
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_terrain_patch"],
    },
    {
      malformedFeature: "primitive tree element",
      layout: {
        ...validCandidate,
        trees: [42, ...validCandidate.trees.slice(1)],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "insufficient_trees"],
    },
    {
      malformedFeature: "unknown slope direction",
      layout: {
        ...validCandidate,
        slopes: [
          {
            ...validCandidate.slopes[0],
            direction: "UP",
          },
        ],
      } as unknown as GolfHoleLayout,
      reasons: ["invalid_point_feature", "insufficient_slopes"],
    },
  ] satisfies readonly {
    malformedFeature: string;
    layout: GolfHoleLayout;
    reasons: readonly GolfCandidateFeatureIssue[];
  }[])(
    "returns typed invalid-feature reasons for $malformedFeature",
    ({ layout, reasons }) => {
      expect(validateGolfCandidate(layout, 3)).toEqual({
        ok: false,
        error: {
          code: "invalid_features",
          reasons,
        },
      });
    },
  );

  it.each(
    [
      {
        invariant: "exact dimensions",
        layout: validPar3Layout({
          width: 14,
        }),
        reasons: ["invalid_dimensions"],
      },
      {
        invariant: "matching par",
        layout: validPar3Layout({
          par: 4,
        }),
        reasons: ["invalid_par"],
      },
      {
        invariant: "effective fairway quota after sand precedence",
        layout: validPar3Layout({
          terrainPatches: [
            ...validCandidate.terrainPatches,
            patch("sand", 10, 2),
          ],
        }),
        reasons: ["insufficient_fairway"],
      },
      {
        invariant: "effective sand quota after water precedence",
        layout: validPar3Layout({
          terrainPatches: [
            ...validCandidate.terrainPatches,
            patch("water", 9, 10),
          ],
        }),
        reasons: ["insufficient_sand"],
      },
      {
        invariant: "effective water quota",
        layout: validPar3Layout({
          terrainPatches: validCandidate.terrainPatches.filter(
            ({ terrain }) => terrain !== "water",
          ),
        }),
        reasons: ["insufficient_water"],
      },
      {
        invariant: "duplicate point feature",
        layout: validPar3Layout({
          slopes: [
            {
              position: validCandidate.trees[0],
              direction: "E",
            },
          ],
        }),
        reasons: ["duplicate_point_feature"],
      },
      {
        invariant: "endpoint placement",
        layout: validPar3Layout({
          hole: { column: 1, row: 13 },
        }),
        reasons: ["invalid_endpoint_placement"],
      },
      {
        invariant: "tee underlying rough",
        layout: validPar3Layout({
          terrainPatches: [
            ...validCandidate.terrainPatches,
            patch("fairway", 1, 1),
          ],
        }),
        reasons: ["tee_not_on_rough"],
      },
      {
        invariant: "legal hole terrain",
        layout: validPar3Layout({
          terrainPatches: [
            ...validCandidate.terrainPatches,
            patch("water", 1, 8),
          ],
        }),
        reasons: ["illegal_hole"],
      },
      {
        invariant: "feature distance from endpoint",
        layout: validPar3Layout({
          slopes: [
            {
              position: { column: 2, row: 2 },
              direction: "E",
            },
          ],
        }),
        reasons: ["feature_too_close_to_endpoint"],
      },
      {
        invariant: "valid terrain patch geometry",
        layout: validPar3Layout({
          terrainPatches: [
            {
              ...validCandidate.terrainPatches[0],
              radiusColumns: 0,
            },
            ...validCandidate.terrainPatches.slice(1),
          ],
        }),
        reasons: ["invalid_terrain_patch"],
      },
      {
        invariant: "in-bounds point feature",
        layout: validPar3Layout({
          trees: [
            { column: 13, row: 4 },
            ...validCandidate.trees.slice(1),
          ],
        }),
        reasons: ["invalid_point_feature"],
      },
      {
        invariant: "well-formed point feature",
        layout: validPar3Layout({
          slopes: [
            {
              position: { column: 6.5, row: 12 },
              direction: "E",
            },
          ],
        }),
        reasons: ["invalid_point_feature", "insufficient_slopes"],
      },
      {
        invariant: "valid slope exit",
        layout: validPar3Layout({
          slopes: [
            {
              position: { column: 12, row: 12 },
              direction: "E",
            },
          ],
        }),
        reasons: ["invalid_slope_exit"],
      },
      {
        invariant: "minimum distinct tree quota",
        layout: validPar3Layout({
          trees: validCandidate.trees.slice(0, 3),
        }),
        reasons: ["insufficient_trees"],
      },
      {
        invariant: "minimum slope quota",
        layout: validPar3Layout({
          slopes: [],
        }),
        reasons: ["insufficient_slopes"],
      },
    ] satisfies readonly {
      invariant: string;
      layout: GolfHoleLayout;
      reasons: readonly GolfCandidateFeatureIssue[];
    }[],
  )("rejects an isolated invalid $invariant", ({ layout, reasons }) => {
    expect(validateGolfCandidate(layout, 3)).toEqual({
      ok: false,
      error: {
        code: "invalid_features",
        reasons,
      },
    });
  });

  it("rejects an otherwise valid candidate with no putt-only route", () => {
    expect(validateGolfCandidate(noPuttRouteLayout(), 3)).toEqual({
      ok: false,
      error: {
        code: "invalid_features",
        reasons: ["no_putt_route"],
      },
    });
  });

  it("reports the actual shortest route when it differs from expected par", () => {
    expect(validateGolfCandidate(wrongParLayout(), 4)).toEqual({
      ok: false,
      error: {
        code: "wrong_par",
        expectedPar: 4,
        actualPar: 3,
      },
    });
  });

  it("accepts an invariant-valid exact-par candidate", () => {
    const result = validateGolfCandidate(validPar3Layout(), 3);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(3);
    }
  });

  it("propagates solver budget exhaustion instead of relabeling it unsolvable", () => {
    expect(() => validateGolfCandidate(validPar3Layout(), 3, 1)).toThrow(
      GolfSearchBudgetExhausted,
    );
  });
});
