"use client";

import { useCallback, useEffect, useRef } from "react";

import {
  KenKenForm,
  type KenKenWorksheetRequest,
} from "../../components/generator/kenken-form";
import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";
import { KenKenWorksheet } from "../../components/worksheet/kenken-worksheet";
import {
  type KenKenGenerationFailure,
} from "../../lib/puzzles/kenken/generate";
import type {
  KenKenPuzzle,
} from "../../lib/puzzles/kenken/types";
import type { Result } from "../../lib/puzzles/result";
import {
  disposeSharedGenerationClient,
  generateKenKenBatchInWorker,
} from "../../lib/puzzles/worker/batch";

type GenerateBatch = (
  request: KenKenWorksheetRequest,
) =>
  | Result<readonly KenKenPuzzle[], KenKenGenerationFailure>
  | Promise<Result<readonly KenKenPuzzle[], KenKenGenerationFailure>>;

export interface KenKenScreenProps {
  readonly generateBatch?: GenerateBatch;
}

export function KenKenScreen({
  generateBatch,
}: KenKenScreenProps = {}) {
  const generateWithWorker = useCallback(
    (request: KenKenWorksheetRequest) =>
      generateKenKenBatchInWorker(
        request.generationSettings,
        request.worksheetCount,
      ),
    [],
  );
  const generator = useWorksheetGenerator({
    generate: generateBatch ?? generateWithWorker,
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
      ? "Generating puzzle batch."
      : generator.state.status === "ready"
        ? `Puzzle batch generated. ${generator.state.output.length} ${
            generator.state.output.length === 1 ? "puzzle" : "puzzles"
          } generated. ${
            generator.state.settings.includeAnswerKey
              ? "Answer-key preference saved."
              : "No answer key requested."
          }`
        : "";

  return (
    <section
      className="generator-screen"
      aria-labelledby={
        generator.state.status === "ready"
          ? "kenken-worksheet-title"
          : "kenken-title"
      }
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
          <p className="eyebrow">Cages · arithmetic · one solution</p>
          <h1 id="kenken-title" ref={generatorHeadingRef} tabIndex={-1}>
            Make a KenKen
          </h1>
          <p>
            Pick a challenge and build a fresh batch of number puzzles right in
            your browser. No student work or puzzle settings leave this device.
          </p>
        </div>

        <div className="generator-layout">
          <div className="generator-panel">
            <p className="panel-tab">Worksheet setup</p>
            <KenKenForm disabled={formDisabled} onGenerate={generator.start} />
          </div>

          <aside className="generator-output" aria-label="Worksheet status">
            {generator.state.status === "configuring" ? (
              <section className="status-card status-card--note">
                <p className="status-card__stamp" aria-hidden="true">
                  + − × ÷
                </p>
                <h2>Set up your worksheet</h2>
                <p>
                  Choose a difficulty, puzzle count, and whether the printable
                  batch should include solutions.
                </p>
              </section>
            ) : null}

            {generator.state.status === "generating" ? (
              <section className="status-card status-card--working">
                <div className="pencil-loader" aria-hidden="true">
                  ✎
                </div>
                <h2>Building your worksheet</h2>
                <p>Sharpening pencils and building your puzzle…</p>
              </section>
            ) : null}

            {generator.state.status === "unavailable" ? (
              <section className="status-card status-card--error" role="alert">
                <p className="eyebrow">The puzzle builder is not responding.</p>
                <h2>Puzzle could not be built</h2>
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
                <p className="eyebrow">The random draw got stubborn.</p>
                <h2>Puzzle needs another try</h2>
                <p>{generator.state.error.message}</p>
                <div className="status-actions">
                  <button
                    className="generator-button"
                    onClick={generator.retry}
                    type="button"
                  >
                    Try same settings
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
          </aside>
        </div>
      </div>

      {generator.state.status === "ready" ? (
        <KenKenWorksheet
          headingRef={worksheetHeadingRef}
          includeAnswerKey={generator.state.settings.includeAnswerKey}
          onNewWorksheet={generator.reset}
          puzzles={generator.state.output}
        />
      ) : null}
    </section>
  );
}
