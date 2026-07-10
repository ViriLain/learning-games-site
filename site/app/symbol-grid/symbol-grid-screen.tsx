"use client";

import { useCallback } from "react";

import {
  SymbolGridForm,
  type SymbolGridWorksheetRequest,
} from "../../components/generator/symbol-grid-form";
import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";
import type { RandomSource } from "../../lib/puzzles/random";
import { createProductionRandom } from "../../lib/puzzles/random";
import type { Result } from "../../lib/puzzles/result";
import { generateSymbolGrid } from "../../lib/puzzles/symbol-grid/generate";
import type {
  SymbolGridGenerationFailure,
  SymbolGridGenerationResult,
  SymbolGridGenerationSettings,
  SymbolGridPuzzle,
} from "../../lib/puzzles/symbol-grid/types";

type GeneratePuzzle = (
  settings: SymbolGridGenerationSettings,
  random: RandomSource,
) => SymbolGridGenerationResult;

export interface SymbolGridScreenProps {
  readonly generatePuzzle?: GeneratePuzzle;
  readonly randomFactory?: () => RandomSource;
}

export function SymbolGridScreen({
  generatePuzzle = generateSymbolGrid,
  randomFactory = createProductionRandom,
}: SymbolGridScreenProps = {}) {
  const generateBatch = useCallback(
    (
      request: SymbolGridWorksheetRequest,
    ): Result<readonly SymbolGridPuzzle[], SymbolGridGenerationFailure> => {
      const random = randomFactory();
      const puzzles: SymbolGridPuzzle[] = [];

      for (let index = 0; index < request.worksheetCount; index += 1) {
        const result = generatePuzzle(request.generationSettings, random);
        if (!result.ok) {
          return result;
        }
        puzzles.push(result.value);
      }

      return { ok: true, value: puzzles };
    },
    [generatePuzzle, randomFactory],
  );
  const generator = useWorksheetGenerator({ generate: generateBatch });
  const formDisabled = generator.state.status !== "configuring";
  const announcement =
    generator.state.status === "generating"
      ? "Generating puzzle batch."
      : generator.state.status === "ready"
        ? `Puzzle batch generated. ${generator.state.worksheets.length} ${
            generator.state.worksheets.length === 1 ? "puzzle" : "puzzles"
          } generated. ${
            generator.state.settings.includeAnswerKey
              ? "Answer-key preference saved."
              : "No answer key requested."
          }`
        : "";

  return (
    <section className="generator-screen" aria-labelledby="symbol-grid-title">
      <p
        aria-atomic="true"
        aria-live="polite"
        className="sr-only"
        role="status"
      >
        {announcement}
      </p>
      <div className="generator-heading">
        <p className="eyebrow">Hidden values · fresh every time</p>
        <h1 id="symbol-grid-title">Make a Symbol Grid</h1>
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

          {generator.state.status === "ready" ? (
            <section className="status-card status-card--ready">
              <p className="status-card__check" aria-hidden="true">
                ✓
              </p>
              <h2>Puzzle batch generated</h2>
              <p className="ready-count">
                {generator.state.worksheets.length}{" "}
                {generator.state.worksheets.length === 1 ? "puzzle" : "puzzles"}{" "}
                generated
              </p>
              <p>
                {generator.state.settings.includeAnswerKey
                  ? "Answer-key preference saved"
                  : "No answer key requested"}
              </p>
              <p className="ready-note">
                The printable worksheet layout will be added in Task 15. Your
                generated puzzles and print preferences stay here for that step.
              </p>
              <button
                className="generator-button"
                onClick={generator.reset}
                type="button"
              >
                Make another worksheet
              </button>
            </section>
          ) : null}
        </aside>
      </div>
    </section>
  );
}
