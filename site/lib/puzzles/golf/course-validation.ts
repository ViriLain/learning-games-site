import { GOLF_DIRECTIONS } from "./rules";
import { parseGolfCourseInput } from "./seed";
import type {
  GolfCourse,
  GolfDirection,
  GolfHole,
  GolfStroke,
} from "./types";

type GolfCourseHoleData = Pick<
  GolfCourse,
  | "generatorVersion"
  | "par"
  | "holeCount"
  | "seed"
  | "courseCode"
  | "holes"
>;

const MAX_TERRAIN_PATCHES = 7;
const MAX_TREES = 7;
const MAX_VERSION_ONE_SLOPES = 4;
const MAX_SLOPE_REGIONS = 3;
const MAX_SLOPE_REGION_CELLS = 15;
const MAX_SOLUTION_STROKES = 5;
// A valid 64-code-point seed can occupy 128 UTF-16 code units.
const MAX_SEED_CODE_UNITS = 128;
const MAX_COURSE_CODE_UNITS = 138;

export function validateGolfCourseHoles(course: GolfCourseHoleData): void {
  if (course === null || typeof course !== "object") {
    throw new TypeError("Golf course must be an object.");
  }
  if (course.generatorVersion !== 1 && course.generatorVersion !== 2) {
    throw new RangeError("Golf course generator version must be 1 or 2.");
  }
  if (course.par !== 3 && course.par !== 4 && course.par !== 5) {
    throw new RangeError("Golf course par must be 3, 4, or 5.");
  }
  if (
    course.holeCount !== 1 &&
    course.holeCount !== 3 &&
    course.holeCount !== 6 &&
    course.holeCount !== 9
  ) {
    throw new RangeError("Golf course hole count must be 1, 3, 6, or 9.");
  }
  validateCourseIdentity(course);
  if (!Array.isArray(course.holes)) {
    throw new TypeError("Golf course holes must be an array.");
  }
  if (course.holes.length !== course.holeCount) {
    throw new RangeError(
      "A Golf course must contain the number of holes in its identity.",
    );
  }

  for (let index = 0; index < course.holes.length; index += 1) {
    if (!(index in course.holes)) {
      throw new TypeError("Golf course holes must be a dense array.");
    }

    const hole = course.holes[index];
    const expectedHoleNumber = index + 1;
    if (hole === null || typeof hole !== "object") {
      throw new TypeError(
        `Golf course hole ${expectedHoleNumber} must be an object.`,
      );
    }
    if (hole.holeNumber !== expectedHoleNumber) {
      throw new RangeError(
        `Golf course hole ${expectedHoleNumber} must have holeNumber ${expectedHoleNumber}.`,
      );
    }
    if (hole.par !== course.par) {
      throw new RangeError(
        `Golf course hole ${expectedHoleNumber} par must match course par.`,
      );
    }
    validateHoleLayoutSchema(
      course.generatorVersion,
      hole,
      expectedHoleNumber,
    );
    validateSolutionSlopeMetadata(
      course.generatorVersion,
      hole,
      expectedHoleNumber,
    );
  }
}

function validateCourseIdentity(course: GolfCourseHoleData): void {
  if (typeof course.seed !== "string" || typeof course.courseCode !== "string") {
    throw new TypeError("Golf course seed and course code must be strings.");
  }
  if (
    course.seed.length > MAX_SEED_CODE_UNITS ||
    course.courseCode.length > MAX_COURSE_CODE_UNITS
  ) {
    throw new RangeError("Golf course seed or course code is too long.");
  }

  const parsed = parseGolfCourseInput(
    course.courseCode,
    course.par,
    course.holeCount,
  );
  if (
    !parsed.ok ||
    parsed.value.generatorVersion !== course.generatorVersion ||
    parsed.value.par !== course.par ||
    parsed.value.holeCount !== course.holeCount ||
    parsed.value.seed !== course.seed ||
    parsed.value.courseCode !== course.courseCode
  ) {
    throw new RangeError(
      "Golf course seed and course code must form one canonical identity.",
    );
  }
}

