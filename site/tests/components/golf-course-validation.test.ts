import { describe, expect, it } from "vitest";

import { validateGolfCourseHoles } from "../../lib/puzzles/golf/course-validation";
import type { GolfCourse, GolfHole } from "../../lib/puzzles/golf/types";

type GolfCourseHoleData = Pick<
  GolfCourse,
  | "generatorVersion"
  | "par"
  | "holeCount"
  | "seed"
  | "courseCode"
  | "holes"
>;

function hole(holeNumber: number, par: GolfHole["par"] = 4): GolfHole {
  return {
    width: 15,
    height: 21,
    tee: { column: 1, row: 1 },
    hole: { column: 1, row: 9 },
    terrainPatches: [],
    trees: [],
    slopes: [],
    par,
    holeNumber,
    solution: [],
  };
}

function versionTwoHole(holeNumber: number): GolfHole {
  const { slopes, ...versionOneHole } = hole(holeNumber);
  if (!Array.isArray(slopes)) {
    throw new Error("Test g1 fixture must contain point slopes.");
  }
  return {
    ...versionOneHole,
    slopeRegions: [],
  } as GolfHole;
}

function course(overrides: Partial<GolfCourseHoleData> = {}) {
  const generatorVersion = overrides.generatorVersion ?? 1;
  const par = overrides.par ?? 4;
  const holeCount = overrides.holeCount ?? 3;
  const seed = overrides.seed ?? "course-validation";
  return {
    generatorVersion,
    par,
    holeCount,
    seed,
    courseCode:
      overrides.courseCode ??
      `g${generatorVersion}-p${par}-h${holeCount}:${seed}`,
    holes: [hole(1), hole(2), hole(3)],
    ...overrides,
  } as GolfCourseHoleData;
}

