// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KenKenWorksheet } from "../../components/worksheet/kenken-worksheet";
import { SymbolGridWorksheet } from "../../components/worksheet/symbol-grid-worksheet";
import type { KenKenPuzzle } from "../../lib/puzzles/kenken/types";
import type { SymbolGridPuzzle } from "../../lib/puzzles/symbol-grid/types";

const SYMBOL_GRID_PUZZLE: SymbolGridPuzzle = {
  grid: [
    [0, 1],
    [1, 0],
  ],
  symbolValues: [2, 3],
  hints: [
    { axis: "row", index: 0, total: 5 },
    { axis: "col", index: 0, total: 5 },
  ],
  numSymbols: 2,
  valueMin: 1,
  valueMax: 5,
};

const KENKEN_PUZZLE: KenKenPuzzle = {
  size: 3,
  solution: [
    [1, 2, 3],
    [2, 3, 1],
    [3, 1, 2],
  ],
  cages: [
    {
      cells: [
        [0, 0],
        [0, 1],
      ],
      target: 3,
      operation: "+",
    },
    { cells: [[0, 2]], target: 3, operation: "" },
    { cells: [[1, 0]], target: 2, operation: "" },
    { cells: [[1, 1]], target: 3, operation: "" },
    { cells: [[1, 2]], target: 1, operation: "" },
    { cells: [[2, 0]], target: 3, operation: "" },
    { cells: [[2, 1]], target: 1, operation: "" },
    { cells: [[2, 2]], target: 2, operation: "" },
  ],
};

function makeLargeSymbolGrid(size: number): SymbolGridPuzzle {
  return {
    grid: Array.from({ length: size }, () =>
      Array.from({ length: size }, () => 0),
    ),
    symbolValues: [2],
    hints: [],
    numSymbols: 1,
    valueMin: 1,
    valueMax: 5,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Symbol Grid worksheet", () => {
  it.each([1, 2, 4] as const)(
    "renders %i semantic puzzle tables with the matching layout",
    (count) => {
      const puzzles = Array.from({ length: count }, () => SYMBOL_GRID_PUZZLE);
      const { container } = render(
        <SymbolGridWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={puzzles}
        />,
      );

      expect(
        screen.getAllByRole("table", { name: /Symbol Grid puzzle \d/ }),
      ).toHaveLength(count);
      const layout = container.querySelector(".worksheet-layout");
      expect(layout).toHaveAttribute(
        "data-columns",
        count === 4 ? "2" : "1",
      );
      expect(layout).toHaveStyle({
        "--worksheet-cell-size": count === 1 ? "0.75in" : "0.5in",
        "--worksheet-columns": count === 4 ? "2" : "1",
        "--worksheet-gutter": "0.25in",
      });
    },
  );

  it("renders symbols, row and column hints, palette, and adapter-derived answers", () => {
    render(
      <SymbolGridWorksheet
        includeAnswerKey
        onNewWorksheet={() => undefined}
        puzzles={[SYMBOL_GRID_PUZZLE]}
      />,
    );

    const puzzle = screen.getByRole("table", { name: "Symbol Grid puzzle 1" });
    expect(within(puzzle).getByLabelText("Row 1 sum")).toHaveTextContent("5");
    expect(within(puzzle).getByLabelText("Row 2 sum")).toHaveTextContent("—");
    expect(within(puzzle).getByLabelText("Column 1 sum")).toHaveTextContent("5");
    expect(within(puzzle).getByLabelText("Column 2 sum")).toHaveTextContent("—");

    const palette = screen.getByRole("list", {
      name: "Symbol palette for puzzle 1",
    });
    expect(within(palette).getByText("★")).toBeInTheDocument();
    expect(within(palette).getByText("♦")).toBeInTheDocument();
    expect(screen.getByText("Values: 1–5")).toBeInTheDocument();

    const answers = screen.getByRole("table", {
      name: "Symbol Grid answers for puzzle 1",
      hidden: true,
    });
    expect(within(answers).getByText("2")).toBeInTheDocument();
    expect(within(answers).getByText("3")).toBeInTheDocument();
  });

  it("groups fallback layouts into physical page wrappers", () => {
    const largePuzzle = makeLargeSymbolGrid(10);
    render(
      <SymbolGridWorksheet
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
        puzzles={[largePuzzle, largePuzzle, largePuzzle, largePuzzle]}
      />,
    );

    const pages = screen.getAllByRole("group", { name: /Worksheet page/ });
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveAttribute("data-puzzles-per-page", "2");
    expect(pages[1]).toHaveAttribute("data-page-number", "2");
  });
});

describe("KenKen worksheet", () => {
  it("renders adapter-derived cage labels, edges, and answer rows", () => {
    render(
      <KenKenWorksheet
        includeAnswerKey
        onNewWorksheet={() => undefined}
        puzzles={[KENKEN_PUZZLE]}
      />,
    );

    const puzzle = screen.getByRole("table", { name: "KenKen puzzle 1" });
    const firstCell = within(puzzle).getByLabelText("Row 1, column 1");
    expect(firstCell).toHaveTextContent("3+");
    expect(firstCell).toHaveClass("cage-top", "cage-bottom", "cage-left");
    expect(firstCell).not.toHaveClass("cage-right");

    const answers = screen.getByRole("table", {
      name: "KenKen answers for puzzle 1",
      hidden: true,
    });
    expect(within(answers).getAllByRole("cell", { hidden: true })).toHaveLength(9);
    expect(within(answers).getAllByRole("cell", { hidden: true })[0]).toHaveTextContent(
      "1",
    );
  });
});

describe("worksheet controls and answers", () => {
  it("keeps an included answer section separate and screen-hidden until requested", async () => {
    const user = userEvent.setup();
    render(
      <SymbolGridWorksheet
        includeAnswerKey
        onNewWorksheet={() => undefined}
        puzzles={[SYMBOL_GRID_PUZZLE]}
      />,
    );

    const answerKey = document.querySelector<HTMLElement>(
      '.answer-key[aria-label="Answer key"]',
    );
    expect(answerKey).not.toBeNull();
    expect(answerKey).toHaveClass("answer-key", "answer-key--screen-hidden");
    expect(answerKey).toHaveAttribute("aria-hidden", "true");
    expect(answerKey).not.toBe(
      screen.getByRole("region", { name: "Printable puzzles" }),
    );

    const toggle = screen.getByRole("checkbox", {
      name: "Show answers on screen",
    });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    expect(answerKey).not.toHaveClass("answer-key--screen-hidden");
    expect(answerKey).toHaveAttribute("aria-hidden", "false");
  });

  it("omits the answer section and toggle when answers were excluded", () => {
    render(
      <KenKenWorksheet
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
        puzzles={[KENKEN_PUZZLE]}
      />,
    );

    expect(
      screen.queryByRole("region", { name: "Answer key", hidden: true }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Show answers on screen" }),
    ).not.toBeInTheDocument();
  });

  it("prints through the browser and starts a new worksheet on request", () => {
    const onNewWorksheet = vi.fn();
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(
      <KenKenWorksheet
        includeAnswerKey
        onNewWorksheet={onNewWorksheet}
        puzzles={[KENKEN_PUZZLE]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Print worksheet" }));
    expect(print).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "New worksheet" }));
    expect(onNewWorksheet).toHaveBeenCalledOnce();
  });
});
