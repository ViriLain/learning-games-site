// @vitest-environment jsdom

import { readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnswerKey } from "../../components/worksheet/answer-key";
import { KenKenWorksheet } from "../../components/worksheet/kenken-worksheet";
import { SymbolGridWorksheet } from "../../components/worksheet/symbol-grid-worksheet";
import type { KenKenPuzzle } from "../../lib/puzzles/kenken/types";
import {
  SYMBOLS,
  SYMBOL_CSS_COLORS,
} from "../../lib/puzzles/symbol-grid/config";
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

function makeKenKen(size: number): KenKenPuzzle {
  const solution = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => ((row + column) % size) + 1),
  );
  return {
    size,
    solution,
    cages: solution.flatMap((row, rowIndex) =>
      row.map((value, columnIndex) => ({
        cells: [[rowIndex, columnIndex]] as const,
        target: value,
        operation: "" as const,
      })),
    ),
  };
}

const ALL_SYMBOLS_PUZZLE: SymbolGridPuzzle = {
  grid: Array.from({ length: 8 }, (_, row) =>
    Array.from({ length: 8 }, (_, column) => (row * 8 + column) % SYMBOLS.length),
  ),
  symbolValues: SYMBOLS.map((_, index) => index + 1),
  hints: [],
  numSymbols: SYMBOLS.length,
  valueMin: 1,
  valueMax: SYMBOLS.length,
};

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
      expect(container.querySelector(".worksheet-view")).toHaveStyle({
        "--worksheet-heading-budget": "0.65in",
        "--worksheet-palette-budget": "0.55in",
        "--worksheet-puzzle-gap": "0.28in",
        "--worksheet-puzzle-heading-budget": "0.25in",
        "--worksheet-safe-height": "10in",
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
    expect(within(puzzle).getByLabelText("Row 1 sum: 5")).toHaveTextContent("5");
    expect(within(puzzle).getByLabelText("Row 2 sum: no clue")).toHaveTextContent(
      "—",
    );
    expect(within(puzzle).getByLabelText("Column 1 sum: 5")).toHaveTextContent(
      "5",
    );
    expect(
      within(puzzle).getByLabelText("Column 2 sum: no clue"),
    ).toHaveTextContent("—");

    const palette = screen.getByRole("list", {
      name: "Symbol palette for puzzle 1",
    });
    const starBlank = within(palette).getByRole("listitem", {
      name: "★, value blank",
    });
    const diamondBlank = within(palette).getByRole("listitem", {
      name: "♦, value blank",
    });
    const starSymbol = within(starBlank).getByText("★");
    expect(starSymbol).toHaveAttribute("aria-hidden", "true");
    expect(starSymbol).toHaveClass("symbol-mark");
    expect(starSymbol).not.toHaveClass("symbol-value-blank");
    expect(starBlank.querySelector(".symbol-value-blank")).toHaveTextContent(
      "= ______",
    );
    expect(within(diamondBlank).getByText("♦")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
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

  it.each([
    [2, 1, 7.47 / 17.3],
    [4, 2, 3.5 / 9],
  ] as const)(
    "bounds every 12-symbol palette for a size-8 count-%i worksheet",
    (count, columns, expectedCellSize) => {
      const { container } = render(
        <SymbolGridWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={Array.from({ length: count }, () => ALL_SYMBOLS_PUZZLE)}
        />,
      );

      const palettes = Array.from(
        container.querySelectorAll<HTMLElement>(".symbol-grid-palette"),
      );
      expect(palettes).toHaveLength(count);
      for (const palette of palettes) {
        expect(palette).toHaveStyle({ "--worksheet-symbol-count": "12" });
      }

      const marks = Array.from(
        palettes[0].querySelectorAll<HTMLElement>(".symbol-mark"),
      );
      expect(marks).toHaveLength(SYMBOL_CSS_COLORS.length);
      for (const [index, color] of SYMBOL_CSS_COLORS.entries()) {
        expect(marks[index]).toHaveClass("symbol-mark");
        expect(marks[index]).toHaveStyle({ color });
      }

      const layout =
        container.querySelector<HTMLElement>(".worksheet-layout");
      expect(layout).toHaveAttribute("data-columns", String(columns));
      expect(
        Number.parseFloat(
          layout?.style.getPropertyValue("--worksheet-cell-size") ?? "NaN",
        ),
      ).toBeCloseTo(expectedCellSize, 10);

      const globalCss = readFileSync("app/globals.css", "utf8");
      expect(globalCss).toMatch(
        /\.symbol-mark\s*{[^}]*-webkit-text-stroke:[^;}]+;[^}]*paint-order:[^;}]+;[^}]*text-shadow:/,
      );

      const printCss = readFileSync("app/print.css", "utf8");
      expect(printCss).toMatch(
        /\.symbol-grid-palette ul\s*{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(\s*var\(--worksheet-symbol-count\),\s*minmax\(0,\s*1fr\)\s*\)/,
      );
      expect(printCss).toMatch(
        /\.symbol-grid-palette li\s*{[^}]*display:\s*grid;[^}]*font-size:\s*0;/,
      );
      expect(printCss).toMatch(
        /\.symbol-grid-palette li \.symbol-mark\s*{[^}]*font-size:\s*9pt;/,
      );
      expect(printCss).toMatch(
        /\.symbol-grid-palette li \.symbol-value-blank\s*{[^}]*font-size:\s*0;[^}]*border-bottom:/,
      );
      expect(printCss).not.toMatch(
        /\.symbol-grid-palette li span\[aria-hidden="true"\]\s*{/,
      );
    },
  );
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
    const firstCell = within(puzzle).getByLabelText(
      "Row 1, column 1; cage 1; clue 3+",
    );
    const secondCell = within(puzzle).getByLabelText(
      "Row 1, column 2; cage 1; clue 3+",
    );
    expect(firstCell).toHaveTextContent("3+");
    expect(secondCell).toBeEmptyDOMElement();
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

  it("keeps ordinary internal grid borders at non-text contrast", () => {
    const globalCss = readFileSync("app/globals.css", "utf8");
    const border = globalCss.match(
      /\.kenken-table \.puzzle-cell\s*{[^}]*border:\s*1px solid rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/,
    );

    expect(border).not.toBeNull();
    const [, red, green, blue, alpha] = border as RegExpMatchArray;
    const compositeChannels = [red, green, blue].map(
      (channel) => Number(channel) * Number(alpha) + 255 * (1 - Number(alpha)),
    );
    const luminance = compositeChannels
      .map((channel) => channel / 255)
      .map((channel) =>
        channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4,
      )
      .reduce(
        (total, channel, index) =>
          total + channel * [0.2126, 0.7152, 0.0722][index],
        0,
      );
    const contrastAgainstWhite = 1.05 / (luminance + 0.05);

    expect(contrastAgainstWhite).toBeGreaterThanOrEqual(3);
  });
});

