// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ErrorInfo, ReactNode } from "react";
import { Component } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SYMBOL_GRID_PRESETS } from "../../lib/puzzles/symbol-grid/config";
import type {
  SymbolGridGenerationResult,
  SymbolGridGenerationSettings,
  SymbolGridPuzzle,
} from "../../lib/puzzles/symbol-grid/types";
import {
  createSeededRandom,
  type RandomSource,
} from "../../lib/puzzles/random";
import SymbolGridPage, {
  metadata as symbolGridMetadata,
} from "../../app/symbol-grid/page";
import {
  SymbolGridScreen,
  type SymbolGridScreenProps,
} from "../../app/symbol-grid/symbol-grid-screen";

const PUZZLE: SymbolGridPuzzle = {
  grid: [
    [0, 1],
    [1, 0],
  ],
  symbolValues: [2, 3],
  hints: [
    { axis: "row", index: 0, total: 5 },
    { axis: "row", index: 1, total: 5 },
  ],
  numSymbols: 2,
  valueMin: 1,
  valueMax: 5,
};

function successfulResult(): SymbolGridGenerationResult {
  return { ok: true, value: PUZZLE };
}

function renderScreen(
  overrides: Partial<SymbolGridScreenProps> = {},
) {
  const generatePuzzle = vi.fn(
    (
      settings: SymbolGridGenerationSettings,
      random: RandomSource,
    ) => {
      void settings;
      void random;
      return successfulResult();
    },
  );
  const randomFactory = vi.fn(() => createSeededRandom(42));

  render(
    <SymbolGridScreen
      generatePuzzle={generatePuzzle}
      randomFactory={randomFactory}
      {...overrides}
    />,
  );

  return { generatePuzzle, randomFactory };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Symbol Grid route", () => {
  it("uses the classroom shell and a semantic generator heading", () => {
    render(<SymbolGridPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Make a Symbol Grid" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", "#main-content");
    expect(
      screen.getByRole("link", { name: /puzzle worksheets home/i }),
    ).toHaveAttribute("href", "/");
  });

  it("publishes route-specific metadata", () => {
    expect(symbolGridMetadata).toMatchObject({
      title: "Symbol Grid Worksheet Generator | Puzzle Worksheets",
      description: expect.stringMatching(/generate.*symbol grid.*printable/i),
    });
  });
});

