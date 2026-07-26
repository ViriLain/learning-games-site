// @vitest-environment jsdom

import { readFileSync } from "node:fs";

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GolfRules } from "../../components/worksheet/golf-rules";
import { GolfScorecard } from "../../components/worksheet/golf-scorecard";
import { GolfWorksheet } from "../../components/worksheet/golf-worksheet";
import type {
  GolfCourse,
  GolfHole,
  GolfHoleCount,
} from "../../lib/puzzles/golf/types";

function fixtureHole(holeNumber: number): GolfHole {
  return {
    width: 8,
    height: 6,
    tee: { column: 0, row: 0 },
    hole: { column: 7, row: 5 },
    terrainPatches: [
      {
        terrain: "fairway",
        center: { column: 3, row: 2 },
        radiusColumns: 3,
        radiusRows: 1,
      },
      {
        terrain: "sand",
        center: { column: 5, row: 3 },
        radiusColumns: 1,
        radiusRows: 1,
      },
      {
        terrain: "water",
        center: { column: 1, row: 4 },
        radiusColumns: 1,
        radiusRows: 1,
      },
    ],
    trees: [{ column: 2, row: 1 }],
    slopes: [{ position: { column: 4, row: 3 }, direction: "NE" }],
    par: 4,
    holeNumber,
    solution: [],
  };
}

