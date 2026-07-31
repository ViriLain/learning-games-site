import { describe, expect, it } from "vitest";

import { validateGolfCourseHoles } from "../../components/worksheet/golf-course-validation";
import type { GolfCourse, GolfHole } from "../../lib/puzzles/golf/types";

type GolfCourseHoleData = Pick<GolfCourse, "par" | "holeCount" | "holes">;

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

function course(overrides: Partial<GolfCourseHoleData> = {}) {
  return {
    par: 4,
    holeCount: 3,
    holes: [hole(1), hole(2), hole(3)],
    ...overrides,
  } as GolfCourseHoleData;
}

describe("validateGolfCourseHoles", () => {
  it("accepts a well-formed course", () => {
    expect(() => validateGolfCourseHoles(course())).not.toThrow();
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
});
