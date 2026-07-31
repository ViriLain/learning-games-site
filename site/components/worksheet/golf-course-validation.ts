import type { GolfCourse } from "../../lib/puzzles/golf/types";

type GolfCourseHoleData = Pick<GolfCourse, "par" | "holeCount" | "holes">;

export function validateGolfCourseHoles(course: GolfCourseHoleData): void {
  if (course === null || typeof course !== "object") {
    throw new TypeError("Golf course must be an object.");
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
  }
}
