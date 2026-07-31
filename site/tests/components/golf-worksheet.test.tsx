// @vitest-environment jsdom

import { readFileSync } from "node:fs";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GolfAnswerKey } from "../../components/worksheet/golf-answer-key";
import { GolfRules } from "../../components/worksheet/golf-rules";
import { GolfWorksheet } from "../../components/worksheet/golf-worksheet";
import type {
  GolfCourse,
  GolfHole,
  GolfHoleCount,
  GolfStroke,
} from "../../lib/puzzles/golf/types";

function legalParFourSolution(): readonly GolfStroke[] {
  return [
    {
      club: "iron",
      direction: "E",
      requestedDistance: 3,
      requestedLanding: { column: 3, row: 1 },
      resolvedLanding: { column: 3, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    },
    {
      club: "iron",
      direction: "E",
      requestedDistance: 3,
      requestedLanding: { column: 6, row: 1 },
      resolvedLanding: { column: 6, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    },
    {
      club: "iron",
      direction: "E",
      requestedDistance: 3,
      requestedLanding: { column: 9, row: 1 },
      resolvedLanding: { column: 9, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    },
    {
      club: "putter",
      direction: "E",
      requestedDistance: 1,
      requestedLanding: { column: 10, row: 1 },
      resolvedLanding: { column: 10, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: true,
    },
  ];
}

function fixtureHole(holeNumber: number): GolfHole {
  return {
    width: 11,
    height: 3,
    tee: { column: 0, row: 1 },
    hole: { column: 10, row: 1 },
    terrainPatches: [],
    trees: [],
    slopes: [],
    par: 4,
    holeNumber,
    solution: legalParFourSolution(),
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

function versionTwoCourse(holeCount: GolfHoleCount = 1): GolfCourse {
  const versionOne = fixtureCourse(holeCount);
  return {
    ...versionOne,
    generatorVersion: 2,
    courseCode: `g2-p4-h${holeCount}:raw:seed/value`,
    holes: versionOne.holes.map((hole) => {
      const { slopes, ...layout } = hole;
      if (!Array.isArray(slopes)) {
        throw new Error("Test g1 fixture must contain point slopes.");
      }
      return {
        ...layout,
        slopeRegions: [
          {
            direction: "E",
            cells: [
              { column: 1, row: 0 },
              { column: 2, row: 0 },
              { column: 1, row: 1 },
              { column: 2, row: 1 },
              { column: 1, row: 2 },
              { column: 2, row: 2 },
            ],
          },
          {
            direction: "W",
            cells: [
              { column: 4, row: 0 },
              { column: 5, row: 0 },
              { column: 4, row: 1 },
              { column: 5, row: 1 },
              { column: 4, row: 2 },
              { column: 5, row: 2 },
            ],
          },
        ],
      };
    }),
  } as GolfCourse;
}

function chainedVersionTwoCourse(): GolfCourse {
  return {
    generatorVersion: 2,
    par: 3,
    holeCount: 1,
    seed: "chain",
    courseCode: "g2-p3-h1:chain",
    holes: [
      {
        width: 8,
        height: 6,
        tee: { column: 0, row: 2 },
        hole: { column: 7, row: 3 },
        terrainPatches: [],
        trees: [],
        slopeRegions: [
          {
            direction: "N",
            cells: [
              { column: 1, row: 0 },
              { column: 2, row: 0 },
              { column: 1, row: 1 },
              { column: 2, row: 1 },
              { column: 1, row: 2 },
              { column: 2, row: 2 },
            ],
          },
          {
            direction: "E",
            cells: [
              { column: 1, row: 3 },
              { column: 2, row: 3 },
              { column: 1, row: 4 },
              { column: 2, row: 4 },
              { column: 1, row: 5 },
              { column: 2, row: 5 },
            ],
          },
        ],
        par: 3,
        holeNumber: 1,
        solution: [
          {
            club: "putter",
            direction: "E",
            requestedDistance: 1,
            requestedLanding: { column: 1, row: 2 },
            resolvedLanding: { column: 3, row: 3 },
            slopeRoll: "N",
            slopeRolls: ["N", "E", "E"],
            overshoot: false,
            completesHole: false,
          },
          {
            club: "iron",
            direction: "E",
            requestedDistance: 3,
            requestedLanding: { column: 6, row: 3 },
            resolvedLanding: { column: 6, row: 3 },
            slopeRoll: null,
            overshoot: false,
            completesHole: false,
          },
          {
            club: "putter",
            direction: "E",
            requestedDistance: 1,
            requestedLanding: { column: 7, row: 3 },
            resolvedLanding: { column: 7, row: 3 },
            slopeRoll: null,
            overshoot: false,
            completesHole: true,
          },
        ],
      },
    ],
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

  it("branches g2 rules and legend copy to exact tinted-region chaining semantics", () => {
    const { container } = render(<GolfRules course={versionTwoCourse()} />);
    const rules = screen.getByRole("region", {
      name: "Golf rules and terrain legend",
    });

    expect(
      within(rules).getByText(
        /every tinted grid dot is active.*one arrow applies to every tinted dot/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /forced landing is another tinted dot.*chaining at most 3 forced spaces/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /stops on flat, untinted ground or sand.*entering the hole completes the hole/i,
      ),
    ).toBeVisible();
    expect(
      within(rules).getByText(
        /generated slope paths never run off the board or enter water or trees/i,
      ),
    ).toBeVisible();
    expect(within(rules).queryByText(/never chains through another slope/i)).toBeNull();
    expect(within(rules).getByText("Slope region")).toBeVisible();
    expect(
      container.querySelector(".golf-map__slope-region--legend"),
    ).not.toBeNull();
    expect(
      container.querySelector(".golf-map__slope-region-arrow-halo"),
    ).not.toBeNull();
    expect(container.querySelector(".golf-map__slope-caret")).toBeNull();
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
    const holes = screen.getByRole("region", {
      name: "Printable Golf holes",
    });
    const pages = within(holes).getAllByRole("article");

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

    const holes = screen.getByRole("region", {
      name: "Printable Golf holes",
    });
    for (const page of within(holes).getAllByRole("article")) {
      expect(within(page).getByText("raw:seed/value")).toBeInTheDocument();
      expect(
        within(page).getByText("g1-p4-h9:raw:seed/value"),
      ).toBeInTheDocument();
    }
  });

  it("omits the Golf answer key and reveal toggle when it was excluded", () => {
    const { container } = render(
      <GolfWorksheet
        course={fixtureCourse()}
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
      />,
    );

    expect(container.querySelector(".worksheet-view")).toHaveAttribute(
      "data-answer-key-requested",
      "false",
    );
    expect(container.querySelector(".golf-answer-key")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Show answers on screen" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the requested Golf answer key printable but screen-hidden until revealed", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <GolfWorksheet
        course={fixtureCourse(1)}
        includeAnswerKey
        onNewWorksheet={() => undefined}
      />,
    );
    const answerKey = container.querySelector<HTMLElement>(".golf-answer-key");

    expect(answerKey).not.toBeNull();
    expect(answerKey).toHaveClass("answer-key", "answer-key--screen-hidden");
    expect(answerKey).not.toHaveAttribute("aria-hidden");
    expect(within(answerKey!).getByText("One shortest Speed Golf route")).toBeInTheDocument();

    const toggle = screen.getByRole("checkbox", {
      name: "Show answers on screen",
    });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    expect(toggle).toBeChecked();
    expect(answerKey).not.toHaveClass("answer-key--screen-hidden");
    expect(answerKey).not.toHaveAttribute("aria-hidden");
  });

  it("renders one complete compact Speed route page per hole", () => {
    const course = fixtureCourse(3);
    const { container } = render(
      <GolfWorksheet
        course={course}
        includeAnswerKey
        onNewWorksheet={() => undefined}
      />,
    );
    const answerKey = container.querySelector<HTMLElement>(".golf-answer-key");
    const pages = Array.from(
      answerKey!.querySelectorAll<HTMLElement>(".golf-answer-page"),
    );

    expect(pages).toHaveLength(course.holeCount);
    pages.forEach((page, index) => {
      const holeNumber = index + 1;
      expect(page).toHaveAttribute(
        "data-print-page",
        `golf-answer-${holeNumber}`,
      );
      expect(
        within(page).getByRole("heading", {
          hidden: true,
          level: 3,
          name: `Hole ${holeNumber} · Par 4`,
        }),
      ).toBeInTheDocument();
      expect(
        within(page).getByText(course.seed, {
          exact: true,
          selector: "code",
        }),
      ).toBeInTheDocument();
      expect(
        within(page).getByText(course.courseCode, {
          exact: true,
          selector: "code",
        }),
      ).toBeInTheDocument();
      expect(
        within(page).getByText(/not a deterministic Dice Golf solution/i),
      ).toBeInTheDocument();

      const map = within(page).getByRole("img", {
        hidden: true,
        name: `Hole ${holeNumber}, Par 4`,
      });
      expect(map).toHaveClass("golf-map--compact");
      const mapTitleId = map.getAttribute("aria-labelledby");
      expect(mapTitleId).not.toBeNull();
      expect(page.querySelector(`[id="${mapTitleId}"]`)).not.toBeNull();
      const routeSegments = map.querySelectorAll(".golf-map__route-segment");
      expect(routeSegments).toHaveLength(course.par);
      expect(
        Array.from(routeSegments, (segment) =>
          segment.querySelector("text")?.textContent,
        ),
      ).toEqual(["1", "2", "3", "4"]);
      const routeLayer = map.querySelector(".golf-map__route-layer");
      const markerLayer = map.querySelector(".golf-map__marker-layer");
      expect(routeLayer).not.toBeNull();
      expect(markerLayer).not.toBeNull();
      expect(
        routeLayer!.compareDocumentPosition(markerLayer!) &
          Node.DOCUMENT_POSITION_PRECEDING,
      ).toBeTruthy();

      const strokes = within(page).getAllByRole("listitem", { hidden: true });
      expect(strokes).toHaveLength(course.par);
      expect(strokes[0]).toHaveTextContent("Club: iron");
      expect(strokes[0]).toHaveTextContent("Direction: E");
      expect(strokes[0]).toHaveTextContent("Requested distance: 3 spaces");
      expect(strokes[0]).toHaveTextContent("Requested coordinate: D2");
      expect(strokes[0]).toHaveTextContent("Slope effect: none");
      expect(strokes[0]).toHaveTextContent("Overshoot: none");
      expect(strokes[0]).toHaveTextContent("Final coordinate: D2");
      expect(strokes[3]).toHaveTextContent("Club: putter");
      expect(strokes[3]).toHaveTextContent("Final coordinate: K2");
    });
  });

  it("prints g2 slope flow and preserves every forced bend on the compact answer map", () => {
    const course = chainedVersionTwoCourse();
    const { container } = render(
      <GolfAnswerKey course={course} visible />,
    );
    const map = screen.getByRole("img", {
      name: "Hole 1, Par 3",
    });
    const strokes = within(
      container.querySelector<HTMLElement>(".golf-answer-page")!,
    ).getAllByRole("listitem");
    const firstRoute = map.querySelector(
      ".golf-map__route-segment polyline",
    );

    expect(strokes[0]).toHaveTextContent("Slope flow: N → E → E");
    expect(strokes[1]).toHaveTextContent("Slope flow: none");
    expect(strokes[0]).not.toHaveTextContent("Slope effect:");
    expect(firstRoute).toHaveAttribute(
      "points",
      "24,120 56,120 56,88 88,88 120,88",
    );
    expect(map).toHaveClass("golf-map--compact");
    expect(map.querySelectorAll(".golf-map__slope-region-mask")).toHaveLength(2);
    expect(
      map.querySelectorAll(".golf-map__slope-region-perimeter"),
    ).toHaveLength(2);
    expect(map.querySelectorAll(".golf-map__slope-region-arrow")).toHaveLength(2);
    expect(map.querySelector(".golf-map__route-layer")).not.toBeNull();
  });

  it("isolates every answer-page, heading, and SVG reference across instances", () => {
    const course = fixtureCourse(1);
    const { container } = render(
      <>
        <GolfAnswerKey course={course} visible />
        <GolfAnswerKey course={course} visible />
      </>,
    );
    const answerKeys = Array.from(
      container.querySelectorAll<HTMLElement>(".golf-answer-key"),
    );
    const ids = Array.from(
      container.querySelectorAll<HTMLElement>("[id]"),
      (element) => element.id,
    );

    expect(answerKeys).toHaveLength(2);
    expect(new Set(ids)).toHaveProperty("size", ids.length);

    for (const answerKey of answerKeys) {
      const page = answerKey.querySelector<HTMLElement>(".golf-answer-page");
      const localIds = new Set(
        Array.from(
          answerKey.querySelectorAll<HTMLElement>("[id]"),
          (element) => element.id,
        ),
      );
      const ariaReferences = Array.from(
        answerKey.querySelectorAll<HTMLElement>(
          "[aria-labelledby], [aria-describedby]",
        ),
      ).flatMap((element) =>
        [
          element.getAttribute("aria-labelledby"),
          element.getAttribute("aria-describedby"),
        ].flatMap((value) => value?.split(/\s+/).filter(Boolean) ?? []),
      );
      const urlReferences = Array.from(
        answerKey.querySelectorAll<Element>("*"),
      ).flatMap((element) =>
        Array.from(element.attributes).flatMap(({ value }) =>
          Array.from(value.matchAll(/url\(#([^)]+)\)/g), (match) => match[1]),
        ),
      );

      expect(page).toHaveAttribute("data-print-page", "golf-answer-1");
      expect(localIds.size).toBeGreaterThan(0);
      for (const id of localIds) {
        expect(id).toMatch(/^[A-Za-z][A-Za-z0-9_-]*$/);
      }
      expect(ariaReferences.length).toBeGreaterThan(0);
      expect(urlReferences.length).toBeGreaterThan(0);
      for (const reference of [...ariaReferences, ...urlReferences]) {
        expect(localIds).toContain(reference);
      }
    }
  });


  it.each([
    ["empty", []],
    ["partial", legalParFourSolution().slice(0, 3)],
  ] as const)(
    "rejects an %s answer route before rendering pages",
    (_case, solution) => {
      const course = fixtureCourse(1);
      const malformed = {
        ...course,
        holes: [{ ...course.holes[0], solution }],
      };

      expectAnswerKeyRejection(
        malformed,
        "Golf answer route for hole 1 must contain exactly 4 strokes.",
      );
    },
  );

  it("rejects an exact-par legal route that does not complete the hole", () => {
    const course = fixtureCourse(1);
    const solution: readonly GolfStroke[] = [
      ...legalParFourSolution().slice(0, 3),
      {
        club: "putter",
        direction: "W",
        requestedDistance: 1,
        requestedLanding: { column: 8, row: 1 },
        resolvedLanding: { column: 8, row: 1 },
        slopeRoll: null,
        overshoot: false,
        completesHole: false,
      },
    ];
    const malformed = {
      ...course,
      holes: [{ ...course.holes[0], solution }],
    };

    expectAnswerKeyRejection(
      malformed,
      "Golf answer route for hole 1 must complete the hole on its final stroke.",
    );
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

  it("keeps the wide scorecard table inside a keyboard-scrollable region", () => {
    const course = fixtureCourse(1);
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
    const scrollRegion = within(scorecard).getByRole("region", {
      name: "Scrollable Golf scorecard table",
    });

    expect(scrollRegion).toHaveClass("golf-scorecard__scroll");
    expect(scrollRegion).toHaveAttribute("tabindex", "0");
    expect(scrollRegion).toContainElement(table);
  });

  it("marks the outer Golf worksheet for scoped width containment", () => {
    const course = fixtureCourse(1);
    const { container } = render(
      <GolfWorksheet
        course={course}
        includeAnswerKey={false}
        onNewWorksheet={() => undefined}
      />,
    );

    expect(container.querySelector(".worksheet-view")).toHaveClass(
      "worksheet-view--golf",
    );
  });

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

  it("orders rules, every hole, the scorecard, and every answer page", () => {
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
      "golf-answer-1",
      "golf-answer-2",
      "golf-answer-3",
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
      /\.golf-map__slope-region-mask\s*\{[^}]*fill:\s*#[0-9a-f]{6};[^}]*fill-opacity:\s*0\.12;[^}]*stroke:\s*none/i,
    );
    expect(css).toMatch(
      /\.golf-map__slope-region-perimeter\s*\{[^}]*fill:\s*none;[^}]*stroke:[^;}]+;[^}]*stroke-dasharray:\s*5 4;[^}]*vector-effect:\s*non-scaling-stroke/,
    );
    expect(css).toMatch(
      /\.golf-map__slope-region-arrow-halo\s*\{[^}]*stroke:\s*#fffef9;[^}]*stroke-width:\s*5px/,
    );
    expect(css).toMatch(
      /\.golf-map__slope-region-arrow-ink\s*\{[^}]*stroke:\s*#[0-9a-f]{6};[^}]*stroke-width:\s*2\.4px/i,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*{[\s\S]*?\.golf-map,[\s\S]*?animation:\s*none/,
    );
  });

  it("defines scoped screen cards and Letter-safe monochrome Golf print pages", () => {
    const screenCss = readFileSync("app/globals.css", "utf8");
    const printCss = readFileSync("app/print.css", "utf8");

    expect(screenCss).toMatch(
      /\.golf-print-page,\s*\.golf-answer-page\s*\{[^}]*box-sizing:\s*border-box;[^}]*width:\s*min\(7\.25in,\s*100%\);[^}]*border:[^;}]+;[^}]*background:\s*var\(--paper-bright\)/,
    );
    expect(screenCss).toMatch(
      /\.golf-rules-modes\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    );
    expect(screenCss).toMatch(
      /\.golf-answer-page\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/,
    );
    expect(screenCss).toMatch(
      /@media \(max-width:\s*700px\)\s*\{[\s\S]*?\.golf-rules-modes,\s*\.golf-answer-page\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    );
    expect(screenCss).toMatch(
      /@media \(max-width:\s*700px\)\s*\{[\s\S]*?\.golf-map\s*\{[^}]*max-width:\s*100%;[^}]*overflow:\s*visible/,
    );
    expect(screenCss).toMatch(
      /\.golf-scorecard-page\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden/,
    );
    expect(screenCss).toMatch(
      /\.golf-scorecard__scroll\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;[^}]*contain:\s*inline-size paint/,
    );
    expect(screenCss).toMatch(
      /\.worksheet-view--golf\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%/,
    );
    expect(screenCss).not.toMatch(
      /(?:html|body):has\(\.worksheet-view--golf\)[^{]*\{[^}]*overflow-x:/,
    );
    expect(screenCss).toMatch(
      /@media \(forced-colors:\s*active\)\s*\{[\s\S]*?\.golf-map__sand-hatch,[\s\S]*?stroke:\s*CanvasText/,
    );
    expect(screenCss).toMatch(
      /@media \(forced-colors:\s*active\)\s*\{[\s\S]*?\.golf-map__slope-region-perimeter,[\s\S]*?\.golf-map__slope-region-arrow path\s*\{[^}]*stroke:\s*CanvasText/,
    );
    expect(screenCss).toMatch(
      /@media \(forced-colors:\s*active\)\s*\{[\s\S]*?\.golf-map__slope-region-arrow-halo\s*\{[^}]*stroke:\s*Canvas/,
    );

    expect(printCss).toMatch(
      /\.worksheet-view--golf > \.worksheet-heading,\s*\.worksheet-view--golf > \.worksheet-controls\s*\{[^}]*display:\s*none\s*!important/,
    );
    // Golf is selected by its own modifier class, not by sniffing for a child.
    expect(printCss).not.toMatch(/:has\(/);
    // A filled polyline paints its implicitly closed polygon over the map.
    expect(printCss).toMatch(
      /\.golf-map__route-segment polyline\s*\{[^}]*fill:\s*none\s*!important/,
    );
    // The digit keeps its white halo so it stays readable on the hole cup.
    expect(printCss).toMatch(
      /\.golf-map__route-segment text\s*\{[^}]*stroke:\s*#fff\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-print-page,\s*\.golf-hole-page,\s*\.golf-answer-page\s*\{[^}]*box-sizing:\s*border-box;[^}]*width:\s*7\.25in;[^}]*height:\s*10in;[^}]*break-inside:\s*avoid;[^}]*page-break-inside:\s*avoid/,
    );
    expect(printCss).toMatch(
      /\.golf-hole-page,\s*\.golf-scorecard-page,\s*\.golf-answer-key\s*\{[^}]*break-before:\s*page;[^}]*page-break-before:\s*always/,
    );
    expect(printCss).toMatch(
      /\.golf-answer-page \+ \.golf-answer-page\s*\{[^}]*break-before:\s*page;[^}]*page-break-before:\s*always/,
    );
    expect(printCss).not.toMatch(
      /\.golf-(?:print-page|hole-page|scorecard-page|answer-page)[^{]*\{[^}]*(?:break-after:\s*page|page-break-after:\s*always)/,
    );
    expect(printCss).toMatch(
      /\.golf-rules-modes\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    );
    expect(printCss).toMatch(
      /\.golf-answer-page \.golf-map--compact\s*\{[^}]*width:\s*auto;[^}]*max-width:[^;}]+;[^}]*max-height:[^;}]+;/,
    );
    expect(printCss).toMatch(
      /\.golf-scorecard__scroll\s*\{[^}]*overflow:\s*visible;[^}]*contain:\s*none/,
    );
    expect(printCss).toMatch(
      /\.golf-map__terrain-pattern,\s*\.golf-terrain-swatch\s*\{[^}]*-webkit-print-color-adjust:\s*exact;[^}]*print-color-adjust:\s*exact;[^}]*forced-color-adjust:\s*none/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-region-mask,\s*\.golf-map__slope-region-perimeter,\s*\.golf-map__slope-region-arrow\s*\{[^}]*-webkit-print-color-adjust:\s*exact;[^}]*print-color-adjust:\s*exact;[^}]*forced-color-adjust:\s*none/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-region-mask\s*\{[^}]*fill:\s*#e6e6e6\s*!important;[^}]*fill-opacity:\s*0\.58\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-region-perimeter\s*\{[^}]*fill:\s*none\s*!important;[^}]*stroke:\s*#000\s*!important;[^}]*stroke-dasharray:\s*5 4\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-region-arrow-halo\s*\{[^}]*stroke:\s*#fff\s*!important;[^}]*stroke-width:\s*5px\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-region-arrow-ink\s*\{[^}]*stroke:\s*#000\s*!important;[^}]*stroke-width:\s*2\.4px\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-map__grid-dot\s*\{[^}]*fill:\s*#000\s*!important;[^}]*opacity:\s*1/,
    );
    expect(printCss).toMatch(
      /\.golf-map__slope-caret\s*\{[^}]*color:\s*#000\s*!important/,
    );
    expect(printCss).toMatch(
      /\.golf-map__sand-hatch,\s*\.golf-map__water-wave\s*\{[^}]*stroke:\s*#000\s*!important/,
    );
  });
});

function expectAnswerKeyRejection(
  course: GolfCourse,
  message: string,
): void {
  const container = document.createElement("div");
  document.body.appendChild(container);

  try {
    expect(() =>
      render(<GolfAnswerKey course={course} visible={false} />, { container }),
    ).toThrow(message);
    expect(container.querySelector("[data-print-page]")).toBeNull();
  } finally {
    container.remove();
  }
}
