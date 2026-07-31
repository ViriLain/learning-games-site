// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ErrorInfo, ReactNode } from "react";
import { Component } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SYMBOL_GRID_PRESETS } from "../../lib/puzzles/symbol-grid/config";
import type {
  SymbolGridGenerationResult,
  SymbolGridPuzzle,
} from "../../lib/puzzles/symbol-grid/types";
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

function renderScreen(
  overrides: Partial<SymbolGridScreenProps> = {},
) {
  const generateBatch = vi.fn((request: { worksheetCount: number }) => ({
    ok: true as const,
    value: Array.from({ length: request.worksheetCount }, () => PUZZLE),
  }));

  render(
    <SymbolGridScreen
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

describe("Symbol Grid route", () => {
  it("uses a focusable skip target without changing route tab order", async () => {
    const user = userEvent.setup();
    render(<SymbolGridPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Make a Symbol Grid" }),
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
    expect(symbolGridMetadata).toMatchObject({
      title: "Symbol Grid Worksheet Generator | Puzzle Worksheets",
      description: expect.stringMatching(/generate.*symbol grid.*printable/i),
    });
  });
});

describe("Symbol Grid generator flow", () => {
  it("delegates the full worksheet batch to the asynchronous generation boundary", async () => {
    const user = userEvent.setup();
    const generateBatch = vi.fn(async () => ({
      ok: true as const,
      value: [PUZZLE, PUZZLE] as const,
    }));

    render(<SymbolGridScreen generateBatch={generateBatch} />);
    await user.click(screen.getByRole("radio", { name: /^Hard/ }));
    await user.click(screen.getByRole("radio", { name: "2" }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const worksheetHeading = await screen.findByRole("heading", {
      name: "Symbol Grid worksheet",
    });
    expect(worksheetHeading).toHaveFocus();
    expect(worksheetHeading).toHaveAttribute("tabindex", "-1");
    expect(generateBatch).toHaveBeenCalledOnce();
    expect(generateBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        generationSettings: expect.objectContaining({
          gridSize: SYMBOL_GRID_PRESETS.Hard.gridSize,
          numSymbols: SYMBOL_GRID_PRESETS.Hard.numSymbols,
          valueMin: SYMBOL_GRID_PRESETS.Hard.valueMin,
          valueMax: SYMBOL_GRID_PRESETS.Hard.valueMax,
          distinctValues: SYMBOL_GRID_PRESETS.Hard.distinctValues,
          hintFraction: SYMBOL_GRID_PRESETS.Hard.hintFraction,
        }),
        worksheetCount: 2,
      }),
    );
  });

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

  it("renders a generated preset batch and shows the answer-key choice", async () => {
    const user = userEvent.setup();
    const { generateBatch } = renderScreen();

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
    expect(generateBatch).toHaveBeenCalledOnce();
    expect(generateBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        generationSettings: {
        gridSize: SYMBOL_GRID_PRESETS.Hard.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Hard.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Hard.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Hard.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Hard.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Hard.hintFraction,
        },
        worksheetCount: 2,
      }),
    );
  });

  it("accepts supported Custom settings through shared validation", async () => {
    const user = userEvent.setup();
    const { generateBatch } = renderScreen();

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
    expect(generateBatch).toHaveBeenCalledOnce();
    expect(generateBatch.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        generationSettings: {
          gridSize: 6,
          numSymbols: 8,
          valueMin: 3,
          valueMax: 20,
          distinctValues: true,
          hintFraction: 0.5,
        },
        worksheetCount: 4,
      }),
    );
  });

  it("associates shared structured validation errors with their fields", async () => {
    const user = userEvent.setup();
    const { generateBatch } = renderScreen();

    await user.click(screen.getByRole("radio", { name: "Custom" }));
    const gridSize = screen.getByRole("spinbutton", { name: "Grid size" });
    await user.clear(gridSize);
    await user.type(gridSize, "9");
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("Fix these settings");
    expect(summary).toHaveFocus();
    expect(summary).toHaveAttribute("tabindex", "-1");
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
    expect(generateBatch).not.toHaveBeenCalled();
  });

  it("does not render a validation alert before an invalid submission", () => {
    renderScreen();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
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
    const generateBatch = vi
      .fn()
      .mockResolvedValueOnce(exhausted)
      .mockResolvedValueOnce(exhausted)
      .mockResolvedValue({ ok: true, value: [PUZZLE, PUZZLE] });
    renderScreen({ generateBatch });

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
    expect(generateBatch).toHaveBeenCalledTimes(2);
    for (const [request] of generateBatch.mock.calls.slice(0, 2)) {
      expect(request.generationSettings).toEqual({
        gridSize: SYMBOL_GRID_PRESETS.Expert.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Expert.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Expert.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Expert.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Expert.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Expert.hintFraction,
      });
    }

    await user.click(screen.getByRole("button", { name: "Adjust settings" }));

    const generatorHeading = screen.getByRole("heading", {
      name: "Make a Symbol Grid",
    });
    expect(generatorHeading).toHaveFocus();
    expect(generatorHeading).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("radio", { name: /^Expert/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "2" })).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: /^Medium/ }));
    await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

    expect(
      await screen.findByRole("heading", { name: "Symbol Grid worksheet" }),
    ).toBeInTheDocument();
    expect(generateBatch).toHaveBeenCalledTimes(3);
    expect(generateBatch.mock.calls[2][0].generationSettings).toEqual({
        gridSize: SYMBOL_GRID_PRESETS.Medium.gridSize,
        numSymbols: SYMBOL_GRID_PRESETS.Medium.numSymbols,
        valueMin: SYMBOL_GRID_PRESETS.Medium.valueMin,
        valueMax: SYMBOL_GRID_PRESETS.Medium.valueMax,
        distinctValues: SYMBOL_GRID_PRESETS.Medium.distinctValues,
        hintFraction: SYMBOL_GRID_PRESETS.Medium.hintFraction,
      });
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
    expect(
      screen.getByRole("heading", { name: "Make a Symbol Grid" }),
    ).toHaveFocus();
  });

  it("keeps the form on screen when the generator never returns a result", async () => {
    const onCaught = vi.fn();

    render(
      <TestErrorBoundary onCaught={onCaught}>
        <SymbolGridScreen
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
