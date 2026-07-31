"use client";

import { useState, type Ref } from "react";

import { validateGolfCourseHoles } from "../../lib/puzzles/golf/course-validation";
import type { GolfCourse } from "../../lib/puzzles/golf/types";
import { GolfAnswerKey } from "./golf-answer-key";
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
  const [showAnswers, setShowAnswers] = useState(false);

  validateGolfCourseHoles(course);

  const holeLabel = course.holeCount === 1 ? "hole" : "holes";

  return (
    <section
      aria-labelledby="golf-worksheet-title"
      className="worksheet-view worksheet-view--golf"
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
        includeAnswerKey={includeAnswerKey}
        onNewWorksheet={onNewWorksheet}
        onShowAnswersChange={setShowAnswers}
        showAnswers={showAnswers}
      />

      <GolfRules course={course} />

      <section aria-label="Printable Golf holes" className="printable-puzzles">
        {course.holes.map((hole) => (
          <article
            aria-labelledby={`golf-hole-page-${hole.holeNumber}-title`}
            className={`golf-hole-page golf-hole-page--${hole.holeNumber} golf-hole-page--par-${hole.par}`}
            data-print-page={`golf-hole-${hole.holeNumber}`}
            id={`golf-hole-page-${hole.holeNumber}`}
            key={hole.holeNumber}
          >
            <header className="golf-hole-page__heading">
              <h2 id={`golf-hole-page-${hole.holeNumber}-title`}>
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

      {includeAnswerKey ? (
        <GolfAnswerKey course={course} visible={showAnswers} />
      ) : null}
    </section>
  );
}