function fixtureCourse(holeCount: GolfHoleCount = 9): GolfCourse {
  return {
    generatorVersion: 1,
    par: 4,
    holeCount,
    seed: "raw:seed/value",
    courseCode: `g1-p4-h${holeCount}:raw:seed/value`,
    holes: Array.from({ length: holeCount }, (_, index) =>
      fixtureHole(index + 1),
    ),
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("GolfRules", () => {
  it("renders one identified print page with the course identity and real legend symbols", () => {
    const course = fixtureCourse();
    const { container } = render(<GolfRules course={course} />);
    const rules = screen.getByRole("region", {
      name: "Golf rules and terrain legend",
    });

    expect(rules).toHaveClass("golf-print-page", "golf-rules-page");
    expect(rules).toHaveAttribute("data-print-page", "golf-rules");
    expect(
      within(rules).getByRole("heading", {
        level: 2,
        name: "How to play Golf",
      }),
    ).toBeInTheDocument();
    expect(within(rules).getByText(course.seed, { selector: "code" })).toBeVisible();
    expect(
      within(rules).getByText(course.courseCode, { selector: "code" }),
    ).toBeVisible();

    const legend = rules.querySelector("dl.golf-terrain-legend");
    expect(legend).not.toBeNull();
    expect(
      Array.from(legend!.querySelectorAll("dt"), (term) => term.textContent),
    ).toEqual([
      "Ball / tee",
      "Hole",
      "Rough",
      "Fairway",
      "Slope",
      "Sand",
      "Water",
      "Tree",
    ]);
    for (const terrain of ["rough", "fairway", "sand", "water"]) {
      expect(
        legend!.querySelector(`.golf-terrain-swatch--${terrain}`),
      ).not.toBeNull();
    }
    expect(legend!.querySelector(".golf-map__marker--tee")).not.toBeNull();
    expect(legend!.querySelector(".golf-map__marker--hole")).not.toBeNull();
    expect(legend!.querySelector(".golf-map__slope")).not.toBeNull();
    expect(legend!.querySelector(".golf-map__tree")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("isolates every heading and SVG reference across multiple rules pages", () => {
    const { container } = render(
      <>
        <GolfRules course={fixtureCourse()} />
        <GolfRules course={fixtureCourse()} />
      </>,
    );
    const rulesPages = screen.getAllByRole("region", {
      name: "Golf rules and terrain legend",
    });
    const ids = Array.from(
      container.querySelectorAll<HTMLElement>("[id]"),
      (element) => element.id,
    );

    expect(rulesPages).toHaveLength(2);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids)).toHaveProperty("size", ids.length);

    for (const page of rulesPages) {
      const localIds = new Set(
        Array.from(
          page.querySelectorAll<HTMLElement>("[id]"),
          (element) => element.id,
        ),
      );
      const labelledByReferences = Array.from(
        page.querySelectorAll<HTMLElement>("[aria-labelledby]"),
      ).flatMap((element) =>
        (element.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean),
      );
      const urlReferences = Array.from(
        page.querySelectorAll<SVGElement>("[fill]"),
        (element) => element.getAttribute("fill")?.match(/^url\(#([^)]+)\)$/)?.[1],
      ).filter((id): id is string => id !== undefined);

      expect(labelledByReferences.length).toBeGreaterThan(0);
      expect(urlReferences.length).toBeGreaterThan(0);
      for (const reference of [...labelledByReferences, ...urlReferences]) {
        expect(localIds).toContain(reference);
      }
    }
  });

  it("states every shared movement, obstacle, overshoot, and slope rule", () => {
    render(<GolfRules course={fixtureCourse()} />);
    const rules = screen.getByRole("region", {
      name: "Golf rules and terrain legend",
    });

    expect(
      within(rules).getByText(
        /ball starts at the outlined tee marker and finishes at the filled hole marker/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(/N, NE, E, SE, S, SW, W, or NW/),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /draw a line for every stroke, then circle every resolved landing point/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /water may be crossed, but it is not a legal landing point/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /trees are not legal landing points.*cross a tree only when the stroke starts on fairway/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /tee uses special tee rules, not modifiers from the terrain drawn beneath it/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /exactly one space beyond it completes the hole.*farther overshoots do not/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /land on a slope.*one extra space in the caret direction/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /off the board or onto water, a tree, or another slope makes the whole stroke illegal/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(/never chains through another slope/i),
    ).toBeVisible();
  });

  it("separates complete Dice and Speed rules and explains the answer benchmark", () => {
    render(<GolfRules course={fixtureCourse()} />);
    const rules = screen.getByRole("region", {
      name: "Golf rules and terrain legend",
    });
    const dice = within(rules).getByRole("region", { name: "Dice Golf" });
    const speed = within(rules).getByRole("region", { name: "Speed Golf" });

    expect(dice).toHaveClass("golf-rules-mode", "golf-rules-mode--dice");
    expect(speed).toHaveClass("golf-rules-mode", "golf-rules-mode--speed");
    expect(within(dice).getByText(/six-sided die \(d6\)/i)).toBeVisible();
    expect(
      within(dice).getByText(/always-available one-space putt/i),
    ).toBeVisible();
    expect(
      within(dice).getByText(
        /add 1 when starting on fairway.*subtract 1 when starting in sand/i,
      ),
    ).toBeVisible();
    expect(
      within(dice).getByText(/roll of 1 from sand is a 0-space stroke/i),
    ).toBeVisible();
    expect(
      within(dice).getByText(
        /tee.*reroll once.*second result is mandatory/i,
      ),
    ).toBeVisible();
    expect(within(dice).getByText(/6 course-wide mulligans/i)).toBeVisible();

    expect(
      within(speed).getByText(/driver.*6 spaces.*fairway only/i),
    ).toBeVisible();
    expect(
      within(speed).getByText(
        /iron.*3 spaces from tee, rough, or fairway.*2 spaces from sand/i,
      ),
    ).toBeVisible();
    expect(
      within(speed).getByText(/putter.*1 space from any legal point/i),
    ).toBeVisible();
    expect(
      within(rules).getByText(/one shortest Speed Golf route/i),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /Dice Golf, par is a benchmark, not a guaranteed score/i,
      ),
    ).toBeVisible();
  });
});

describe("GolfScorecard validation", () => {
  it("rejects an unsupported course par before printing a scorecard", () => {
    const malformed = {
      ...fixtureCourse(1),
      par: 2,
    } as unknown as GolfCourse;

    expectScorecardRejection(
      malformed,
      "Golf course par must be 3, 4, or 5.",
    );
  });

  it("rejects an unsupported hole count before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holeCount: 2,
      holes: course.holes.slice(0, 2),
    } as unknown as GolfCourse;

    expectScorecardRejection(
      malformed,
      "Golf course hole count must be 1, 3, 6, or 9.",
    );
  });

  it("rejects non-array holes before printing a scorecard", () => {
    const malformed = {
      ...fixtureCourse(1),
      holes: null,
    } as unknown as GolfCourse;

    expectScorecardRejection(
      malformed,
      "Golf course holes must be an array.",
    );
  });

  it("rejects sparse holes before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holes: Array<GolfHole>(course.holeCount),
    };

    expectScorecardRejection(
      malformed,
      "Golf course holes must be a dense array.",
    );
  });

  it("rejects an explicit missing hole before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holes: course.holes.map((hole, index) =>
        index === 1 ? undefined : hole,
      ),
    } as unknown as GolfCourse;

    expectScorecardRejection(
      malformed,
      "Golf course hole 2 must be an object.",
    );
  });

  it("rejects a holes/count length mismatch before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holes: course.holes.slice(0, 1),
    };

    expectScorecardRejection(
      malformed,
      "A Golf course must contain the number of holes in its identity.",
    );
  });

  it("rejects duplicate or nonsequential hole numbering before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holes: course.holes.map((hole, index) =>
        index === 1 ? { ...hole, holeNumber: 1 } : hole,
      ),
    };

    expectScorecardRejection(
      malformed,
      "Golf course hole 2 must have holeNumber 2.",
    );
  });

  it("rejects a hole par mismatch before printing a scorecard", () => {
    const course = fixtureCourse(3);
    const malformed = {
      ...course,
      holes: course.holes.map((hole, index) =>
        index === 0 ? { ...hole, par: 5 as const } : hole,
      ),
    };

    expectScorecardRejection(
      malformed,
      "Golf course hole 1 par must match course par.",
    );
  });
});

