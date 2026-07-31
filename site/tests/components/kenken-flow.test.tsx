// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ErrorInfo, ReactNode } from "react";
import { Component } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import KenKenPage, { metadata as kenKenMetadata } from "../../app/kenken/page";
import {
  KenKenScreen,
  type KenKenScreenProps,
} from "../../app/kenken/kenken-screen";
import {
  KENKEN_PRESET_NAMES,
  KENKEN_PRESETS,
} from "../../lib/puzzles/kenken/config";
import type {
  KenKenPuzzle,
} from "../../lib/puzzles/kenken/types";
import type {
  KenKenGenerationResult,
} from "../../lib/puzzles/kenken/generate";

const PUZZLE: KenKenPuzzle = {
  size: 3,
  solution: [
    [1, 2, 3],
    [2, 3, 1],
    [3, 1, 2],
  ],
  cages: [
    { cells: [[0, 0]], target: 1, operation: "" },
    { cells: [[0, 1]], target: 2, operation: "" },
    { cells: [[0, 2]], target: 3, operation: "" },
    { cells: [[1, 0]], target: 2, operation: "" },
    { cells: [[1, 1]], target: 3, operation: "" },
    { cells: [[1, 2]], target: 1, operation: "" },
    { cells: [[2, 0]], target: 3, operation: "" },
    { cells: [[2, 1]], target: 1, operation: "" },
    { cells: [[2, 2]], target: 2, operation: "" },
  ],
};

