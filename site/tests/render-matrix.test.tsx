// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GolfWorksheet } from "../components/worksheet/golf-worksheet";
import { KenKenWorksheet } from "../components/worksheet/kenken-worksheet";
import { SymbolGridWorksheet } from "../components/worksheet/symbol-grid-worksheet";
import {
  MIN_PRINTABLE_CELL_INCHES,
  calculateWorksheetLayout,
  groupWorksheetPages,
  worksheetLayoutCssVariables,
} from "../lib/presentation/layout";
import { buildKenKenPresentation } from "../lib/presentation/kenken";
import { buildSymbolGridPresentation } from "../lib/presentation/symbol-grid";
import { KENKEN_PRESET_NAMES, KENKEN_PRESETS } from "../lib/puzzles/kenken/config";
import { generateKenKen } from "../lib/puzzles/kenken/generate";
import type { KenKenPuzzle } from "../lib/puzzles/kenken/types";
import { generateGolfCourse } from "../lib/puzzles/golf/generate";
import { parseGolfCourseInput } from "../lib/puzzles/golf/seed";
import type {
  GolfCourse,
  GolfCourseIdentity,
  GolfHoleCount,
  GolfPar,
} from "../lib/puzzles/golf/types";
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
const GOLF_PARS = [3, 4, 5] as const satisfies readonly GolfPar[];
const GOLF_HOLE_COUNTS = [1, 3, 6, 9] as const satisfies readonly GolfHoleCount[];

interface GolfRenderCase {
  readonly par: GolfPar;
  readonly holeCount: GolfHoleCount;
  readonly includeAnswerKey: boolean;
  readonly seed: string;
}

const GOLF_RENDER_CASES: readonly GolfRenderCase[] = GOLF_PARS.flatMap((par) =>
  GOLF_HOLE_COUNTS.flatMap((holeCount) =>
    ANSWER_KEY_OPTIONS.map((includeAnswerKey) => ({
      par,
      holeCount,
      includeAnswerKey,
      seed: `matrix-${par}-${holeCount}`,
    })),
  ),
);

const G1_COMPATIBILITY_RENDER_CASE = {
  par: 4,
  holeCount: 1,
  includeAnswerKey: true,
  seed: "g1-p4-h1:matrix-4-1",
} as const satisfies GolfRenderCase;

/**
 * Grid points tile as one pattern, so the covered lattice is verified through
 * the rect that carries it rather than by counting elements.
 */
function expectGridLattice(map: Element, par: GolfPar): void {
  const { width, height } = GOLF_DIMENSIONS[par];
  const dots = map.querySelector(".golf-map__grid-dots");

  expect(dots).not.toBeNull();
  expect(dots?.getAttribute("width")).toBe(String(24 * 2 + (width - 1) * 32));
  expect(dots?.getAttribute("height")).toBe(String(24 * 2 + (height - 1) * 32));
  expect(map.querySelectorAll("pattern .golf-map__grid-dot")).toHaveLength(1);
}

const GOLF_DIMENSIONS: Readonly<
  Record<GolfPar, Readonly<{ width: number; height: number }>>
> = {
  3: { width: 13, height: 17 },
  4: { width: 15, height: 21 },
  5: { width: 17, height: 25 },
};