describe("Symbol Grid generator flow", () => {
  it("offers every preset, Custom settings, worksheet counts, and an answer-key choice", () => {
    renderScreen();

    const difficulty = screen.getByRole("group", { name: "Difficulty" });
    for (const name of ["Easy", "Medium", "Hard", "Expert", "Custom"]) {
      const radio = screen.getByRole("radio", {
        name: new RegExp(`^${name}`),
      });
      expect(difficulty).toContainElement(radio);
      expect(radio).toHaveAttribute(
        "aria-describedby",
        `symbol-grid-preset-${name.toLowerCase()}-description`,
      );
      expect(
        document.getElementById(
          `symbol-grid-preset-${name.toLowerCase()}-description`,
        ),
      ).not.toBeNull();
    }

    const puzzleCount = screen.getByRole("group", {
      name: "Puzzles per worksheet",
    });
    expect(puzzleCount).toHaveAttribute("id", "worksheetCount-group");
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
      "symbol-grid-answer-key-description",
    );
    expect(
      document.getElementById("symbol-grid-answer-key-description"),
    ).toHaveTextContent("Add solutions after the puzzles.");
  });

  it("generates a preset batch locally and shows the answer-key choice", async () => {
    const user = userEvent.setup();
    const { generatePuzzle, randomFactory } = renderScreen();

    await user.click(screen.getByRole("radio", { name: /^Hard/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(
      screen.getByRole("checkbox", { name: "Include answer key" }),
    );
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Symbol Grid worksheet" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("table", { name: /Symbol Grid puzzle \d/ }),
    ).toHaveLength(2);
    expect(
      screen.getByText("This worksheet has no answer key."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Generate worksheet" }),
    ).not.toBeInTheDocument();
    expect(randomFactory).toHaveBeenCalledTimes(1);
    expect(generatePuzzle).toHaveBeenCalledTimes(2);
    for (const [settings] of generatePuzzle.mock.calls) {
      expect(settings).toEqual<SymbolGridGenerationSettings>({
        gridSize: SYMBOL_GRID_PRESETS.Hard.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Hard.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Hard.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Hard.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Hard.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Hard.hintFraction,
      });
    }
  });

  it("accepts supported Custom settings through shared validation", async () => {
    const user = userEvent.setup();
    const { generatePuzzle } = renderScreen();

    await user.click(screen.getByRole("radio", { name: "Custom" }));
    expect(
      screen.getByRole("checkbox", { name: "Use distinct symbol values" }),
    ).toHaveAttribute("id", "distinctValues-input");
    await user.clear(screen.getByRole("spinbutton", { name: "Grid size" }));
    await user.type(screen.getByRole("spinbutton", { name: "Grid size" }), "6");
    await user.clear(screen.getByRole("spinbutton", { name: "Symbols" }));
    await user.type(screen.getByRole("spinbutton", { name: "Symbols" }), "8");
    await user.clear(screen.getByRole("spinbutton", { name: "Minimum value" }));
    await user.type(screen.getByRole("spinbutton", { name: "Minimum value" }), "3");
    await user.clear(screen.getByRole("spinbutton", { name: "Maximum value" }));
    await user.type(screen.getByRole("spinbutton", { name: "Maximum value" }), "20");
    await user.clear(screen.getByRole("spinbutton", { name: "Hint fraction" }));
    await user.type(screen.getByRole("spinbutton", { name: "Hint fraction" }), "0.5");
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Symbol Grid worksheet" }),
    ).toBeInTheDocument();
    expect(generatePuzzle).toHaveBeenCalledTimes(4);
    expect(generatePuzzle.mock.calls[0][0]).toEqual<SymbolGridGenerationSettings>({
      gridSize: 6,
      numSymbols: 8,
      valueMin: 3,
      valueMax: 20,
      distinctValues: true,
      hintFraction: 0.5,
    });
  });

  it("associates shared structured validation errors with their fields", async () => {
    const user = userEvent.setup();
    const { generatePuzzle } = renderScreen();

    await user.click(screen.getByRole("radio", { name: "Custom" }));
    const gridSize = screen.getByRole("spinbutton", { name: "Grid size" });
    await user.clear(gridSize);
    await user.type(gridSize, "9");
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("Fix these settings");
    expect(summary).toContainElement(
      screen.getByRole("link", {
        name: "Grid size must be an integer from 2 to 8.",
      }),
    );
    expect(
      screen.getByRole("link", {
        name: "Grid size must be an integer from 2 to 8.",
      }),
    ).toHaveAttribute("href", "#gridSize-input");
    const error = document.getElementById("gridSize-error");
    expect(error).not.toBeNull();
    expect(error).toHaveAttribute("id", "gridSize-error");
    expect(gridSize).toHaveAttribute("id", "gridSize-input");
    expect(gridSize).toHaveAttribute("aria-invalid", "true");
    expect(gridSize).toHaveAttribute("aria-describedby", "gridSize-error");
    expect(generatePuzzle).not.toHaveBeenCalled();
  });

  it("does not render a validation alert before an invalid submission", () => {
    renderScreen();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("makes the generating state observable before synchronous local work", async () => {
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

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(
      screen.getByRole("heading", { name: "Symbol Grid worksheet" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(announcer).toHaveTextContent(
      "Puzzle batch generated. 1 puzzle generated. Answer-key preference saved.",
    );
    expect(
      screen.getByText("Answer key included for printing."),
    ).toBeInTheDocument();
  });

  it("locks failed settings, retries the captured request, then unlocks for adjustment", async () => {
    const user = userEvent.setup();
    const exhausted: SymbolGridGenerationResult = {
      ok: false,
      error: {
        code: "retry_exhausted",
        attempts: 100,
        message: "Failed to generate a solvable Symbol Grid after 100 attempts.",
      },
    };
    const generatePuzzle = vi
      .fn<
        (
          settings: SymbolGridGenerationSettings,
          random: RandomSource,
        ) => SymbolGridGenerationResult
      >()
      .mockReturnValueOnce(exhausted)
      .mockReturnValueOnce(exhausted)
      .mockReturnValue(successfulResult());
    renderScreen({ generatePuzzle });

    await user.click(screen.getByRole("radio", { name: /^Expert/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Puzzle needs another try" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "2" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Try same settings" }));

    expect(
      await screen.findByRole("heading", { name: "Puzzle needs another try" }),
    ).toBeInTheDocument();
    expect(generatePuzzle).toHaveBeenCalledTimes(2);
    for (const [settings] of generatePuzzle.mock.calls.slice(0, 2)) {
      expect(settings).toEqual<SymbolGridGenerationSettings>({
        gridSize: SYMBOL_GRID_PRESETS.Expert.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Expert.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Expert.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Expert.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Expert.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Expert.hintFraction,
      });
    }

    await user.click(screen.getByRole("button", { name: "Adjust settings" }));

    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "2" })).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: /^Medium/ }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Symbol Grid worksheet" }),
    ).toBeInTheDocument();
    expect(generatePuzzle).toHaveBeenCalledTimes(4);
    for (const [settings] of generatePuzzle.mock.calls.slice(2)) {
      expect(settings).toEqual<SymbolGridGenerationSettings>({
        gridSize: SYMBOL_GRID_PRESETS.Medium.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Medium.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Medium.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Medium.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Medium.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Medium.hintFraction,
      });
    }
  });

  it("starts a new worksheet without clearing the selected settings", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole("radio", { name: /^Medium/ }));
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));
    await screen.findByRole("heading", { name: "Symbol Grid worksheet" });

    await user.click(screen.getByRole("button", { name: "New worksheet" }));

    expect(
      screen.queryByRole("heading", { name: "Symbol Grid worksheet" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Medium/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: "4" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Generate worksheet" }),
    ).toBeEnabled();
  });

  it("lets unexpected defects reach an error boundary without changing identity", async () => {
    const defect = new Error("broken generator invariant");
    const onCaught = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <TestErrorBoundary onCaught={onCaught}>
        <SymbolGridScreen
          generatePuzzle={() => {
            throw defect;
          }}
          randomFactory={() => createSeededRandom(42)}
        />
      </TestErrorBoundary>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Generate worksheet" }));

    await waitFor(() => expect(onCaught).toHaveBeenCalled());
    expect(onCaught.mock.calls[0][0]).toBe(defect);
    expect(screen.getByRole("alert")).toHaveTextContent("Route error boundary");
  });
});

class TestErrorBoundary extends Component<
  Readonly<{ children: ReactNode; onCaught: (error: Error, info: ErrorInfo) => void }>,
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
    return this.state.failed ? <p role="alert">Route error boundary</p> : this.props.children;
  }
}
