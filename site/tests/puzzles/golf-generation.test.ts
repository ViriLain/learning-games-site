import { describe, expect, it } from "vitest";

import {
  generateGolfCourse,
  validateGolfCandidate,
} from "../../lib/puzzles/golf/generate";
import { enumerateSpeedGolfStrokes } from "../../lib/puzzles/golf/rules";
import {
  GolfSearchBudgetExhausted,
  solveGolfHole,
} from "../../lib/puzzles/golf/solver";
import {
  coordinateKey,
  isInBounds,
  sameCoordinate,
  terrainAt,
  treeAt,
} from "../../lib/puzzles/golf/terrain";
import type {
  GolfCandidateFeatureIssue,
  GolfCoordinate,
  GolfCourseIdentity,
  GolfDirection,
  GolfHoleLayout,
  GolfPar,
  GolfTerrain,
  GolfTerrainPatch,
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
  overrides: Partial<GolfHoleLayout> = {},
): GolfHoleLayout {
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

function layoutSignature(layout: GolfHoleLayout): GolfHoleLayout {
  return {
    width: layout.width,
    height: layout.height,
    tee: layout.tee,
    hole: layout.hole,
    terrainPatches: layout.terrainPatches,
    trees: layout.trees,
    slopes: layout.slopes,
    par: layout.par,
  };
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
      const pointFeatures = [
        hole.tee,
        hole.hole,
        ...hole.trees,
        ...hole.slopes.map(({ position }) => position),
      ];
      const pointKeys = pointFeatures.map(coordinateKey);
      const endpointDistance = chebyshevDistance(hole.tee, hole.hole);

      expect(hole.par).toBe(par);
      expect(hole.tee.row).toBeLessThan(hole.hole.row);
      expect(endpointDistance).toBeGreaterThanOrEqual(3 * par - 2);
      expect(endpointDistance).toBeLessThanOrEqual(3 * par);
      expect(effectiveTerrainCount(hole, "fairway")).toBeGreaterThanOrEqual(5);
      expect(effectiveTerrainCount(hole, "sand")).toBeGreaterThanOrEqual(2);
      expect(effectiveTerrainCount(hole, "water")).toBeGreaterThanOrEqual(3);
      expect(hole.trees).toHaveLength(4);
      expect(hole.slopes.length).toBeGreaterThanOrEqual(1);
      expect(pointFeatures.every((point) => isInBounds(hole, point))).toBe(
        true,
      );
      expect(new Set(pointKeys).size).toBe(pointKeys.length);
      expect(ordinaryTerrainAt(hole, hole.tee)).toBe("rough");
      expect(ordinaryTerrainAt(hole, hole.hole)).not.toBe("water");
      expect(treeAt(hole, hole.hole)).toBe(false);

      for (const point of [
        ...hole.trees,
        ...hole.slopes.map(({ position }) => position),
      ]) {
        expect(chebyshevDistance(point, hole.tee)).toBeGreaterThanOrEqual(2);
        expect(chebyshevDistance(point, hole.hole)).toBeGreaterThanOrEqual(2);
      }

      for (const slope of hole.slopes) {
        const delta = directionDeltas[slope.direction];
        const exit = {
          column: slope.position.column + delta.column,
          row: slope.position.row + delta.row,
        };

        expect(isInBounds(hole, exit)).toBe(true);
        expect(treeAt(hole, exit)).toBe(false);
        expect(ordinaryTerrainAt(hole, exit)).not.toBe("water");
        expect(
          hole.slopes.some(({ position }) => sameCoordinate(position, exit)),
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
    ["generator version", { generatorVersion: 2 }],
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
    ["negative max attempts", -1, 1_000],
    ["fractional max attempts", 1.5, 1_000],
    ["above retry ceiling", 251, 1_000],
    ["maximum safe max attempts", Number.MAX_SAFE_INTEGER, 1_000],
    ["unsafe max attempts", Number.MAX_SAFE_INTEGER + 1, 1_000],
    ["zero solver budget", 1, 0],
    ["negative solver budget", 1, -1],
    ["fractional solver budget", 1, 1.5],
    ["unsafe solver budget", 1, Number.MAX_SAFE_INTEGER + 1],
  ] as const)(
    "rejects %s",
    (_case, maxAttempts, solverNodeBudget) => {
      expect(() =>
        generateGolfCourse(identity(3), maxAttempts, solverNodeBudget),
      ).toThrow(RangeError);
    },
  );

  it("allows the documented maximum of 250 attempts", () => {
    expect(generateGolfCourse(identity(3), 250).ok).toBe(true);
  });

  it("returns typed retry exhaustion without making an attempt", () => {
    expect(generateGolfCourse(identity(5, 9, "no-attempts"), 0)).toEqual({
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

  it.each(["family-night", "rainy:sunday", "Café"])(
    "generates the fixed corpus for seed %s at every supported par",
    (seed) => {
      for (const par of [3, 4, 5] as const) {
        const course = expectSuccess(generateGolfCourse(identity(par, 1, seed)));
        expect(course.holes[0].solution).toHaveLength(par);
      }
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
          hole: { column: 1, row: 7 },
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
