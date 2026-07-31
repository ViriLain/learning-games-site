"use client";

import { useCallback, useEffect, useRef } from "react";

import {
  GolfForm,
  type GolfWorksheetRequest,
} from "../../components/generator/golf-form";
import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";
import { GolfWorksheet } from "../../components/worksheet/golf-worksheet";
import type {
  GolfCourse,
  GolfCourseIdentity,
  GolfGenerationFailure,
} from "../../lib/puzzles/golf/types";
import type { Result } from "../../lib/puzzles/result";
import {
  disposeSharedGenerationClient,
  generateGolfCourseInWorker,
} from "../../lib/puzzles/worker/batch";

export type GenerateGolfCourse = (
  identity: GolfCourseIdentity,
) =>
  | Result<GolfCourse, GolfGenerationFailure>
  | Promise<Result<GolfCourse, GolfGenerationFailure>>;

export interface GolfScreenProps {
  readonly createSeed?: () => string;
  readonly generateCourse?: GenerateGolfCourse;
}

export function GolfScreen({
  createSeed,
  generateCourse,
}: GolfScreenProps = {}) {
  const generateRequest = useCallback(
    (
      request: GolfWorksheetRequest,
    ):
      | Result<GolfCourse, GolfGenerationFailure>
      | Promise<Result<GolfCourse, GolfGenerationFailure>> =>
      (generateCourse ?? generateGolfCourseInWorker)(
        request.identity,
      ),
    [generateCourse],
  );
  const generator = useWorksheetGenerator({
    generate: generateRequest,
    onAbandon: disposeSharedGenerationClient,
  });
  const generatorHeadingRef = useRef<HTMLHeadingElement>(null);
  const worksheetHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStatusRef = useRef(generator.state.status);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = generator.state.status;

    if (generator.state.status === "ready") {
      worksheetHeadingRef.current?.focus();
    } else if (
      generator.state.status === "configuring" &&
      previousStatus !== "configuring"
    ) {
      generatorHeadingRef.current?.focus();
    }
  }, [generator.state.status]);

  const formDisabled = generator.state.status !== "configuring";
  const announcement =
    generator.state.status === "generating"
      ? "Generating Golf course."
      : generator.state.status === "ready"
        ? `Golf course generated. ${generator.state.output.holeCount} ${
            generator.state.output.holeCount === 1 ? "hole" : "holes"
          } generated. ${
            generator.state.settings.includeAnswerKey
              ? "Answer-key preference saved."
              : "No answer key requested."
          }`
        : "";

  return (
    <section
      aria-labelledby={
        generator.state.status === "ready"
          ? "golf-worksheet-title"
          : "golf-title"
      }
      className="generator-screen"
    >
      <p
        aria-atomic="true"
        aria-live="polite"
        className="sr-only"
        role="status"
      >
        {announcement}
      </p>

      <div
        className="generator-configurator"
        hidden={generator.state.status === "ready"}
      >
        <div className="generator-heading">
          <p className="eyebrow">Seeded courses · two ways to play</p>
          <h1 id="golf-title" ref={generatorHeadingRef} tabIndex={-1}>
            Make a Golf course
          </h1>
          <p>
            Generate a repeatable printable course for Dice Golf and Speed
            Golf with broad connected slope regions. Everything is built in
            your browser.
          </p>
        </div>

        <div className="generator-layout">
          <div className="generator-panel">
            <p className="panel-tab">Course setup</p>
            <GolfForm
              createSeed={createSeed}
              disabled={formDisabled}
              onGenerate={generator.start}
            />
          </div>

          <aside className="generator-output" aria-label="Course status">
            {generator.state.status === "configuring" ? (
              <section className="status-card status-card--note">
                <p className="status-card__stamp" aria-hidden="true">
                  ○ · ●
                </p>
                <h2>Set up your course</h2>
                <p>
                  Choose a par and hole count, then add a seed when you want a
                  course you can reproduce.
                </p>
              </section>
            ) : null}

            {generator.state.status === "generating" ? (
              <section className="status-card status-card--working">
                <div className="pencil-loader" aria-hidden="true">
                  ✎
                </div>
                <h2>Building your course</h2>
                <p>Plotting fairways, hazards, trees, and slope regions…</p>
              </section>
            ) : null}

            {generator.state.status === "unavailable" ? (
              <section className="status-card status-card--error" role="alert">
                <p className="eyebrow">The course builder is not responding.</p>
                <h2>Course could not be built</h2>
                <p>{generator.state.error.message}</p>
                <p>
                  Your settings are still here. Trying again usually clears
                  this.
                </p>
                <div className="status-actions">
                  <button
                    className="generator-button"
                    onClick={generator.retry}
                    type="button"
                  >
                    Try again
                  </button>
                  <button
                    className="text-button"
                    onClick={generator.reset}
                    type="button"
                  >
                    Adjust settings
                  </button>
                </div>
              </section>
            ) : null}

            {generator.state.status === "failed" ? (
              <section className="status-card status-card--error" role="alert">
                <p className="eyebrow">
                  {generator.state.error.code === "time_budget_exhausted"
                    ? "This course ran out of time."
                    : "This seed exhausted its search."}
                </p>
                <h2>Course needs another try</h2>
                <p>
                  Hole {generator.state.error.holeNumber} could not be built
                  from seed <code>{generator.state.error.seed}</code>.
                </p>
                {generator.state.error.code === "time_budget_exhausted" ? (
                  <p>
                    Generation stopped early to keep the page responsive.
                    Trying again may work.
                  </p>
                ) : (
                  <p>
                    Courses are built from the seed, so this seed will fail the
                    same way every time. Change the seed, par, or hole count.
                  </p>
                )}
                <div className="status-actions">
                  {generator.state.error.code === "time_budget_exhausted" ? (
                    <button
                      className="generator-button"
                      onClick={generator.retry}
                      type="button"
                    >
                      Try again
                    </button>
                  ) : null}
                  <button
                    className={
                      generator.state.error.code === "time_budget_exhausted"
                        ? "text-button"
                        : "generator-button"
                    }
                    onClick={generator.reset}
                    type="button"
                  >
                    Adjust settings
                  </button>
                </div>
              </section>
            ) : null}
          </aside>
        </div>
      </div>

      {generator.state.status === "ready" ? (
        <GolfWorksheet
          course={generator.state.output}
          headingRef={worksheetHeadingRef}
          includeAnswerKey={generator.state.settings.includeAnswerKey}
          onNewWorksheet={generator.reset}
        />
      ) : null}
    </section>
  );
}
