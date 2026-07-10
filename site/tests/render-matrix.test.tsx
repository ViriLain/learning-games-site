// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KenKenWorksheet } from "../components/worksheet/kenken-worksheet";
import { SymbolGridWorksheet } from "../components/worksheet/symbol-grid-worksheet";
import {
  MIN_PRINTABLE_CELL_INCHES,
  calculateWorksheetLayout,
  groupWorksheetPages,
  worksheetLayoutCssVariables,
} from "../lib/presentation/layout";
import { KENKEN_PRESET_NAMES, KENKEN_PRESETS } from "../lib/puzzles/kenken/config";
import { generateKenKen } from "../lib/puzzles/kenken/generate";
import type { KenKenPuzzle } from "../lib/puzzles/kenken/types";
import { createSeededRandom } from "../lib/puzzles/random";
import {
  SYMBOL_GRID_PRESET_NAMES,
  SYMBOL_GRID_PRESETS,
} from "../lib/puzzles/symbol-grid/config";
import { generateSymbolGrid } from "../lib/puzzles/symbol-grid/generate";
import type {
  SymbolGridGenerationSettings,
  SymbolGridPuzzle,
} from "../lib/puzzles/symbol-grid/types";
import type { Result } from "../lib/puzzles/result";
import {
  validateSymbolGridSettings,
  type WorksheetCount,
} from "../lib/puzzles/validation";

const WORKSHEET_COUNTS = [1, 2, 4] as const satisfies readonly WorksheetCount[];
const ANSWER_KEY_OPTIONS = [false, true] as const;

type CanonicalRenderCase =
  | {
      readonly puzzleType: "symbol-grid";
      readonly presetName: (typeof SYMBOL_GRID_PRESET_NAMES)[number];
      readonly count: WorksheetCount;
      readonly includeAnswerKey: boolean;
      readonly seed: number;
    }
  | {
      readonly puzzleType: "kenken";
      readonly presetName: (typeof KENKEN_PRESET_NAMES)[number];
      readonly count: WorksheetCount;
      readonly includeAnswerKey: boolean;
      readonly seed: number;
    };

const CANONICAL_RENDER_MATRIX: readonly CanonicalRenderCase[] = [
  ...SYMBOL_GRID_PRESET_NAMES.flatMap((presetName, presetIndex) =>
    WORKSHEET_COUNTS.flatMap((count, countIndex) =>
      ANSWER_KEY_OPTIONS.map((includeAnswerKey, answerIndex) => ({
        puzzleType: "symbol-grid" as const,
        presetName,
        count,
        includeAnswerKey,
        seed: 10_000 + presetIndex * 100 + countIndex * 10 + answerIndex,
      })),
    ),
  ),
  ...KENKEN_PRESET_NAMES.flatMap((presetName, presetIndex) =>
    WORKSHEET_COUNTS.flatMap((count, countIndex) =>
      ANSWER_KEY_OPTIONS.map((includeAnswerKey, answerIndex) => ({
        puzzleType: "kenken" as const,
        presetName,
        count,
        includeAnswerKey,
        seed: 20_000 + presetIndex * 100 + countIndex * 10 + answerIndex,
      })),
    ),
  ),
];

interface GenerationFailure {
  readonly message: string;
}

function requireGenerated<T>(
  result: Result<T, GenerationFailure>,
  label: string,
): T {
  if (!result.ok) {
    throw new Error(`${label}: ${result.error.message}`);
  }
  return result.value;
}

function expectLayout(
  container: HTMLElement,
  request: Parameters<typeof calculateWorksheetLayout>[0],
  puzzleCount: number,
) {
  const expected = calculateWorksheetLayout(request);
  const layout = container.querySelector<HTMLElement>(".worksheet-layout");
  expect(layout).not.toBeNull();
  expect(layout).toHaveAttribute("data-columns", String(expected.columns));
  expect(layout).toHaveAttribute("data-paginates", String(expected.paginates));

  for (const [name, value] of Object.entries(
    worksheetLayoutCssVariables(expected),
  )) {
    expect(layout?.style.getPropertyValue(name), name).toBe(value);
  }

  const pageGroups = container.querySelectorAll(".worksheet-page-group");
  expect(pageGroups).toHaveLength(
    Math.ceil(puzzleCount / expected.puzzlesPerPage),
  );
  for (const [pageIndex, page] of pageGroups.entries()) {
    expect(page).toHaveAttribute("data-page-number", String(pageIndex + 1));
    expect(page).toHaveAttribute(
      "data-puzzles-per-page",
      String(expected.puzzlesPerPage),
    );
  }
}

