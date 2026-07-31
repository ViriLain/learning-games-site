// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import GolfPage, { metadata as golfMetadata } from "../../app/golf/page";
import {
  GolfScreen,
  type GolfScreenProps,
} from "../../app/golf/golf-screen";
import type {
  GolfCourse,
  GolfCourseIdentity,
  GolfGenerationFailure,
  GolfHole,
  GolfPar,
  GolfStroke,
} from "../../lib/puzzles/golf/types";

const IDENTITY = {
  generatorVersion: 2,
  par: 4,
  holeCount: 1,
  seed: "family-night",
  courseCode: "g2-p4-h1:family-night",
} as const satisfies GolfCourseIdentity;

const G2_FIXTURE_SLOPE_REGIONS = [
  {
    direction: "E",
    cells: [
      { column: 1, row: 0 },
      { column: 1, row: 1 },
      { column: 1, row: 2 },
      { column: 2, row: 0 },
      { column: 2, row: 1 },
      { column: 2, row: 2 },
    ],
  },
  {
    direction: "W",
    cells: [
      { column: 4, row: 0 },
      { column: 4, row: 1 },
      { column: 4, row: 2 },
      { column: 5, row: 0 },
      { column: 5, row: 1 },
      { column: 5, row: 2 },
    ],
  },
] as const;

function fixtureHole(
  holeNumber: number,
  par: GolfPar = IDENTITY.par,
  generatorVersion: GolfCourseIdentity["generatorVersion"] =
    IDENTITY.generatorVersion,
): GolfHole {
  const holeColumn = 3 * par - 2;
  const solution: GolfStroke[] = Array.from(
    { length: par - 1 },
    (_, index) => ({
      club: "iron",
      direction: "E",
      requestedDistance: 3,
      requestedLanding: { column: (index + 1) * 3, row: 1 },
      resolvedLanding: { column: (index + 1) * 3, row: 1 },
      slopeRoll: null,
      overshoot: false,
      completesHole: false,
    }),
  );
  solution.push({
    club: "putter",
    direction: "E",
    requestedDistance: 1,
    requestedLanding: { column: holeColumn, row: 1 },
    resolvedLanding: { column: holeColumn, row: 1 },
    slopeRoll: null,
    overshoot: false,
    completesHole: true,
  });

  const versionedSlopes =
    generatorVersion === 1
      ? { slopes: [] as const }
      : { slopeRegions: G2_FIXTURE_SLOPE_REGIONS };

  return {
    width: holeColumn + 1,
    height: 3,
    tee: { column: 0, row: 1 },
    hole: { column: holeColumn, row: 1 },
    terrainPatches: [],
    trees: [],
    ...versionedSlopes,
    par,
    holeNumber,
    solution,
  };
}

function withinWorksheetHeading(heading: HTMLElement) {
  const worksheetHeading =
    heading.closest<HTMLElement>(".worksheet-heading");
  if (worksheetHeading === null) {
    throw new Error("Expected a worksheet heading container.");
  }
  return within(worksheetHeading);
}

function fixtureCourse(
  identity: GolfCourseIdentity = IDENTITY,
): GolfCourse {
  return {
    ...identity,
    holes: Array.from({ length: identity.holeCount }, (_, index) =>
      fixtureHole(index + 1, identity.par, identity.generatorVersion),
    ),
  };
}

function renderScreen(overrides: Partial<GolfScreenProps> = {}) {
  const generateCourse = vi.fn((identity: GolfCourseIdentity) => ({
    ok: true as const,
    value: fixtureCourse(identity),
  }));

  render(
    <GolfScreen generateCourse={generateCourse} {...overrides} />,
  );

  return { generateCourse };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Golf route", () => {
  it("publishes Golf metadata and links back to all puzzle types", () => {
    render(<GolfPage />);

    expect(golfMetadata).toMatchObject({
      title: "Golf Puzzle Generator | Puzzle Worksheets",
      description: expect.stringMatching(
        /generate.*printable.*golf.*broad slope regions/i,
      ),
    });
    expect(
      screen.getByRole("link", { name: /all puzzle types/i }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("heading", { level: 1, name: "Make a Golf course" }),
    ).toBeInTheDocument();
  });
});