const golfCourseCache = new Map<string, GolfCourse>();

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
      ANSWER_KEY_OPTIONS.map((includeAnswerKey) => ({
        puzzleType: "symbol-grid" as const,
        presetName,
        count,
        includeAnswerKey,
        seed: 10_000 + presetIndex * 100 + countIndex * 10,
      })),
    ),
  ),
  ...KENKEN_PRESET_NAMES.flatMap((presetName, presetIndex) =>
    WORKSHEET_COUNTS.flatMap((count, countIndex) =>
      ANSWER_KEY_OPTIONS.map((includeAnswerKey) => ({
        puzzleType: "kenken" as const,
        presetName,
        count,
        includeAnswerKey,
        seed: 20_000 + presetIndex * 100 + countIndex * 10,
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

function textContents(elements: Iterable<Element>) {
  return Array.from(elements, (element) => element.textContent?.trim() ?? "");
}

function golfGenerationKey({
  par,
  holeCount,
  seed,
}: Pick<GolfRenderCase, "par" | "holeCount" | "seed">): string {
  return `${par}|${holeCount}|${seed}`;
}

function golfTupleKey({
  par,
  holeCount,
  includeAnswerKey,
}: GolfRenderCase): string {
  return `${par}|${holeCount}|${includeAnswerKey}`;
}

function parseGolfRenderIdentity(
  testCase: GolfRenderCase,
): GolfCourseIdentity {
  const parsed = parseGolfCourseInput(
    testCase.seed,
    testCase.par,
    testCase.holeCount,
  );
  if (!parsed.ok) {
    throw new Error(`Invalid Golf matrix seed: ${parsed.error.code}`);
  }

  return parsed.value;
}

function generateGolfRenderCourse(testCase: GolfRenderCase): GolfCourse {
  const identity = parseGolfRenderIdentity(testCase);

  const cached = golfCourseCache.get(identity.courseCode);
  if (cached !== undefined) {
    return cached;
  }

  const course = requireGenerated(
    generateGolfCourse(identity),
    `Golf Par ${testCase.par}, ${testCase.holeCount} holes`,
  );
  golfCourseCache.set(identity.courseCode, course);
  return course;
}

function expectGolfIdentity(
  page: Element,
  course: Pick<GolfCourse, "seed" | "courseCode">,
): void {
  expect(textContents(page.querySelectorAll("code"))).toEqual([
    course.seed,
    course.courseCode,
  ]);
}

function expectVersionedSlopeTopology(
  map: Element,
  generatorVersion: GolfCourseIdentity["generatorVersion"],
): void {
  if (generatorVersion === 1) {
    expect(map.querySelectorAll(".golf-map__slope-layer")).toHaveLength(1);
    expect(map.querySelectorAll(".golf-map__slope").length).toBeGreaterThan(0);
    expect(
      map.querySelectorAll(".golf-map__slope-caret").length,
    ).toBeGreaterThan(0);
    expect(map.querySelectorAll('[class*="slope-region"]')).toHaveLength(0);
    return;
  }

  expect(map.querySelectorAll(".golf-map__slope-layer")).toHaveLength(0);
  expect(map.querySelectorAll(".golf-map__slope-region-layer")).toHaveLength(1);
  expect(
    map.querySelectorAll(".golf-map__slope-region").length,
  ).toBeGreaterThan(0);
}

function renderGolfCase(testCase: GolfRenderCase): {
  readonly container: HTMLElement;
  readonly course: GolfCourse;
} {
  const expectedIdentity = parseGolfRenderIdentity(testCase);
  const course = generateGolfRenderCourse(testCase);
  const { container } = render(
    <GolfWorksheet
      course={course}
      includeAnswerKey={testCase.includeAnswerKey}
      onNewWorksheet={() => undefined}
    />,
  );

  expect(course).toMatchObject(expectedIdentity);
  expect(course.holes).toHaveLength(testCase.holeCount);
  for (const [index, hole] of course.holes.entries()) {
    expect(hole.holeNumber).toBe(index + 1);
    expect(hole.par).toBe(testCase.par);
    expect(hole).toMatchObject(GOLF_DIMENSIONS[testCase.par]);
    expect(hole.solution).toHaveLength(testCase.par);
  }

  const rulesPages = container.querySelectorAll<HTMLElement>(
    '[data-print-page="golf-rules"]',
  );
  const holePages = container.querySelectorAll<HTMLElement>(
    ".golf-hole-page[data-print-page]",
  );
  const scorecardPages = container.querySelectorAll<HTMLElement>(
    '[data-print-page="golf-scorecard"]',
  );
  const answerPages = container.querySelectorAll<HTMLElement>(
    ".golf-answer-page[data-print-page]",
  );

  expect(rulesPages).toHaveLength(1);
  expect(holePages).toHaveLength(testCase.holeCount);
  expect(scorecardPages).toHaveLength(1);
  expect(answerPages).toHaveLength(
    testCase.includeAnswerKey ? testCase.holeCount : 0,
  );
  expect(container.querySelectorAll(".golf-answer-key")).toHaveLength(
    testCase.includeAnswerKey ? 1 : 0,
  );

  const expectedPageIds = [
    "golf-rules",
    ...course.holes.map((hole) => `golf-hole-${hole.holeNumber}`),
    "golf-scorecard",
    ...(testCase.includeAnswerKey
      ? course.holes.map((hole) => `golf-answer-${hole.holeNumber}`)
      : []),
  ];
  const renderedPageIds = Array.from(
    container.querySelectorAll<HTMLElement>("[data-print-page]"),
    (page) => page.dataset.printPage ?? "",
  );
  expect(renderedPageIds).toEqual(expectedPageIds);
  expect(new Set(renderedPageIds).size).toBe(renderedPageIds.length);

  expectGolfIdentity(rulesPages[0], course);
  expectGolfIdentity(scorecardPages[0], course);
  for (const [index, page] of holePages.entries()) {
    expectGolfIdentity(page, course);
    const maps = page.querySelectorAll(
      "svg.golf-map:not(.golf-map--compact)",
    );
    expect(maps).toHaveLength(1);
    expectGridLattice(maps[0], testCase.par);
    expectVersionedSlopeTopology(maps[0], course.generatorVersion);
    expect(course.holes[index].solution).toHaveLength(testCase.par);
  }
  for (const page of answerPages) {
    expectGolfIdentity(page, course);
    const maps = page.querySelectorAll("svg.golf-map.golf-map--compact");
    expect(maps).toHaveLength(1);
    expectGridLattice(maps[0], testCase.par);
    expectVersionedSlopeTopology(maps[0], course.generatorVersion);
    expect(maps[0].querySelectorAll(".golf-map__route-segment")).toHaveLength(
      testCase.par,
    );
    expect(page.querySelectorAll(".golf-answer-page__strokes > li")).toHaveLength(
      testCase.par,
    );
  }

  return { container, course };
}

function renderSymbolGridCase(
  settings: SymbolGridGenerationSettings,
  count: WorksheetCount,
  includeAnswerKey: boolean,
  seed: number,
) {
  const puzzles = generateSymbolGridWorksheet(settings, count, seed);
  const presentations = puzzles.map(buildSymbolGridPresentation);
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
  for (const [puzzleIndex, table] of puzzleTables.entries()) {
    const presentation = presentations[puzzleIndex];
    expect(table.querySelectorAll("tbody tr")).toHaveLength(settings.gridSize);
    expect(table.querySelectorAll("tbody td.puzzle-cell")).toHaveLength(
      settings.gridSize * settings.gridSize,
    );
    expect(
      textContents(table.querySelectorAll("tbody td.puzzle-cell .symbol-mark")),
    ).toEqual(presentation.rows.flat().map((cell) => cell.symbol));

    const renderedRowHints = table.querySelectorAll<HTMLElement>(
      "tbody th.puzzle-hint--row",
    );
    expect(renderedRowHints).toHaveLength(presentation.size);
    for (const [rowIndex, hint] of renderedRowHints.entries()) {
      const expectedHint = presentation.hintLookup.row[rowIndex];
      expect(hint.textContent?.trim()).toBe(
        expectedHint === undefined ? "—" : String(expectedHint),
      );
      expect(hint).toHaveAttribute(
        "aria-label",
        `Row ${rowIndex + 1} sum: ${expectedHint ?? "no clue"}`,
      );
    }

    const renderedColumnHints = table.querySelectorAll<HTMLElement>(
      "tfoot th.puzzle-hint--column",
    );
    expect(renderedColumnHints).toHaveLength(presentation.size);
    for (const [columnIndex, hint] of renderedColumnHints.entries()) {
      const expectedHint = presentation.hintLookup.col[columnIndex];
      expect(hint.textContent?.trim()).toBe(
        expectedHint === undefined ? "—" : String(expectedHint),
      );
      expect(hint).toHaveAttribute(
        "aria-label",
        `Column ${columnIndex + 1} sum: ${expectedHint ?? "no clue"}`,
      );
    }
  }

  const palettes = container.querySelectorAll(".symbol-grid-palette");
  expect(palettes).toHaveLength(count);
  for (const [puzzleIndex, palette] of palettes.entries()) {
    const presentation = presentations[puzzleIndex];
    expect(palette.querySelectorAll("li")).toHaveLength(settings.numSymbols);
    expect(palette).toHaveTextContent(presentation.valueRangeLabel);
    expect(
      textContents(palette.querySelectorAll("li .symbol-mark")),
    ).toEqual(
      presentation.symbols.map((symbol) => symbol.symbol),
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
    const answerTables = container.querySelectorAll<HTMLTableElement>(
      'table[aria-label^="Symbol Grid answers for puzzle "]',
    );
    for (const [puzzleIndex, table] of answerTables.entries()) {
      const presentation = presentations[puzzleIndex];
      expect(table.querySelectorAll("tbody tr")).toHaveLength(
        settings.numSymbols,
      );
      expect(textContents(table.querySelectorAll("tbody tr td"))).toEqual(
        presentation.answerRows.map((answer) => String(answer.value)),
      );
      expect(
        textContents(table.querySelectorAll("tbody tr th .symbol-mark")),
      ).toEqual(presentation.answerRows.map((answer) => answer.symbol));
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
  const presentations = puzzles.map(buildKenKenPresentation);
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
  for (const [puzzleIndex, table] of puzzleTables.entries()) {
    const presentation = presentations[puzzleIndex];
    expect(table.querySelectorAll("tbody tr")).toHaveLength(preset.size);
    const renderedCells = table.querySelectorAll<HTMLElement>(
      "tbody td.puzzle-cell",
    );
    expect(renderedCells).toHaveLength(
      preset.size * preset.size,
    );
    for (const [cellIndex, renderedCell] of renderedCells.entries()) {
      const expectedCell = presentation.rows.flat()[cellIndex];
      expect(
        renderedCell.querySelector(".kenken-cage-label")?.textContent ?? null,
      ).toBe(expectedCell.label);
      expect(
        Array.from(renderedCell.classList).filter((className) =>
          className.startsWith("cage-"),
        ),
      ).toEqual(expectedCell.classes);
      expect(renderedCell).toHaveAttribute(
        "aria-label",
        `Row ${expectedCell.row + 1}, column ${
          expectedCell.column + 1
        }; cage ${expectedCell.cageNumber}; clue ${expectedCell.cageLabel}`,
      );
    }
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
    const answerTables = container.querySelectorAll<HTMLTableElement>(
      'table[aria-label^="KenKen answers for puzzle "]',
    );
    for (const [puzzleIndex, table] of answerTables.entries()) {
      const presentation = presentations[puzzleIndex];
      expect(table.querySelectorAll("tbody td")).toHaveLength(
        preset.size * preset.size,
      );
      expect(textContents(table.querySelectorAll("tbody td"))).toEqual(
        presentation.answerRows.flat().map(String),
      );
    }
  }
}

function canonicalTupleKey({
  puzzleType,
  presetName,
  count,
  includeAnswerKey,
}: Omit<CanonicalRenderCase, "seed">) {
  return `${puzzleType}|${presetName}|${count}|${includeAnswerKey}`;
}

function canonicalSeedPairKey({
  puzzleType,
  presetName,
  count,
}: CanonicalRenderCase) {
  return `${puzzleType}|${presetName}|${count}`;
}

afterEach(cleanup);

describe("canonical worksheet render matrix", () => {
  it("contains exactly 48 puzzle, preset, count, and answer-key cases", () => {
    const expectedKeys = (["symbol-grid", "kenken"] as const).flatMap(
      (puzzleType) =>
        (["Easy", "Medium", "Hard", "Expert"] as const).flatMap(
          (presetName) =>
            ([1, 2, 4] as const).flatMap((count) =>
              ([false, true] as const).map((includeAnswerKey) =>
                canonicalTupleKey({
                  puzzleType,
                  presetName,
                  count,
                  includeAnswerKey,
                }),
              ),
            ),
        ),
    );
    const actualKeys = CANONICAL_RENDER_MATRIX.map(canonicalTupleKey);

    expect(CANONICAL_RENDER_MATRIX).toHaveLength(48);
    expect(new Set(expectedKeys).size).toBe(48);
    expect(new Set(actualKeys).size).toBe(48);
    expect([...actualKeys].sort()).toEqual([...expectedKeys].sort());

    const seedsByAnswerPair = new Map<string, Set<number>>();
    for (const testCase of CANONICAL_RENDER_MATRIX) {
      const key = canonicalSeedPairKey(testCase);
      const seeds = seedsByAnswerPair.get(key) ?? new Set<number>();
      seeds.add(testCase.seed);
      seedsByAnswerPair.set(key, seeds);
    }
    expect(seedsByAnswerPair.size).toBe(24);
    for (const seeds of seedsByAnswerPair.values()) {
      expect(seeds.size).toBe(1);
    }
    expect(new Set(CANONICAL_RENDER_MATRIX.map((entry) => entry.seed)).size).toBe(
      24,
    );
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

describe("Golf worksheet render matrix", () => {
  it("contains 24 separate Golf cases without changing the canonical 48", () => {
    const expectedKeys = GOLF_PARS.flatMap((par) =>
      GOLF_HOLE_COUNTS.flatMap((holeCount) =>
        ANSWER_KEY_OPTIONS.map((includeAnswerKey) =>
          golfTupleKey({ par, holeCount, includeAnswerKey, seed: "" }),
        ),
      ),
    );
    const actualKeys = GOLF_RENDER_CASES.map(golfTupleKey);
    const generationKeys = new Set(GOLF_RENDER_CASES.map(golfGenerationKey));

    expect(CANONICAL_RENDER_MATRIX).toHaveLength(48);
    expect(GOLF_RENDER_CASES).toHaveLength(24);
    expect(new Set(expectedKeys).size).toBe(24);
    expect(new Set(actualKeys).size).toBe(24);
    expect([...actualKeys].sort()).toEqual([...expectedKeys].sort());
    expect(generationKeys.size).toBe(12);
    expect(new Set(GOLF_RENDER_CASES.map(({ seed }) => seed)).size).toBe(12);
    expect(
      GOLF_RENDER_CASES.map(
        (testCase) => parseGolfRenderIdentity(testCase).generatorVersion,
      ),
    ).toEqual(Array.from({ length: 24 }, () => 2));
  });

  it.each(GOLF_RENDER_CASES)(
    "Par $par holes $holeCount answers $includeAnswerKey",
    (testCase) => {
      renderGolfCase(testCase);
    },
    10_000,
  );

  it(
    "renders one explicit g1 course with the legacy point-slope topology",
    () => {
      const { course } = renderGolfCase(G1_COMPATIBILITY_RENDER_CASE);

      expect(course).toMatchObject({
        generatorVersion: 1,
        par: 4,
        holeCount: 1,
        seed: "matrix-4-1",
        courseCode: "g1-p4-h1:matrix-4-1",
      });
    },
    10_000,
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
      ANSWER_KEY_OPTIONS.map((includeAnswerKey) => ({
        label,
        settings,
        count,
        includeAnswerKey,
        seed: seed + settingsIndex * 100 + countIndex * 10,
      })),
    ),
);

describe("Custom Symbol Grid render boundaries", () => {
  it("uses one unique fixed seed per settings and count pair", () => {
    const pairSeeds = new Map<string, Set<number>>();
    for (const testCase of CUSTOM_RENDER_CASES) {
      const key = `${testCase.label}|${testCase.count}`;
      const seeds = pairSeeds.get(key) ?? new Set<number>();
      seeds.add(testCase.seed);
      pairSeeds.set(key, seeds);
    }

    expect(pairSeeds.size).toBe(4);
    for (const seeds of pairSeeds.values()) {
      expect(seeds.size).toBe(1);
    }
    expect(new Set(CUSTOM_RENDER_CASES.map((entry) => entry.seed)).size).toBe(4);
  });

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

      renderSymbolGridCase(settings, count, includeAnswerKey, seed);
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