function expectAnswerStructure(
  container: HTMLElement,
  includeAnswerKey: boolean,
  tableSelector: string,
  count: number,
) {
  const answerKey = container.querySelector<HTMLElement>(
    '.answer-key[aria-label="Answer key"]',
  );
  const answerTables = container.querySelectorAll(tableSelector);

  if (includeAnswerKey) {
    expect(answerKey).not.toBeNull();
    expect(answerKey).toHaveClass("answer-key--screen-hidden");
    expect(answerTables).toHaveLength(count);
  } else {
    expect(answerKey).toBeNull();
    expect(answerTables).toHaveLength(0);
  }
}

function generateSymbolGridWorksheet(
  settings: SymbolGridGenerationSettings,
  count: WorksheetCount,
  seed: number,
): readonly SymbolGridPuzzle[] {
  const random = createSeededRandom(seed);
  return Array.from({ length: count }, (_, index) =>
    requireGenerated(
      generateSymbolGrid(settings, random),
      `Symbol Grid ${index + 1}`,
    ),
  );
}

function renderSymbolGridCase(
  settings: SymbolGridGenerationSettings,
  count: WorksheetCount,
  includeAnswerKey: boolean,
  seed: number,
) {
  const puzzles = generateSymbolGridWorksheet(settings, count, seed);
  const { container } = render(
    <SymbolGridWorksheet
      includeAnswerKey={includeAnswerKey}
      onNewWorksheet={() => undefined}
      puzzles={puzzles}
    />,
  );

  const puzzleTables = container.querySelectorAll<HTMLTableElement>(
    'table[aria-label^="Symbol Grid puzzle "]',
  );
  expect(puzzleTables).toHaveLength(count);
  for (const table of puzzleTables) {
    expect(table.querySelectorAll("tbody tr")).toHaveLength(settings.gridSize);
    expect(table.querySelectorAll("tbody td.puzzle-cell")).toHaveLength(
      settings.gridSize * settings.gridSize,
    );
  }

  const palettes = container.querySelectorAll(".symbol-grid-palette");
  expect(palettes).toHaveLength(count);
  for (const palette of palettes) {
    expect(palette.querySelectorAll("li")).toHaveLength(settings.numSymbols);
    expect(palette).toHaveTextContent(
      `Values: ${settings.valueMin}–${settings.valueMax}`,
    );
  }

  expectLayout(
    container,
    { puzzleType: "symbol-grid", size: settings.gridSize, count },
    count,
  );
  expectAnswerStructure(
    container,
    includeAnswerKey,
    'table[aria-label^="Symbol Grid answers for puzzle "]',
    count,
  );

  if (includeAnswerKey) {
    for (const table of container.querySelectorAll<HTMLTableElement>(
      'table[aria-label^="Symbol Grid answers for puzzle "]',
    )) {
      expect(table.querySelectorAll("tbody tr")).toHaveLength(
        settings.numSymbols,
      );
    }
  }
}

function generateKenKenWorksheet(
  presetName: (typeof KENKEN_PRESET_NAMES)[number],
  count: WorksheetCount,
  seed: number,
): readonly KenKenPuzzle[] {
  const preset = KENKEN_PRESETS[presetName];
  const random = createSeededRandom(seed);
  return Array.from({ length: count }, (_, index) =>
    requireGenerated(generateKenKen(preset, random), `KenKen ${index + 1}`),
  );
}

function renderKenKenCase(
  presetName: (typeof KENKEN_PRESET_NAMES)[number],
  count: WorksheetCount,
  includeAnswerKey: boolean,
  seed: number,
) {
  const preset = KENKEN_PRESETS[presetName];
  const puzzles = generateKenKenWorksheet(presetName, count, seed);
  const { container } = render(
    <KenKenWorksheet
      includeAnswerKey={includeAnswerKey}
      onNewWorksheet={() => undefined}
      puzzles={puzzles}
    />,
  );

  const puzzleTables = container.querySelectorAll<HTMLTableElement>(
    'table[aria-label^="KenKen puzzle "]',
  );
  expect(puzzleTables).toHaveLength(count);
  for (const table of puzzleTables) {
    expect(table.querySelectorAll("tbody tr")).toHaveLength(preset.size);
    expect(table.querySelectorAll("tbody td.puzzle-cell")).toHaveLength(
      preset.size * preset.size,
    );
  }
  const headings = container.querySelectorAll(".worksheet-puzzle h2");
  expect(headings).toHaveLength(count);
  for (const heading of headings) {
    expect(heading).toHaveTextContent(`${preset.size}×${preset.size}`);
  }

  expectLayout(
    container,
    { puzzleType: "kenken", size: preset.size, count },
    count,
  );
  expectAnswerStructure(
    container,
    includeAnswerKey,
    'table[aria-label^="KenKen answers for puzzle "]',
    count,
  );

  if (includeAnswerKey) {
    for (const table of container.querySelectorAll<HTMLTableElement>(
      'table[aria-label^="KenKen answers for puzzle "]',
    )) {
      expect(table.querySelectorAll("tbody td")).toHaveLength(
        preset.size * preset.size,
      );
    }
  }
}

