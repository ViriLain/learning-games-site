"use client";

import type { Ref } from "react";

import type { GolfCourse } from "../../lib/puzzles/golf/types";
import { GolfMap } from "./golf-map";
import { GolfRules } from "./golf-rules";
import { GolfScorecard } from "./golf-scorecard";
import { WorksheetControls } from "./worksheet-controls";

interface GolfWorksheetProps {
  readonly course: GolfCourse;
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly includeAnswerKey: boolean;
  readonly onNewWorksheet: () => void;
}

export function GolfWorksheet({
  course,
  headingRef,
  includeAnswerKey,
  onNewWorksheet,
}: GolfWorksheetProps) {
  validateCourseHoles(course);

  const holeLabel = course.holeCount === 1 ? "hole" : "holes";

  return (
    <section
      aria-labelledby="golf-worksheet-title"
      className="worksheet-view"
      data-answer-key-requested={includeAnswerKey}
    >
      <header className="worksheet-heading">
        <p className="eyebrow">Ready for pencils</p>
        <h1 id="golf-worksheet-title" ref={headingRef} tabIndex={-1}>
          Golf course · Par {course.par} · {course.holeCount} {holeLabel}
        </h1>
        <dl>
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

      <WorksheetControls
        includeAnswerKey={false}
        onNewWorksheet={onNewWorksheet}
        onShowAnswersChange={() => undefined}
        showAnswers={false}
      />

      <GolfRules course={course} />

      <section aria-label="Printable Golf holes" className="printable-puzzles">
        {course.holes.map((hole) => (
          <article
            className={`worksheet-puzzle golf-hole-page golf-hole-page--${hole.holeNumber} golf-hole-page--par-${hole.par}`}
            data-print-page={`golf-hole-${hole.holeNumber}`}
            id={`golf-hole-page-${hole.holeNumber}`}
            key={hole.holeNumber}
          >
            <header className="golf-hole-page__heading">
              <h2>
                Hole {hole.holeNumber} · Par {hole.par}
              </h2>
              <dl className="golf-hole-page__metadata">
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
            <GolfMap hole={hole} id={`golf-hole-${hole.holeNumber}-map`} />
          </article>
        ))}
      </section>

      <GolfScorecard course={course} />
    </section>
  );
}

function validateCourseHoles(course: GolfCourse): void {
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