describe("validateGolfCourseHoles", () => {
  it("accepts a well-formed course", () => {
    expect(() => validateGolfCourseHoles(course())).not.toThrow();
  });

  it("accepts a g2 course only when every hole uses slopeRegions and omits slopes", () => {
    const holes = [versionTwoHole(1), versionTwoHole(2), versionTwoHole(3)];

    expect(() =>
      validateGolfCourseHoles(
        course({ generatorVersion: 2, holes }),
      ),
    ).not.toThrow();
  });

  it.each([
    [
      "a missing chain array",
      {
        slopeRoll: "N",
      },
      "must include slopeRolls when a chain fires.",
    ],
    [
      "a chain array when no chain fired",
      {
        slopeRoll: null,
        slopeRolls: ["N"],
      },
      "must omit slopeRolls when no chain fires.",
    ],
    [
      "an empty chain array",
      {
        slopeRoll: "N",
        slopeRolls: [],
      },
      "slopeRolls must contain 1 to 3 directions.",
    ],
    [
      "more than three forced directions",
      {
        slopeRoll: "N",
        slopeRolls: ["N", "N", "E", "E"],
      },
      "slopeRolls must contain 1 to 3 directions.",
    ],
    [
      "a scalar/array disagreement",
      {
        slopeRoll: "N",
        slopeRolls: ["E"],
      },
      "slopeRoll must match the first chained direction.",
    ],
  ] as const)("rejects g2 stroke metadata with %s", (_label, metadata, message) => {
    const stroke = {
      club: "putter",
      direction: "E",
      requestedDistance: 1,
      requestedLanding: { column: 2, row: 1 },
      resolvedLanding: { column: 2, row: 2 },
      overshoot: false,
      completesHole: false,
      ...metadata,
    };
    const malformed = course({
      generatorVersion: 2,
      holes: [
        { ...versionTwoHole(1), solution: [stroke] } as GolfHole,
        versionTwoHole(2),
        versionTwoHole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(malformed)).toThrow(message);
  });

  it("rejects sparse g2 chained direction arrays", () => {
    const sparseDirections = Array<"N">(1);
    const stroke = {
      club: "putter" as const,
      direction: "E" as const,
      requestedDistance: 1,
      requestedLanding: { column: 2, row: 1 },
      resolvedLanding: { column: 2, row: 2 },
      slopeRoll: "N" as const,
      slopeRolls: sparseDirections,
      overshoot: false,
      completesHole: false,
    };
    const malformed = course({
      generatorVersion: 2,
      holes: [
        { ...versionTwoHole(1), solution: [stroke] } as GolfHole,
        versionTwoHole(2),
        versionTwoHole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(malformed)).toThrow(
      "Golf course hole 1 stroke 0 slopeRolls must be a dense array.",
    );
  });

  it("rejects an oversized g2 slope chain before scanning its entries", () => {
    const stroke = {
      club: "putter" as const,
      direction: "E" as const,
      requestedDistance: 1,
      requestedLanding: { column: 2, row: 1 },
      resolvedLanding: { column: 2, row: 2 },
      slopeRoll: "N" as const,
      slopeRolls: Array.from({ length: 1_000_000 }, () => "N" as const),
      overshoot: false,
      completesHole: false,
    };
    const malformed = course({
      generatorVersion: 2,
      holes: [
        { ...versionTwoHole(1), solution: [stroke] } as GolfHole,
        versionTwoHole(2),
        versionTwoHole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(malformed)).toThrow(
      "Golf course hole 1 stroke 0 slopeRolls must contain 1 to 3 directions.",
    );
  });

  it("rejects slopeRolls on frozen g1 stroke metadata", () => {
    const malformed = course({
      holes: [
        {
          ...hole(1),
          solution: [
            {
              club: "putter",
              direction: "E",
              requestedDistance: 1,
              requestedLanding: { column: 2, row: 1 },
              resolvedLanding: { column: 2, row: 1 },
              slopeRoll: null,
              slopeRolls: [],
              overshoot: false,
              completesHole: false,
            },
          ],
        },
        hole(2),
        hole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(malformed)).toThrow(
      "Golf course hole 1 g1 strokes must omit slopeRolls.",
    );
  });

  it.each([
    [
      "g1 with slopeRegions",
      course({
        holes: [
          {
            ...hole(1),
            slopeRegions: [],
          } as unknown as GolfHole,
          hole(2),
          hole(3),
        ],
      }),
      "Golf course hole 1 must use the g1 slopes layout and omit slopeRegions.",
    ],
    [
      "g2 with point slopes",
      course({ generatorVersion: 2 }),
      "Golf course hole 1 must use the g2 slopeRegions layout and omit slopes.",
    ],
  ])("rejects a generator/layout mismatch: %s", (_label, malformed, message) => {
    expect(() => validateGolfCourseHoles(malformed)).toThrow(message);
  });

  it.each([
    [
      "a non-object course",
      null as unknown as GolfCourseHoleData,
      "Golf course must be an object.",
    ],
    [
      "an unsupported par",
      course({ par: 6 as GolfCourse["par"] }),
      "Golf course par must be 3, 4, or 5.",
    ],
    [
      "an unsupported hole count",
      course({ holeCount: 4 as GolfCourse["holeCount"] }),
      "Golf course hole count must be 1, 3, 6, or 9.",
    ],
    [
      "non-array holes",
      course({ holes: {} as unknown as readonly GolfHole[] }),
      "Golf course holes must be an array.",
    ],
    [
      "a holes/count length mismatch",
      course({ holes: [hole(1), hole(2)] }),
      "A Golf course must contain the number of holes in its identity.",
    ],
    [
      "a sparse holes array",
      course({
        holes: [hole(1), , hole(3)] as unknown as readonly GolfHole[],
      }),
      "Golf course holes must be a dense array.",
    ],
    [
      "a non-object hole",
      course({
        holes: [hole(1), null as unknown as GolfHole, hole(3)],
      }),
      "Golf course hole 2 must be an object.",
    ],
    [
      "nonsequential hole numbering",
      course({ holes: [hole(1), hole(3), hole(3)] }),
      "Golf course hole 2 must have holeNumber 2.",
    ],
    [
      "a hole par that disagrees with the course",
      course({ holes: [hole(1), hole(2, 5), hole(3)] }),
      "Golf course hole 2 par must match course par.",
    ],
  ])("rejects %s", (_label, malformed, message) => {
    expect(() => validateGolfCourseHoles(malformed)).toThrow(message);
  });

  it("rejects hostile collection sizes at the course boundary", () => {
    const oversizedTerrain = Array(
      1_000_000,
    ) as unknown as GolfHole["terrainPatches"];
    const malformed = course({
      holes: [
        { ...hole(1), terrainPatches: oversizedTerrain },
        hole(2),
        hole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(malformed)).toThrow(
      "Golf course hole 1 terrain patches cannot contain more than 7 entries.",
    );
  });

  it("rejects oversized or noncanonical printable course identities", () => {
    expect(() =>
      validateGolfCourseHoles(
        course({
          seed: 42 as unknown as string,
          courseCode: 42 as unknown as string,
        }),
      ),
    ).toThrow("Golf course seed and course code must be strings.");

    expect(() =>
      validateGolfCourseHoles(
        course({
          seed: "x".repeat(1_000_000),
          courseCode: `g1-p4-h3:${"x".repeat(1_000_000)}`,
        }),
      ),
    ).toThrow("Golf course seed or course code is too long.");

    expect(() =>
      validateGolfCourseHoles(
        course({ courseCode: "g1-p4-h3:different-seed" }),
      ),
    ).toThrow(
      "Golf course seed and course code must form one canonical identity.",
    );
  });

  it("caps g1 slopes and solution strokes at generator maxima", () => {
    const pointSlope = {
      position: { column: 3, row: 3 },
      direction: "N" as const,
    };
    const oversizedSlopes = course({
      holes: [
        {
          ...hole(1),
          slopes: Array.from({ length: 5 }, () => pointSlope),
        } as GolfHole,
        hole(2),
        hole(3),
      ],
    });
    const stroke = {
      club: "putter" as const,
      direction: "E" as const,
      requestedDistance: 1,
      requestedLanding: { column: 2, row: 1 },
      resolvedLanding: { column: 2, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    };
    const oversizedSolution = course({
      holes: [
        {
          ...hole(1),
          solution: Array.from({ length: 6 }, () => stroke),
        },
        hole(2),
        hole(3),
      ],
    });

    expect(() => validateGolfCourseHoles(oversizedSlopes)).toThrow(
      "Golf course hole 1 point slopes cannot contain more than 4 entries.",
    );
    expect(() => validateGolfCourseHoles(oversizedSolution)).toThrow(
      "Golf course hole 1 solution cannot contain more than 5 strokes.",
    );
  });
});
