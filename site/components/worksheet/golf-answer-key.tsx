import { useId } from "react";

import { buildGolfRoutePresentation } from "../../lib/presentation/golf";
import { sameCoordinate } from "../../lib/puzzles/golf/terrain";
import type { GolfCourse } from "../../lib/puzzles/golf/types";
import { AnswerKey } from "./answer-key";
import { GolfMap } from "./golf-map";

interface GolfAnswerKeyProps {
  readonly course: GolfCourse;
  readonly visible: boolean;
}

export function GolfAnswerKey({ course, visible }: GolfAnswerKeyProps) {
  const instanceId = buildAnswerKeyInstanceId(useId());

  // GolfWorksheet has already validated the course shape; this only checks the
  // answer route, which nothing upstream verifies.
  const answers = course.holes.map((hole) => {
    if (hole.solution.length !== hole.par) {
      throw new RangeError(
        `Golf answer route for hole ${hole.holeNumber} must contain exactly ${hole.par} strokes.`,
      );
    }

    const finalStroke = hole.solution.at(-1);
    if (
      finalStroke === undefined ||
      !finalStroke.completesHole ||
      !sameCoordinate(finalStroke.resolvedLanding, hole.hole)
    ) {
      throw new RangeError(
        `Golf answer route for hole ${hole.holeNumber} must complete the hole on its final stroke.`,
      );
    }

    return {
      hole,
      strokes: buildGolfRoutePresentation(hole.solution),
    };
  });

  return (
    <AnswerKey className="golf-answer-key" visible={visible}>
      {answers.map(({ hole, strokes }) => (
        <article
          aria-labelledby={`${instanceId}-hole-${hole.holeNumber}-title`}
          className="answer-puzzle golf-answer-page"
          data-print-page={`golf-answer-${hole.holeNumber}`}
          id={`${instanceId}-page-${hole.holeNumber}`}
          key={hole.holeNumber}
        >
          <header className="golf-answer-page__heading">
            <p className="eyebrow">One shortest Speed Golf route</p>
            <h3 id={`${instanceId}-hole-${hole.holeNumber}-title`}>
              Hole {hole.holeNumber} · Par {hole.par}
            </h3>
            <p>
              This is a deterministic Speed Golf route, not a deterministic
              Dice Golf solution.
            </p>
            <dl className="golf-answer-page__identity">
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

          <GolfMap
            compact
            hole={hole}
            id={`${instanceId}-hole-${hole.holeNumber}-map`}
            route={hole.solution}
          />

          <ol
            aria-label={`Hole ${hole.holeNumber} Speed Golf strokes`}
            className="golf-answer-page__strokes"
          >
            {strokes.map((stroke) => (
              <li key={stroke.key}>
                <h4>Stroke {stroke.strokeNumber}</h4>
                <p>Club: {stroke.club}</p>
                <p>Direction: {stroke.direction}</p>
                <p>Requested distance: {stroke.requestedDistanceLabel}</p>
                <p>Requested coordinate: {stroke.requestedLandingLabel}</p>
                {course.generatorVersion === 2 ? (
                  <p>
                    Slope flow:{" "}
                    {stroke.slopeRolls === undefined
                      ? "none"
                      : stroke.slopeRolls.join(" → ")}
                  </p>
                ) : (
                  <p>
                    Slope effect:{" "}
                    {stroke.slopeRoll === null ? "none" : stroke.slopeRoll}
                  </p>
                )}
                <p>Overshoot: {stroke.overshoot ? "one space" : "none"}</p>
                <p>Final coordinate: {stroke.resolvedLandingLabel}</p>
              </li>
            ))}
          </ol>
        </article>
      ))}
    </AnswerKey>
  );
}

function buildAnswerKeyInstanceId(generatedId: string): string {
  const sanitized = generatedId
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `golf-answer-key-${sanitized === "" ? "generated" : sanitized}`;
}