describe("Golf generator flow", () => {
  it("moves from configuration through an announced generating state to one focused course", async () => {
    vi.useFakeTimers();
    const { generateCourse } = renderScreen();

    fireEvent.change(
      screen.getByRole("textbox", { name: /optional seed/i }),
      { target: { value: IDENTITY.seed } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const announcer = screen.getByRole("status");
    expect(announcer).toHaveAttribute("aria-live", "polite");
    expect(announcer).toHaveTextContent("Generating Golf course.");
    expect(
      screen.getByRole("heading", { name: "Building your course" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    const worksheetHeading = screen.getByRole("heading", {
      level: 1,
      name: "Golf course · Par 4 · 1 hole",
    });
    expect(worksheetHeading).toHaveFocus();
    expect(worksheetHeading).toHaveAttribute("tabindex", "-1");
    expect(announcer).toHaveTextContent(
      "Golf course generated. 1 hole generated. Answer-key preference saved.",
    );
    expect(generateCourse).toHaveBeenCalledExactlyOnceWith(IDENTITY);
    expect(
      withinWorksheetHeading(worksheetHeading).getByText(IDENTITY.seed),
    ).toBeInTheDocument();
    expect(
      withinWorksheetHeading(worksheetHeading).getByText(IDENTITY.courseCode),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", {
        name: "Golf rules and terrain legend",
      }),
    ).toBeInTheDocument();
    const scorecard = screen.getByRole("region", {
      name: "Golf course scorecard",
    });
    expect(scorecard).toHaveClass("golf-print-page");
    expect(scorecard).toHaveAttribute("data-print-page", "golf-scorecard");
    expect(
      screen.getByRole("checkbox", { name: "Show answers on screen" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("region", { name: "Answer key", hidden: true }),
    ).toHaveClass("answer-key--screen-hidden", "golf-answer-key");
  });

  it("announces the saved no-answer preference without exposing a premature answer control", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.type(
      screen.getByRole("textbox", { name: /optional seed/i }),
      IDENTITY.seed,
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Include answer key" }),
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    await screen.findByRole("heading", {
      name: "Golf course · Par 4 · 1 hole",
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Golf course generated. 1 hole generated. No answer key requested.",
    );
    expect(
      screen.queryByRole("checkbox", { name: "Show answers on screen" }),
    ).not.toBeInTheDocument();
  });

  it("renders one labeled Golf map per generated hole", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("radio", { name: "3" }));
    await user.type(
      screen.getByRole("textbox", { name: /optional seed/i }),
      "three-holes",
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    await screen.findByRole("heading", {
      name: "Golf course · Par 4 · 3 holes",
    });
    const holes = screen.getByRole("region", {
      name: "Printable Golf holes",
    });
    const holeArticles = within(holes).getAllByRole("article");
    expect(holeArticles).toHaveLength(3);
    for (const article of holeArticles) {
      expect(article).toHaveClass("golf-hole-page");
    }
    expect(within(holes).getAllByRole("img", { name: /Hole \d, Par 4/i }))
      .toHaveLength(3);
  });

  it("prints and returns focus to the generator for a new course", async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderScreen();

    await user.type(
      screen.getByRole("textbox", { name: /optional seed/i }),
      IDENTITY.seed,
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));
    await screen.findByRole("heading", {
      name: "Golf course · Par 4 · 1 hole",
    });

    await user.click(screen.getByRole("button", { name: "Print worksheet" }));
    expect(print).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "New worksheet" }));
    const generatorHeading = screen.getByRole("heading", {
      name: "Make a Golf course",
    });
    expect(generatorHeading).toHaveFocus();
    expect(generatorHeading).toHaveAttribute("tabindex", "-1");
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeEnabled();
  });

  it("resolves a fresh blank seed for every new course without retaining an old code", async () => {
    const user = userEvent.setup();
    const createSeed = vi
      .fn()
      .mockReturnValueOnce("golf-11111111")
      .mockReturnValueOnce("golf-22222222");
    const { generateCourse } = renderScreen({ createSeed });

    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));
    const firstHeading = await screen.findByRole("heading", {
      level: 1,
      name: "Golf course · Par 4 · 1 hole",
    });
    expect(
      withinWorksheetHeading(firstHeading).getByText(
        "g2-p4-h1:golf-11111111",
      ),
    ).toBeInTheDocument();
    expect(document.getElementById("golf-seed-input")).toHaveValue("");

    await user.click(screen.getByRole("button", { name: "New worksheet" }));
    expect(
      screen.queryByText("g2-p4-h1:golf-11111111"),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const secondHeading = await screen.findByRole("heading", {
      level: 1,
      name: "Golf course · Par 4 · 1 hole",
    });
    expect(
      withinWorksheetHeading(secondHeading).getByText(
        "g2-p4-h1:golf-22222222",
      ),
    ).toBeInTheDocument();
    expect(createSeed).toHaveBeenCalledTimes(2);
    expect(generateCourse.mock.calls.map(([identity]) => identity.courseCode))
      .toEqual([
        "g2-p4-h1:golf-11111111",
        "g2-p4-h1:golf-22222222",
      ]);
    expect(
      screen.queryByText("g2-p4-h1:golf-11111111"),
    ).not.toBeInTheDocument();
  });

  it("offers no retry for a deterministic exhaustion and clears it for adjustment", async () => {
    const user = userEvent.setup();
    const failure: GolfGenerationFailure = {
      code: "retry_exhausted",
      seed: "retry-seed",
      holeNumber: 2,
      par: 5,
      attempts: 250,
      message: "Could not build the requested Golf course.",
    };
    const generateCourse = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: failure })
      .mockImplementation((identity: GolfCourseIdentity) => ({
        ok: true,
        value: fixtureCourse(identity),
      }));
    render(
      <GolfScreen
        createSeed={() => "golf-after-adjustment"}
        generateCourse={generateCourse}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "Par 5" }));
    await user.click(screen.getByRole("radio", { name: "3" }));
    await user.type(
      screen.getByRole("textbox", { name: /optional seed/i }),
      failure.seed,
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Course needs another try" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Hole 2");
    expect(screen.getByRole("alert")).toHaveTextContent(failure.seed);
    // Generation is deterministic in the identity, so replaying it is pointless.
    expect(screen.getByRole("alert")).toHaveTextContent(
      /will fail the same way every time/i,
    );
    expect(
      screen.queryByRole("button", { name: /try (same course|again)/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Par 5" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "3" })).toBeDisabled();
    expect(
      screen.getByRole("textbox", { name: /optional seed/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Adjust settings" }));
    expect(
      screen.getByRole("heading", { name: "Make a Golf course" }),
    ).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Par 5" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "3" })).toBeEnabled();
    expect(
      screen.getByRole("textbox", { name: /optional seed/i }),
    ).toBeEnabled();
    await user.clear(
      screen.getByRole("textbox", { name: /optional seed/i }),
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    await screen.findByRole("heading", {
      name: "Golf course · Par 5 · 3 holes",
    });
    expect(generateCourse).toHaveBeenCalledTimes(2);
    expect(generateCourse.mock.calls[1][0]).toMatchObject({
      seed: "golf-after-adjustment",
      courseCode: "g2-p5-h3:golf-after-adjustment",
      generatorVersion: 2,
    });
  });

  it("retries the same identity after a transient time-budget failure", async () => {
    const user = userEvent.setup();
    const failure: GolfGenerationFailure = {
      code: "time_budget_exhausted",
      seed: "slow-seed",
      holeNumber: 2,
      par: 4,
      attempts: 37,
      elapsedMs: 6_001,
      message: "Golf hole 2 at Par 4 ran out of time after 37 attempts.",
    };
    const generateCourse = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: failure })
      .mockImplementation((identity: GolfCourseIdentity) => ({
        ok: true,
        value: fixtureCourse(identity),
      }));
    render(<GolfScreen generateCourse={generateCourse} />);

    await user.type(
      screen.getByRole("textbox", { name: /optional seed/i }),
      failure.seed,
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Course needs another try" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/ran out of time/i);

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", {
      name: "Golf course · Par 4 · 1 hole",
    });
    expect(generateCourse).toHaveBeenCalledTimes(2);
    expect(generateCourse.mock.calls[0][0]).toEqual(
      generateCourse.mock.calls[1][0],
    );
  });
});