afterEach(cleanup);

describe("canonical worksheet render matrix", () => {
  it("contains exactly 48 puzzle, preset, count, and answer-key cases", () => {
    expect(CANONICAL_RENDER_MATRIX).toHaveLength(48);
    expect(
      new Set(CANONICAL_RENDER_MATRIX.map((entry) => entry.seed)).size,
    ).toBe(48);
  });

  it.each(CANONICAL_RENDER_MATRIX)(
    "$puzzleType $presetName count $count answers $includeAnswerKey",
    (testCase) => {
      if (testCase.puzzleType === "symbol-grid") {
        renderSymbolGridCase(
          SYMBOL_GRID_PRESETS[testCase.presetName],
          testCase.count,
          testCase.includeAnswerKey,
          testCase.seed,
        );
        return;
      }

      renderKenKenCase(
        testCase.presetName,
        testCase.count,
        testCase.includeAnswerKey,
        testCase.seed,
      );
    },
    2_000,
  );
});

const CUSTOM_SYMBOL_GRID_SETTINGS = [
  {
    label: "minimum supported settings",
    settings: {
      gridSize: 2,
      numSymbols: 2,
      valueMin: 1,
      valueMax: 2,
      hintFraction: 0,
      distinctValues: false,
    },
    seed: 30_000,
  },
  {
    label: "maximum supported settings",
    settings: {
      gridSize: 8,
      numSymbols: 12,
      valueMin: 50,
      valueMax: 100,
      hintFraction: 1,
      distinctValues: true,
    },
    seed: 40_000,
  },
] as const satisfies readonly {
  readonly label: string;
  readonly settings: SymbolGridGenerationSettings;
  readonly seed: number;
}[];

const CUSTOM_RENDER_CASES = CUSTOM_SYMBOL_GRID_SETTINGS.flatMap(
  ({ label, settings, seed }, settingsIndex) =>
    ([1, 4] as const).flatMap((count, countIndex) =>
      ANSWER_KEY_OPTIONS.map((includeAnswerKey, answerIndex) => ({
        label,
        settings,
        count,
        includeAnswerKey,
        seed: seed + settingsIndex * 100 + countIndex * 10 + answerIndex,
      })),
    ),
);

describe("Custom Symbol Grid render boundaries", () => {
  it.each(CUSTOM_RENDER_CASES)(
    "$label count $count answers $includeAnswerKey",
    ({ settings, count, includeAnswerKey, seed }) => {
      const validation = validateSymbolGridSettings({
        gridSize: settings.gridSize,
        symbolCount: settings.numSymbols,
        valueMin: settings.valueMin,
        valueMax: settings.valueMax,
        distinctValues: settings.distinctValues,
        hintFraction: settings.hintFraction,
        worksheetCount: count,
      });
      expect(validation.ok).toBe(true);

      renderSymbolGridCase(
        settings,
        count,
        includeAnswerKey,
        seed,
      );
    },
    2_000,
  );

  it("keeps the supported maximum in two columns and paginates only a deliberate oversize probe", () => {
    const supportedMaximum = calculateWorksheetLayout({
      puzzleType: "symbol-grid",
      size: 8,
      count: 4,
    });
    expect(supportedMaximum).toMatchObject({
      columns: 2,
      puzzlesPerPage: 4,
      paginates: false,
    });
    expect(supportedMaximum.cellSizeInches).toBeGreaterThanOrEqual(
      MIN_PRINTABLE_CELL_INCHES,
    );

    const deliberateOversizeProbe = calculateWorksheetLayout({
      puzzleType: "symbol-grid",
      size: 10,
      count: 4,
    });
    expect(deliberateOversizeProbe).toMatchObject({
      columns: 1,
      puzzlesPerPage: 2,
      paginates: true,
    });
    expect(deliberateOversizeProbe.cellSizeInches).toBeGreaterThanOrEqual(
      MIN_PRINTABLE_CELL_INCHES,
    );
    expect(groupWorksheetPages([1, 2, 3, 4], deliberateOversizeProbe)).toEqual(
      [[1, 2], [3, 4]],
    );
  });
});
