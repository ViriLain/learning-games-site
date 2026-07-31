"use client";

import type { CSSProperties, Ref } from "react";
import { useState } from "react";

import {
  calculateWorksheetLayout,
  groupWorksheetPages,
  worksheetLayoutCssVariables,
} from "../../lib/presentation/layout";
import { buildKenKenPresentation } from "../../lib/presentation/kenken";
import type { KenKenPuzzle } from "../../lib/puzzles/kenken/types";
import { AnswerKey } from "./answer-key";
import { WorksheetControls } from "./worksheet-controls";

interface KenKenWorksheetProps {
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly includeAnswerKey: boolean;
  readonly onNewWorksheet: () => void;
  readonly puzzles: readonly KenKenPuzzle[];
}

export function KenKenWorksheet({
  headingRef,
  includeAnswerKey,
  onNewWorksheet,
  puzzles,
}: KenKenWorksheetProps) {
  const [showAnswers, setShowAnswers] = useState(false);

  if (puzzles.length === 0) {
    throw new RangeError("A KenKen worksheet needs at least one puzzle.");
  }
  if (puzzles.length !== 1 && puzzles.length !== 2 && puzzles.length !== 4) {
    throw new RangeError(
      "A KenKen worksheet must contain 1, 2, or 4 puzzles.",
    );
  }

  const presentations = puzzles.map(buildKenKenPresentation);
  const firstPresentation = presentations[0];
  if (
    presentations.some(
      (presentation) => presentation.size !== firstPresentation.size,
    )
  ) {
    throw new RangeError(
      "All KenKen puzzles in a worksheet must have the same size.",
    );
  }
  const layout = calculateWorksheetLayout({
    puzzleType: "kenken",
    size: firstPresentation.size,
    count: puzzles.length as 1 | 2 | 4,
  });
  const pages = groupWorksheetPages(presentations, layout);
  const cssVariables = worksheetLayoutCssVariables(layout) as CSSProperties;

  return (
    <section
      className="worksheet-view"
      aria-labelledby="kenken-worksheet-title"
      style={cssVariables}
    >
      <header className="worksheet-heading">
        <p className="eyebrow">Ready for pencils</p>
        <h1 id="kenken-worksheet-title" ref={headingRef} tabIndex={-1}>
          KenKen worksheet
        </h1>
        <p>
          {puzzles.length} {puzzles.length === 1 ? "puzzle" : "puzzles"} ready
          to print.
        </p>
      </header>

      <WorksheetControls
        includeAnswerKey={includeAnswerKey}
        onNewWorksheet={onNewWorksheet}
        onShowAnswersChange={setShowAnswers}
        showAnswers={showAnswers}
      />

      <section aria-label="Printable puzzles" className="printable-puzzles">
        <div
          className={`worksheet-layout worksheet-layout--${layout.columns}-columns${
            layout.paginates ? " worksheet-layout--paginates" : ""
          }`}
          data-columns={layout.columns}
          data-paginates={layout.paginates}
          style={cssVariables}
        >
          {pages.map((page, pageIndex) => (
            <div
              aria-label={`Worksheet page ${pageIndex + 1} of ${pages.length}`}
              className="worksheet-page-group"
              data-page-number={pageIndex + 1}
              data-puzzles-per-page={layout.puzzlesPerPage}
              key={pageIndex}
              role="group"
            >
              <div className="worksheet-page-grid">
                {page.map((presentation, puzzleIndex) => {
                  const currentPuzzleNumber =
                    pageIndex * layout.puzzlesPerPage + puzzleIndex + 1;
                  return (
                    <article
                      className="worksheet-puzzle"
                      key={currentPuzzleNumber}
                    >
                      <h2>
                        KenKen {currentPuzzleNumber} · {presentation.sizeLabel}
                      </h2>
                      <table
                        aria-label={`KenKen puzzle ${currentPuzzleNumber}`}
                        className="kenken-table puzzle-table"
                      >
                        <caption className="sr-only">
                          KenKen puzzle {currentPuzzleNumber}
                        </caption>
                        <tbody>
                          {presentation.rows.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                              {row.map((cell) => (
                                <td
                                  aria-label={`Row ${cell.row + 1}, column ${
                                    cell.column + 1
                                  }; cage ${cell.cageNumber}; clue ${cell.cageLabel}`}
                                  className={`puzzle-cell ${cell.classes.join(" ")}`}
                                  key={cell.column}
                                >
                                  {cell.label === null ? null : (
                                    <span className="kenken-cage-label">
                                      {cell.label}
                                    </span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {includeAnswerKey ? (
        <AnswerKey visible={showAnswers}>
          {presentations.map((presentation, index) => (
            <article className="answer-puzzle" key={index}>
              <h3>KenKen {index + 1}</h3>
              <table
                aria-label={`KenKen answers for puzzle ${index + 1}`}
                className="kenken-answer-table"
              >
                <tbody>
                  {presentation.answerRows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((answer, columnIndex) => (
                        <td key={columnIndex}>{answer}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
        </AnswerKey>
      ) : null}
    </section>
  );
}
