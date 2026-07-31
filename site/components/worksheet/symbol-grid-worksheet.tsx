"use client";

import type { CSSProperties, Ref } from "react";
import { useState } from "react";

import {
  calculateWorksheetLayout,
  groupWorksheetPages,
  worksheetLayoutCssVariables,
} from "../../lib/presentation/layout";
import { buildSymbolGridPresentation } from "../../lib/presentation/symbol-grid";
import type { SymbolGridPuzzle } from "../../lib/puzzles/symbol-grid/types";
import { AnswerKey } from "./answer-key";
import { WorksheetControls } from "./worksheet-controls";

interface SymbolGridWorksheetProps {
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly includeAnswerKey: boolean;
  readonly onNewWorksheet: () => void;
  readonly puzzles: readonly SymbolGridPuzzle[];
}

export function SymbolGridWorksheet({
  headingRef,
  includeAnswerKey,
  onNewWorksheet,
  puzzles,
}: SymbolGridWorksheetProps) {
  const [showAnswers, setShowAnswers] = useState(false);

  if (puzzles.length === 0) {
    throw new RangeError("A Symbol Grid worksheet needs at least one puzzle.");
  }
  if (puzzles.length !== 1 && puzzles.length !== 2 && puzzles.length !== 4) {
    throw new RangeError(
      "A Symbol Grid worksheet must contain 1, 2, or 4 puzzles.",
    );
  }

  const presentations = puzzles.map(buildSymbolGridPresentation);
  const firstPresentation = presentations[0];
  if (
    presentations.some(
      (presentation) => presentation.size !== firstPresentation.size,
    )
  ) {
    throw new RangeError(
      "All Symbol Grid puzzles in a worksheet must have the same size.",
    );
  }
  const layout = calculateWorksheetLayout({
    puzzleType: "symbol-grid",
    size: firstPresentation.size,
    count: puzzles.length as 1 | 2 | 4,
  });
  const pages = groupWorksheetPages(presentations, layout);
  const cssVariables = worksheetLayoutCssVariables(layout) as CSSProperties;

  return (
    <section
      className="worksheet-view"
      aria-labelledby="symbol-grid-worksheet-title"
      style={cssVariables}
    >
      <header className="worksheet-heading">
        <p className="eyebrow">Ready for pencils</p>
        <h1
          id="symbol-grid-worksheet-title"
          ref={headingRef}
          tabIndex={-1}
        >
          Symbol Grid worksheet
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
                      <h2>Symbol Grid {currentPuzzleNumber}</h2>
                      <table
                        aria-label={`Symbol Grid puzzle ${currentPuzzleNumber}`}
                        className="symbol-grid-table puzzle-table"
                      >
                        <caption className="sr-only">
                          Symbol Grid puzzle {currentPuzzleNumber}
                        </caption>
                        <tbody>
                          {presentation.rows.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                              {row.map((cell, columnIndex) => (
                                <td className="puzzle-cell" key={columnIndex}>
                                  <span
                                    className="symbol-mark"
                                    style={{ color: cell.color }}
                                  >
                                    {cell.symbol}
                                  </span>
                                </td>
                              ))}
                              <th
                                aria-label={`Row ${rowIndex + 1} sum: ${
                                  presentation.hintLookup.row[rowIndex] ??
                                  "no clue"
                                }`}
                                className="puzzle-hint puzzle-hint--row"
                                scope="row"
                              >
                                {presentation.hintLookup.row[rowIndex] ?? "—"}
                              </th>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            {presentation.rows.map((_, columnIndex) => (
                              <th
                                aria-label={`Column ${columnIndex + 1} sum: ${
                                  presentation.hintLookup.col[columnIndex] ??
                                  "no clue"
                                }`}
                                className="puzzle-hint puzzle-hint--column"
                                key={columnIndex}
                                scope="col"
                              >
                                {presentation.hintLookup.col[columnIndex] ?? "—"}
                              </th>
                            ))}
                            <td aria-hidden="true" className="puzzle-hint-corner">
                              Σ
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                      <div
                        className="symbol-grid-palette"
                        style={
                          {
                            "--worksheet-symbol-count": String(
                              presentation.symbols.length,
                            ),
                          } as CSSProperties
                        }
                      >
                        <p>{presentation.valueRangeLabel}</p>
                        <ul
                          aria-label={`Symbol palette for puzzle ${currentPuzzleNumber}`}
                        >
                          {presentation.symbols.map((symbol) => (
                            <li
                              aria-label={`${symbol.symbol}, value blank`}
                              key={symbol.symbolIndex}
                            >
                              <span
                                aria-hidden="true"
                                className="symbol-mark"
                                style={{ color: symbol.color }}
                              >
                                {symbol.symbol}
                              </span>
                              <span
                                aria-hidden="true"
                                className="symbol-value-blank"
                              >
                                {" = ______"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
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
              <h3>Symbol Grid {index + 1}</h3>
              <table aria-label={`Symbol Grid answers for puzzle ${index + 1}`}>
                <tbody>
                  {presentation.answerRows.map((answer) => (
                    <tr key={answer.symbolIndex}>
                      <th scope="row">
                        <span
                          className="symbol-mark"
                          style={{ color: answer.color }}
                        >
                          {answer.symbol}
                        </span>
                      </th>
                      <td>{answer.value}</td>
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