function renderScreen(overrides: Partial<KenKenScreenProps> = {}) {
  const generateBatch = vi.fn((request: { worksheetCount: number }) => ({
    ok: true as const,
    value: Array.from({ length: request.worksheetCount }, () => PUZZLE),
  }));

  render(
    <KenKenScreen
      generateBatch={generateBatch}
      {...overrides}
    />,
  );

  return { generateBatch };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("KenKen route", () => {
  it("uses a focusable skip target without changing route tab order", async () => {
    const user = userEvent.setup();
    render(<KenKenPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Make a KenKen" }),
    ).toBeInTheDocument();
    const skipLink = screen.getByRole("link", { name: "Skip to main content" });
    const main = screen.getByRole("main");
    const homeLink = screen.getByRole("link", {
      name: /puzzle worksheets home/i,
    });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(homeLink).toHaveAttribute("href", "/");

    await user.tab();
    expect(skipLink).toHaveFocus();
    await user.tab();
    expect(homeLink).toHaveFocus();
  });

  it("publishes route-specific metadata", () => {
    expect(kenKenMetadata).toMatchObject({
      title: "KenKen Worksheet Generator | Puzzle Worksheets",
      description: expect.stringMatching(/generate.*kenken.*printable/i),
    });
  });
});

describe("KenKen generator flow", () => {
  it("delegates the full worksheet batch to the asynchronous generation boundary", async () => {
    const user = userEvent.setup();
    const generateBatch = vi.fn(async () => ({
      ok: true as const,
      value: [PUZZLE, PUZZLE] as const,
    }));

    render(<KenKenScreen generateBatch={generateBatch} />);
    await user.click(screen.getByRole("radio", { name: /^Hard/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const worksheetHeading = await screen.findByRole("heading", {
      name: "KenKen worksheet",
    });
    expect(worksheetHeading).toHaveFocus();
    expect(worksheetHeading).toHaveAttribute("tabindex", "-1");
    expect(generateBatch).toHaveBeenCalledOnce();
    expect(generateBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        generationSettings: expect.objectContaining({
          size: KENKEN_PRESETS.Hard.size,
          maxCageSize: KENKEN_PRESETS.Hard.maxCageSize,
          allowedOperations: KENKEN_PRESETS.Hard.allowedOperations,
        }),
        worksheetCount: 2,
      }),
    );
  });

  it("offers every preset, worksheet count, and answer-key choice without Custom settings", () => {
    renderScreen();

    const difficulty = screen.getByRole("group", { name: "Difficulty" });
    for (const name of KENKEN_PRESET_NAMES) {
      const radio = screen.getByRole("radio", {
        name: new RegExp(`^${name}`),
      });
      expect(difficulty).toContainElement(radio);
      expect(radio).toHaveAttribute(
        "aria-describedby",
        `kenken-preset-${name.toLowerCase()}-description`,
      );
      expect(
        document.getElementById(
          `kenken-preset-${name.toLowerCase()}-description`,
        ),
      ).toHaveTextContent(KENKEN_PRESETS[name].size.toString());
    }
    expect(
      screen.queryByRole("radio", { name: "Custom" }),
    ).not.toBeInTheDocument();

    const puzzleCount = screen.getByRole("group", {
      name: "Puzzles per worksheet",
    });
    for (const count of ["1", "2", "4"]) {
      expect(puzzleCount).toContainElement(
        screen.getByRole("radio", { name: count }),
      );
    }

    const answerKey = screen.getByRole("checkbox", {
      name: "Include answer key",
    });
    expect(answerKey).toBeChecked();
    expect(answerKey).toHaveAttribute(
      "aria-describedby",
      "kenken-answer-key-description",
    );
    expect(
      document.getElementById("kenken-answer-key-description"),
    ).toHaveTextContent("Add solutions after the puzzles.");
  });

  it("renders a generated preset batch with honest interim copy", async () => {
    const user = userEvent.setup();
    const { generateBatch } = renderScreen();

    await user.click(screen.getByRole("radio", { name: /^Hard/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(
      screen.getByRole("checkbox", { name: "Include answer key" }),
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "KenKen worksheet" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("table", { name: /KenKen puzzle \d/ }),
    ).toHaveLength(2);
    expect(
      screen.getByText("This worksheet has no answer key."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Generate worksheet" }),
    ).not.toBeInTheDocument();
    expect(generateBatch).toHaveBeenCalledOnce();
    expect(generateBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        generationSettings: {
        size: KENKEN_PRESETS.Hard.size,
        maxCageSize: KENKEN_PRESETS.Hard.maxCageSize,
        allowedOperations: KENKEN_PRESETS.Hard.allowedOperations,
        },
        worksheetCount: 2,
      }),
    );
  });

  it("makes the generating state observable while the batch is pending", async () => {
    vi.useFakeTimers();
    renderScreen();

    const announcer = screen.getByRole("status");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(announcer).toHaveAttribute("aria-live", "polite");
    expect(announcer).toHaveAttribute("aria-atomic", "true");
    expect(announcer).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(announcer).toHaveTextContent("Generating puzzle batch.");
    expect(
      screen.getByText(/Sharpening pencils and building your puzzle/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeDisabled();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(
      screen.getByRole("heading", { name: "KenKen worksheet" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(announcer).toHaveTextContent(
      "Puzzle batch generated. 1 puzzle generated. Answer-key preference saved.",
    );
    expect(
      screen.getByText("Answer key included for printing."),
    ).toBeInTheDocument();
  });

  it("locks a typed failure, retries the captured request, then unlocks for adjustment", async () => {
    const user = userEvent.setup();
    const exhausted: KenKenGenerationResult = {
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 50,
        solverBudgetExhaustions: 2,
        message: "Failed to generate a unique KenKen puzzle after 50 attempts.",
      },
    };
    const generateBatch = vi
      .fn()
      .mockResolvedValueOnce(exhausted)
      .mockResolvedValueOnce(exhausted)
      .mockResolvedValue({ ok: true, value: [PUZZLE] });
    renderScreen({ generateBatch });

    await user.click(screen.getByRole("radio", { name: /^Expert/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Puzzle needs another try" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("alert")).toHaveTextContent(exhausted.error.message);
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "2" })).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Include answer key" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Try same settings" }));

    expect(
      await screen.findByRole("heading", { name: "Puzzle needs another try" }),
    ).toBeInTheDocument();
    expect(generateBatch).toHaveBeenCalledTimes(2);
    for (const [request] of generateBatch.mock.calls) {
      expect(request.generationSettings).toEqual({
        size: KENKEN_PRESETS.Expert.size,
        maxCageSize: KENKEN_PRESETS.Expert.maxCageSize,
        allowedOperations: KENKEN_PRESETS.Expert.allowedOperations,
      });
    }

    await user.click(screen.getByRole("button", { name: "Adjust settings" }));

    const generatorHeading = screen.getByRole("heading", {
      name: "Make a KenKen",
    });
    expect(generatorHeading).toHaveFocus();
    expect(generatorHeading).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "2" })).toBeEnabled();
    expect(
      screen.getByRole("checkbox", { name: "Include answer key" }),
    ).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: /^Medium/ }));
    await user.click(screen.getByRole("radio", { name: "1" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "KenKen worksheet" }),
    ).toBeInTheDocument();
    expect(generateBatch).toHaveBeenCalledTimes(3);
    expect(generateBatch.mock.calls[2][0]).toEqual(
      expect.objectContaining({
        generationSettings: {
          size: KENKEN_PRESETS.Medium.size,
          maxCageSize: KENKEN_PRESETS.Medium.maxCageSize,
          allowedOperations: KENKEN_PRESETS.Medium.allowedOperations,
        },
      }),
    );
  });

  it("starts a new worksheet without clearing the selected settings", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("radio", { name: /^Medium/ }));
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));
    await screen.findByRole("heading", { name: "KenKen worksheet" });

    await user.click(screen.getByRole("button", { name: "New worksheet" }));

    expect(
      screen.queryByRole("heading", { name: "KenKen worksheet" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Medium/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: "4" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("heading", { name: "Make a KenKen" }),
    ).toHaveFocus();
  });

  it("keeps the form on screen when the generator never returns a result", async () => {
    const onCaught = vi.fn();

    render(
      <TestErrorBoundary onCaught={onCaught}>
        <KenKenScreen
          generateBatch={() => {
            throw new Error("Puzzle generation Worker timed out.");
          }}
        />
      </TestErrorBoundary>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Generate worksheet" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Puzzle generation Worker timed out.",
      ),
    );
    expect(onCaught).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

class TestErrorBoundary extends Component<
  Readonly<{
    children: ReactNode;
    onCaught: (error: Error, info: ErrorInfo) => void;
  }>,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onCaught(error, info);
  }

  render() {
    return this.state.failed ? (
      <p role="alert">Route error boundary</p>
    ) : (
      this.props.children
    );
  }
}
