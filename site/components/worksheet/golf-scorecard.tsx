import type { GolfCourse } from "../../lib/puzzles/golf/types";
import { validateGolfCourseHoles } from "./golf-course-validation";

interface GolfScorecardProps {
  readonly course: Pick<
    GolfCourse,
    "par" | "holeCount" | "seed" | "courseCode" | "holes"
  >;
}

interface ScoreWritingCellProps {
  readonly label: string;
}

const MULLIGAN_COUNT = 6;

export function GolfScorecard({ course }: GolfScorecardProps) {
  validateGolfCourseHoles(course);

  const totalPar = course.par * course.holeCount;

  return (
    <section
      aria-label="Golf course scorecard"
      className="golf-print-page golf-scorecard-page"
      data-print-page="golf-scorecard"
    >
      <header className="golf-scorecard-page__heading">
        <p className="eyebrow">Classroom Cartography</p>
        <h2>Course scorecard</h2>
        <dl className="golf-scorecard-page__identity">
          <div>
            <dt>Seed</dt>
            <dd>
              <code>{course.seed}</code>
            </dd>
          </div>
          <div>
            <dt>Course code</dt>
            <dd>
              <code>{course.courseCode}</code>
            </dd>
          </div>
        </dl>
      </header>

      <div
        aria-label="Scrollable Golf scorecard table"
        className="golf-scorecard__scroll"
        role="region"
        tabIndex={0}
      >
        <table className="golf-scorecard">
          <caption>Golf course scorecard</caption>
          <thead>
            <tr>
              <th scope="col">Hole</th>
              <th scope="col">Par</th>
              <th scope="col">Dice Golf Strokes</th>
              <th scope="col">Dice +/−</th>
              <th scope="col">Speed Golf Strokes</th>
              <th scope="col">Speed +/−</th>
            </tr>
          </thead>
          <tbody>
            {course.holes.map((hole) => (
              <tr key={hole.holeNumber}>
                <th scope="row">Hole {hole.holeNumber}</th>
                <td>{hole.par}</td>
                <ScoreWritingCell
                  label={`Hole ${hole.holeNumber} Dice Golf strokes`}
                />
                <ScoreWritingCell
                  label={`Hole ${hole.holeNumber} Dice Golf score to par`}
                />
                <ScoreWritingCell
                  label={`Hole ${hole.holeNumber} Speed Golf strokes`}
                />
                <ScoreWritingCell
                  label={`Hole ${hole.holeNumber} Speed Golf score to par`}
                />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Totals</th>
              <td>{totalPar}</td>
              <ScoreWritingCell label="Total Dice Golf strokes" />
              <ScoreWritingCell label="Total Dice Golf score to par" />
              <ScoreWritingCell label="Total Speed Golf strokes" />
              <ScoreWritingCell label="Total Speed Golf score to par" />
            </tr>
          </tfoot>
        </table>
      </div>

      <div
        aria-label="Dice Golf only: course-wide mulligans"
        className="golf-scorecard__mulligans"
        role="group"
      >
        <p>Dice Golf only: course-wide mulligans</p>
        <ol>
          {Array.from({ length: MULLIGAN_COUNT }, (_, index) => (
            <li key={index}>
              <span aria-hidden="true">□</span>
              <span className="sr-only">Dice Golf mulligan {index + 1}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ScoreWritingCell({ label }: ScoreWritingCellProps) {
  return (
    <td className="golf-scorecard__write-field">
      <span aria-hidden="true">________</span>
      <span className="sr-only">{label}</span>
    </td>
  );
}
