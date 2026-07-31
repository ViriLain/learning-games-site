"use client";

import { useCallback, useEffect, useRef } from "react";

import {
  SymbolGridForm,
  type SymbolGridWorksheetRequest,
} from "../../components/generator/symbol-grid-form";
import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";
import { SymbolGridWorksheet } from "../../components/worksheet/symbol-grid-worksheet";
import type { Result } from "../../lib/puzzles/result";
import {
  disposeSharedGenerationClient,
  generateSymbolGridBatchInWorker,
} from "../../lib/puzzles/worker/batch";
import type {
  SymbolGridGenerationFailure,
  SymbolGridPuzzle,
} from "../../lib/puzzles/symbol-grid/types";

type GenerateBatch = (
  request: SymbolGridWorksheetRequest,
) =>
  | Result<readonly SymbolGridPuzzle[], SymbolGridGenerationFailure>
  | Promise<Result<readonly SymbolGridPuzzle[], SymbolGridGenerationFailure>>;

export interface SymbolGridScreenProps {
  readonly generateBatch?: GenerateBatch;
}

export function SymbolGridScreen({
  generateBatch,
}: SymbolGridScreenProps = {}) {
  const generateWithWorker = useCallback(
    (request: SymbolGridWorksheetRequest) =>
      generateSymbolGridBatchInWorker(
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
          ? "symbol-grid-worksheet-title"
          : "symbol-grid-title"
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
          <p className="eyebrow">Hidden values · fresh every time</p>
          <h1 id="symbol-grid-title" ref={generatorHeadingRef} tabIndex={-1}>
            Make a Symbol Grid
          </h1>
          <p>
            Choose a challenge, generate the puzzles in your browser, and get a
            fresh puzzle batch without sending student work anywhere.
          </p>
        </div>

        <div className="generator-layout">
          <div className="generator-panel">
            <p className="panel-tab">Worksheet setup</p>
            <SymbolGridForm
              disabled={formDisabled}
              onGenerate={generator.start}
            />
          </div>

          <aside className="generator-output" aria-label="Worksheet status">
            {generator.state.status === "configuring" ? (
              <section className="status-card status-card--note">
                <p className="status-card__stamp" aria-hidden="true">
                  1 · 2 · 4
                </p>
                <h2>Set up your worksheet</h2>
                <p>
                  Pick a ready-made difficulty or open Custom to tune the grid,
                  symbols, values, and hints.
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
        <SymbolGridWorksheet
          headingRef={worksheetHeadingRef}
          includeAnswerKey={generator.state.settings.includeAnswerKey}
          onNewWorksheet={generator.reset}
          puzzles={generator.state.output}
        />
      ) : null}
    </section>
  );
}