describe("GolfWorksheet", () => {
  it("keeps the complete course identity in the ready worksheet heading", () => {
    const course = fixtureCourse();
    const { container } = render(
      <GolfWorksheet
        course={course}
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
      />,
    );
    const heading = container.querySelector<HTMLElement>(".worksheet-heading");

    expect(heading).not.toBeNull();
    expect(
      within(heading!).getByRole("heading", {
        level: 1,
        name: "Golf course · Par 4 · 9 holes",
      }),
    ).toBeInTheDocument();
    expect(within(heading!).getByText(course.seed)).toBeInTheDocument();
    expect(within(heading!).getByText(course.courseCode)).toBeInTheDocument();
  });

  it("renders nine uniquely identified full hole pages and isolated map IDs", () => {
    const { container } = render(
      <GolfWorksheet
        course={fixtureCourse()}
        includeAnswerKey
        onNewWorksheet={() => undefined}
      />,
    );
    const pages = screen.getAllByRole("article");

    expect(pages).toHaveLength(9);
    pages.forEach((page, index) => {
      const holeNumber = index + 1;
      expect(page).toHaveAttribute("id", `golf-hole-page-${holeNumber}`);
      expect(page).toHaveAttribute(
        "data-print-page",
        `golf-hole-${holeNumber}`,
      );
      expect(page).toHaveClass(
        "golf-hole-page",
        `golf-hole-page--${holeNumber}`,
        "golf-hole-page--par-4",
      );
      const map = within(page).getByRole("img", {
        name: `Hole ${holeNumber}, Par 4`,
      });
      expect(map).toHaveAttribute(
        "aria-labelledby",
        `golf-hole-${holeNumber}-map-title`,
      );
      expect(map).toHaveAttribute(
        "aria-describedby",
        `golf-hole-${holeNumber}-map-description`,
      );
    });
    const ids = Array.from(
      container.querySelectorAll<HTMLElement>("[id]"),
      (element) => element.id,
    );
    expect(new Set(ids)).toHaveProperty("size", ids.length);
  });

  it("repeats the exact raw seed and complete course code on every hole page", () => {
    render(
      <GolfWorksheet
        course={fixtureCourse()}
        includeAnswerKey
        onNewWorksheet={() => undefined}
      />,
    );

    for (const page of screen.getAllByRole("article")) {
      expect(within(page).getByText("raw:seed/value")).toBeInTheDocument();
      expect(
        within(page).getByText("g1-p4-h9:raw:seed/value"),
      ).toBeInTheDocument();
    }
  });

  it("forces the answer control off without retaining the developer placeholder", () => {
    const onNewWorksheet = vi.fn();
    const { container } = render(
      <GolfWorksheet
        course={fixtureCourse()}
        includeAnswerKey
        onNewWorksheet={onNewWorksheet}
      />,
    );

    expect(container.querySelector(".worksheet-view")).toHaveAttribute(
      "data-answer-key-requested",
      "true",
    );
    expect(
      screen.queryByText(
        "Printable rules, scorecard, and Speed Golf route key arrive in Plan 3.",
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it.each([1, 3, 6, 9] as const)(
    "renders a semantic dual-mode scorecard for a %i-hole course",
    (holeCount) => {
      const course = fixtureCourse(holeCount);
      const { container } = render(
        <GolfWorksheet
          course={course}
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
        />,
      );
      const scorecard = screen.getByRole("region", {
        name: "Golf course scorecard",
      });
      const table = within(scorecard).getByRole("table", {
        name: "Golf course scorecard",
      });

      expect(scorecard).toHaveClass("golf-print-page", "golf-scorecard-page");
      expect(scorecard).toHaveAttribute("data-print-page", "golf-scorecard");
      expect(
        container.querySelectorAll('[data-print-page="golf-scorecard"]'),
      ).toHaveLength(1);
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((header) => header.textContent),
      ).toEqual([
        "Hole",
        "Par",
        "Dice Golf Strokes",
        "Dice +/−",
        "Speed Golf Strokes",
        "Speed +/−",
      ]);

      const bodyRows = table.querySelectorAll("tbody tr");
      expect(bodyRows).toHaveLength(holeCount);
      bodyRows.forEach((row, index) => {
        expect(
          within(row as HTMLTableRowElement).getByRole("rowheader", {
            name: `Hole ${index + 1}`,
          }),
        ).toBeInTheDocument();
        expect(
          within(row as HTMLTableRowElement).getAllByRole("cell")[0],
        ).toHaveTextContent(/^4$/);
      });

      const totalsRow = within(table).getByRole("rowheader", {
        name: "Totals",
      }).closest("tr");
      expect(totalsRow).not.toBeNull();
      expect(
        within(totalsRow!).getAllByRole("cell")[0],
      ).toHaveTextContent(String(course.par * course.holeCount));
    },
  );

  it("pairs every score field with a visible writing line and an explicit screen-reader label", () => {
    const course = fixtureCourse(3);
    render(
      <GolfWorksheet
        course={course}
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
      />,
    );
    const scorecard = screen.getByRole("region", {
      name: "Golf course scorecard",
    });
    const table = within(scorecard).getByRole("table", {
      name: "Golf course scorecard",
    });
    const fieldLabels = [
      ...course.holes.flatMap((hole) => [
        `Hole ${hole.holeNumber} Dice Golf strokes`,
        `Hole ${hole.holeNumber} Dice Golf score to par`,
        `Hole ${hole.holeNumber} Speed Golf strokes`,
        `Hole ${hole.holeNumber} Speed Golf score to par`,
      ]),
      "Total Dice Golf strokes",
      "Total Dice Golf score to par",
      "Total Speed Golf strokes",
      "Total Speed Golf score to par",
    ];

    expect(fieldLabels).toHaveLength(course.holeCount * 4 + 4);
    for (const label of fieldLabels) {
      const field = within(table).getByRole("cell", { name: label });
      const screenReaderLabel = within(field).getByText(label);
      const writingLine = field.querySelector<HTMLElement>(
        '[aria-hidden="true"]',
      );

      expect(screenReaderLabel).toHaveClass("sr-only");
      expect(writingLine).not.toBeNull();
      expect(writingLine).toBeVisible();
      expect(writingLine).not.toBeEmptyDOMElement();
    }
  });

  it("provides exactly six labeled course-wide marks for Dice Golf mulligans only", () => {
    render(
      <GolfWorksheet
        course={fixtureCourse(1)}
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
      />,
    );
    const scorecard = screen.getByRole("region", {
      name: "Golf course scorecard",
    });
    const tracker = within(scorecard).getByRole("group", {
      name: "Dice Golf only: course-wide mulligans",
    });
    const marks = within(tracker).getAllByRole("listitem");

    expect(
      within(tracker).getByText("Dice Golf only: course-wide mulligans"),
    ).toBeVisible();
    expect(marks).toHaveLength(6);
    marks.forEach((mark, index) => {
      const label = `Dice Golf mulligan ${index + 1}`;
      const visibleMark = mark.querySelector<HTMLElement>(
        '[aria-hidden="true"]',
      );

      expect(within(mark).getByText(label)).toHaveClass("sr-only");
      expect(visibleMark).toBeVisible();
      expect(visibleMark).not.toBeEmptyDOMElement();
    });
  });

  it("orders rules, every hole, and the identified scorecard as print pages", () => {
    const course = fixtureCourse(3);
    const { container } = render(
      <GolfWorksheet
        course={course}
        includeAnswerKey
        onNewWorksheet={() => undefined}
      />,
    );
    const scorecard = screen.getByRole("region", {
      name: "Golf course scorecard",
    });

    expect(
      Array.from(
        container.querySelectorAll<HTMLElement>("[data-print-page]"),
        (page) => page.dataset.printPage,
      ),
    ).toEqual([
      "golf-rules",
      "golf-hole-1",
      "golf-hole-2",
      "golf-hole-3",
      "golf-scorecard",
    ]);
    expect(
      within(scorecard).getByText(course.seed, { selector: "code" }),
    ).toBeVisible();
    expect(
      within(scorecard).getByText(course.courseCode, { selector: "code" }),
    ).toBeVisible();
  });

  it("rejects sparse course holes before allocating page and SVG IDs", () => {
    const course = fixtureCourse();
    const sparseHoles = Array<GolfHole>(course.holeCount);
    const malformed = { ...course, holes: sparseHoles };

    expect(() =>
      render(
        <GolfWorksheet
          course={malformed}
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
        />,
      ),
    ).toThrow("Golf course holes must be a dense array.");
  });

  it("rejects non-sequential hole numbers before allocating duplicate IDs", () => {
    const course = fixtureCourse();
    const malformed = {
      ...course,
      holes: course.holes.map((hole, index) =>
        index === 1 ? { ...hole, holeNumber: 1 } : hole,
      ),
    };

    expect(() =>
      render(
        <GolfWorksheet
          course={malformed}
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
        />,
      ),
    ).toThrow("Golf course hole 2 must have holeNumber 2.");
  });

  it("rejects a hole whose par differs from the course identity", () => {
    const course = fixtureCourse();
    const malformed = {
      ...course,
      holes: course.holes.map((hole, index) =>
        index === 0 ? { ...hole, par: 5 as const } : hole,
      ),
    };

    expect(() =>
      render(
        <GolfWorksheet
          course={malformed}
          includeAnswerKey={false}
          onNewWorksheet={() => undefined}
        />,
      ),
    ).toThrow("Golf course hole 1 par must match course par.");
  });

  it("defines responsive, accessible Golf paper and reduced-motion styles", () => {
    const css = readFileSync("app/globals.css", "utf8");

    expect(css).toMatch(
      /\.golf-hole-page\s*{[^}]*border:[^;}]+;[^}]*background:\s*var\(--paper-bright\)/,
    );
    expect(css).toMatch(
      /\.golf-hole-page__metadata\s*{[^}]*display:\s*flex/,
    );
    expect(css).toMatch(
      /\.golf-map\s*{[^}]*width:\s*100%;[^}]*height:\s*auto/,
    );
    expect(css).toMatch(
      /\.golf-hole-page--par-3 \.golf-map\s*{[^}]*max-width:/,
    );
    expect(css).toMatch(
      /\.golf-hole-page--par-4 \.golf-map\s*{[^}]*max-width:/,
    );
    expect(css).toMatch(
      /\.golf-hole-page--par-5 \.golf-map\s*{[^}]*max-width:/,
    );
    for (const terrain of ["rough", "fairway", "sand", "water"]) {
      expect(css).toMatch(
        new RegExp(
          String.raw`\.golf-map__terrain-fill\.golf-map__terrain--${terrain}\s*\{[^}]*fill:\s*#[0-9a-f]{6}`,
          "i",
        ),
      );
      expect(css).not.toMatch(
        new RegExp(
          String.raw`(?:^|\n)\.golf-map__terrain--${terrain}\s*\{[^}]*fill:`,
          "i",
        ),
      );
    }
    for (const terrain of ["fairway", "sand", "water"]) {
      expect(css).toMatch(
        new RegExp(
          String.raw`\.golf-map__${terrain}-pattern-fill\s*\{[^}]*fill:\s*#[0-9a-f]{6}`,
          "i",
        ),
      );
    }
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*{[\s\S]*?\.golf-map,[\s\S]*?animation:\s*none/,
    );
  });
});

function expectScorecardRejection(
  course: GolfCourse,
  message: string,
): void {
  const container = document.createElement("div");
  document.body.appendChild(container);

  try {
    expect(() =>
      render(<GolfScorecard course={course} />, { container }),
    ).toThrow(message);
    expect(
      container.querySelector('[data-print-page="golf-scorecard"]'),
    ).toBeNull();
  } finally {
    container.remove();
  }
}