function validateHoleLayoutSchema(
  generatorVersion: GolfCourse["generatorVersion"],
  hole: GolfHole,
  holeNumber: number,
): void {
  requireBoundedArray(
    hole.terrainPatches,
    MAX_TERRAIN_PATCHES,
    `Golf course hole ${holeNumber} terrain patches`,
  );
  requireBoundedArray(
    hole.trees,
    MAX_TREES,
    `Golf course hole ${holeNumber} trees`,
  );

  const hasSlopes = Object.prototype.hasOwnProperty.call(hole, "slopes");
  const hasSlopeRegions = Object.prototype.hasOwnProperty.call(
    hole,
    "slopeRegions",
  );
  if (
    generatorVersion === 1 &&
    (!hasSlopes || hasSlopeRegions || !Array.isArray(hole.slopes))
  ) {
    throw new TypeError(
      `Golf course hole ${holeNumber} must use the g1 slopes layout and omit slopeRegions.`,
    );
  }
  if (generatorVersion === 1) {
    requireBoundedArray(
      hole.slopes,
      MAX_VERSION_ONE_SLOPES,
      `Golf course hole ${holeNumber} point slopes`,
    );
  }
  if (
    generatorVersion === 2 &&
    (!hasSlopeRegions || hasSlopes || !Array.isArray(hole.slopeRegions))
  ) {
    throw new TypeError(
      `Golf course hole ${holeNumber} must use the g2 slopeRegions layout and omit slopes.`,
    );
  }
  if (generatorVersion === 2) {
    requireBoundedArray(
      hole.slopeRegions,
      MAX_SLOPE_REGIONS,
      `Golf course hole ${holeNumber} slope regions`,
    );
    for (const [index, region] of hole.slopeRegions.entries()) {
      if (region === null || typeof region !== "object") {
        throw new TypeError(
          `Golf course hole ${holeNumber} slope region ${index} must be an object.`,
        );
      }
      requireBoundedArray(
        region.cells,
        MAX_SLOPE_REGION_CELLS,
        `Golf course hole ${holeNumber} slope region ${index} cells`,
      );
    }
  }
}

function validateSolutionSlopeMetadata(
  generatorVersion: GolfCourse["generatorVersion"],
  hole: GolfHole,
  holeNumber: number,
): void {
  if (!Array.isArray(hole.solution)) {
    throw new TypeError(
      `Golf course hole ${holeNumber} solution must be an array.`,
    );
  }
  if (hole.solution.length > MAX_SOLUTION_STROKES) {
    throw new RangeError(
      `Golf course hole ${holeNumber} solution cannot contain more than ${MAX_SOLUTION_STROKES} strokes.`,
    );
  }
  requireDenseArray(
    hole.solution,
    `Golf course hole ${holeNumber} solution`,
  );
  for (const [index, stroke] of hole.solution.entries()) {
    if (stroke === null || typeof stroke !== "object") {
      throw new TypeError(
        `Golf course hole ${holeNumber} stroke ${index} must be an object.`,
      );
    }
    const hasSlopeRolls = Object.prototype.hasOwnProperty.call(
      stroke,
      "slopeRolls",
    );
    if (generatorVersion === 1) {
      if (hasSlopeRolls) {
        throw new TypeError(
          `Golf course hole ${holeNumber} g1 strokes must omit slopeRolls.`,
        );
      }
      continue;
    }

    validateVersionTwoSlopeMetadata(stroke, hasSlopeRolls, holeNumber, index);
  }
}

function validateVersionTwoSlopeMetadata(
  stroke: GolfStroke,
  hasSlopeRolls: boolean,
  holeNumber: number,
  strokeIndex: number,
): void {
  const name = `Golf course hole ${holeNumber} stroke ${strokeIndex}`;
  if (stroke.slopeRoll === null) {
    if (hasSlopeRolls) {
      throw new TypeError(`${name} must omit slopeRolls when no chain fires.`);
    }
    return;
  }
  if (!hasSlopeRolls || !Array.isArray(stroke.slopeRolls)) {
    throw new TypeError(`${name} must include slopeRolls when a chain fires.`);
  }
  if (stroke.slopeRolls.length < 1 || stroke.slopeRolls.length > 3) {
    throw new RangeError(`${name} slopeRolls must contain 1 to 3 directions.`);
  }
  requireDenseArray(stroke.slopeRolls, `${name} slopeRolls`);
  if (!stroke.slopeRolls.every(isGolfDirection)) {
    throw new TypeError(`${name} slopeRolls contain an invalid direction.`);
  }
  if (stroke.slopeRoll !== stroke.slopeRolls[0]) {
    throw new RangeError(
      `${name} slopeRoll must match the first chained direction.`,
    );
  }
}

function requireDenseArray(value: readonly unknown[], name: string): void {
  for (let index = 0; index < value.length; index += 1) {
    if (!(index in value)) {
      throw new TypeError(`${name} must be a dense array.`);
    }
  }
}

function requireBoundedArray(
  value: unknown,
  maximumLength: number,
  name: string,
): asserts value is readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`${name} must be an array.`);
  }
  if (value.length > maximumLength) {
    throw new RangeError(
      `${name} cannot contain more than ${maximumLength} entries.`,
    );
  }
  requireDenseArray(value, name);
}

function isGolfDirection(value: unknown): value is GolfDirection {
  return (
    typeof value === "string" &&
    (GOLF_DIRECTIONS as readonly string[]).includes(value)
  );
}