describe("worksheet controls and answers", () => {
  it("preserves shared AnswerKey output while allowing an additive layout class", () => {
    const { rerender } = render(
      <AnswerKey visible={false}>
        <p>Shared answer</p>
      </AnswerKey>,
    );
    let answerKey = document.querySelector<HTMLElement>(
      '.answer-key[aria-label="Answer key"]',
    );

    expect(answerKey).toHaveAttribute(
      "class",
      "answer-key answer-key--screen-hidden",
    );
    expect(answerKey?.querySelector(".answer-key__heading")).not.toBeNull();
    expect(answerKey?.querySelector(".answer-key__grid")?.textContent).toBe(
      "Shared answer",
    );

    rerender(
      <AnswerKey className="golf-answer-key" visible>
        <p>Golf answer</p>
      </AnswerKey>,
    );
    answerKey = document.querySelector<HTMLElement>(
      '.answer-key[aria-label="Answer key"]',
    );
    expect(answerKey).toHaveAttribute("class", "answer-key golf-answer-key");
    expect(answerKey?.querySelector(".answer-key__grid")?.textContent).toBe(
      "Golf answer",
    );
  });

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
    expect(answerKey).not.toHaveAttribute("aria-hidden");
    expect(answerKey).not.toBe(
      screen.getByRole("region", { name: "Printable puzzles" }),
    );

    const toggle = screen.getByRole("checkbox", {
      name: "Show answers on screen",
    });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    expect(answerKey).not.toHaveClass("answer-key--screen-hidden");
    expect(answerKey).not.toHaveAttribute("aria-hidden");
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

describe("worksheet batch boundaries", () => {
  it.each([
    ["Symbol Grid", "symbol-grid", []],
    ["KenKen", "kenken", []],
  ] as const)("rejects an empty %s batch", (_name, type, puzzles) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        type === "symbol-grid" ? (
          <SymbolGridWorksheet
            includeAnswerKey={false}
            onNewWorksheet={() => undefined}
            puzzles={puzzles}
          />
        ) : (
          <KenKenWorksheet
            includeAnswerKey={false}
            onNewWorksheet={() => undefined}
            puzzles={puzzles}
          />
        ),
      ),
    ).toThrow(/at least one puzzle/i);
  });

  it("rejects unsupported batch counts before layout", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        <SymbolGridWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={[
            SYMBOL_GRID_PUZZLE,
            SYMBOL_GRID_PUZZLE,
            SYMBOL_GRID_PUZZLE,
          ]}
        />,
      ),
    ).toThrow("A Symbol Grid worksheet must contain 1, 2, or 4 puzzles.");
    expect(() =>
      render(
        <KenKenWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={[KENKEN_PUZZLE, KENKEN_PUZZLE, KENKEN_PUZZLE]}
        />,
      ),
    ).toThrow("A KenKen worksheet must contain 1, 2, or 4 puzzles.");
  });

  it("rejects heterogeneous puzzle sizes before layout", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() =>
      render(
        <SymbolGridWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={[SYMBOL_GRID_PUZZLE, makeLargeSymbolGrid(3)]}
        />,
      ),
    ).toThrow(
      "All Symbol Grid puzzles in a worksheet must have the same size.",
    );
    expect(() =>
      render(
        <KenKenWorksheet
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
          puzzles={[KENKEN_PUZZLE, makeKenKen(2)]}
        />,
      ),
    ).toThrow("All KenKen puzzles in a worksheet must have the same size.");
  });

  it("keeps print budgets connected to layout-owned CSS variables", () => {
    const printCss = readFileSync(
      "app/print.css",
      "utf8",
    );

    expect(printCss).toMatch(
      /\.worksheet-heading\s*{[^}]*block-size:\s*var\(--worksheet-heading-budget\)/,
    );
    expect(printCss).toMatch(
      /\.worksheet-puzzle h2\s*{[^}]*block-size:\s*var\(--worksheet-puzzle-heading-budget\)/,
    );
    expect(printCss).toMatch(
      /\.symbol-grid-palette\s*{[^}]*block-size:\s*var\(--worksheet-palette-budget\)/,
    );
    expect(printCss).toMatch(
      /\.worksheet-page-grid\s*{[^}]*gap:\s*var\(--worksheet-puzzle-gap\)/,
    );
  });

  it("hides the keyboard skip link with the rest of the print interface", () => {
    const printCss = readFileSync("app/print.css", "utf8");
    const interfaceHidingRule = printCss.match(
      /[^{}]*\.site-header-band[^{}]*\{[^{}]*display:\s*none\s*!important;[^{}]*\}/,
    );

    expect(interfaceHidingRule?.[0]).toContain(".skip-link");
  });

  it("prints Symbol Grid solving guidance at a readable eight-point size", () => {
    const printCss = readFileSync("app/print.css", "utf8");

    expect(printCss).toMatch(
      /\.symbol-grid-palette p\s*{[^}]*font-size:\s*8pt;/,
    );
  });
});
