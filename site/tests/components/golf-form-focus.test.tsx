// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import * as validation from "../../lib/puzzles/validation";
import { GolfForm } from "../../components/generator/golf-form";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderForm(overrides: Partial<React.ComponentProps<typeof GolfForm>> = {}) {
  const onGenerate = overrides.onGenerate ?? vi.fn();
  const createSeed = overrides.createSeed ?? vi.fn(() => "golf-a4c91e2b");
  render(
    <GolfForm
      {...overrides}
      createSeed={createSeed}
      onGenerate={onGenerate}
    />,
  );
  return { createSeed, onGenerate };
}

it("defaults to a one-hole Par 4 course with an answer key", () => {
  renderForm();

  expect(screen.getByRole("radio", { name: "Par 4" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "1" })).toBeChecked();
  expect(screen.getByLabelText(/optional seed\/course code/i)).toHaveValue("");
  expect(screen.getByRole("checkbox", { name: /include answer key/i })).toBeChecked();
  expect(
    screen.getByText(/old g1 course codes still reproduce exactly/i),
  ).toBeInTheDocument();
});

it("exposes described Par cards and hole-count segments", () => {
  renderForm();

  for (const par of ["3", "4", "5"]) {
    const option = screen.getByRole("radio", { name: `Par ${par}` });
    const descriptionId = option.getAttribute("aria-describedby");
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(descriptionId ?? "")).toHaveTextContent(/course|grid/i);
  }
  for (const holeCount of ["1", "3", "6", "9"]) {
    expect(screen.getByRole("radio", { name: holeCount })).toBeInTheDocument();
  }
});

it("uses a fresh generated seed for a blank valid submission", async () => {
  const user = userEvent.setup();
  const { createSeed, onGenerate } = renderForm();

  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  expect(createSeed).toHaveBeenCalledOnce();
  expect(onGenerate).toHaveBeenCalledWith({
    identity: expect.objectContaining({
      courseCode: "g2-p4-h1:golf-a4c91e2b",
      generatorVersion: 2,
      holeCount: 1,
      par: 4,
      seed: "golf-a4c91e2b",
    }),
    includeAnswerKey: true,
  });
  expect(screen.getByLabelText(/optional seed\/course code/i)).toHaveValue("");
});

it("uses selected settings for raw seed text", async () => {
  const user = userEvent.setup();
  const { createSeed, onGenerate } = renderForm();
  await user.type(screen.getByLabelText(/optional seed\/course code/i), "family-night");

  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  expect(createSeed).not.toHaveBeenCalled();
  expect(onGenerate).toHaveBeenCalledWith({
    identity: expect.objectContaining({
      courseCode: "g2-p4-h1:family-night",
      generatorVersion: 2,
    }),
    includeAnswerKey: true,
  });
});

it("uses embedded complete-code settings immediately and updates the selected controls", async () => {
  const user = userEvent.setup();
  const { createSeed, onGenerate } = renderForm();
  await user.type(
    screen.getByLabelText(/optional seed\/course code/i),
    "g1-p5-h9:family-night",
  );

  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  expect(createSeed).not.toHaveBeenCalled();
  expect(onGenerate).toHaveBeenCalledWith({
    identity: expect.objectContaining({
      courseCode: "g1-p5-h9:family-night",
      generatorVersion: 1,
      holeCount: 9,
      par: 5,
    }),
    includeAnswerKey: true,
  });
  expect(screen.getByRole("radio", { name: "Par 5" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "9" })).toBeChecked();
});

it("emits the unchecked answer-key selection", async () => {
  const user = userEvent.setup();
  const { onGenerate } = renderForm();
  await user.click(screen.getByRole("checkbox", { name: /include answer key/i }));
  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  expect(onGenerate).toHaveBeenCalledWith(expect.objectContaining({ includeAnswerKey: false }));
});

it("links, focuses, and describes an invalid seed error", async () => {
  const user = userEvent.setup();
  const { onGenerate } = renderForm();
  const seedInput = screen.getByLabelText(/optional seed\/course code/i);
  await user.type(seedInput, "bad\u0000seed");
  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  const summary = screen.getByRole("alert");
  expect(summary).toHaveFocus();
  expect(summary).toHaveAttribute("tabindex", "-1");
  expect(screen.getByRole("link")).toHaveAttribute("href", "#golf-seed-input");
  expect(seedInput).toHaveAttribute("aria-invalid", "true");
  expect(seedInput.getAttribute("aria-describedby")).toMatch(/golf-seed-error/);
  expect(onGenerate).not.toHaveBeenCalled();
});

it("clears only the changed field error", async () => {
  const user = userEvent.setup();
  const result = {
    ok: false as const,
    error: [
      { field: "par" as const, message: "Par must be 3, 4, or 5." },
      { field: "holeCount" as const, message: "Hole count must be 1, 3, 6, or 9." },
    ],
  };
  vi.spyOn(validation, "validateGolfSelection").mockReturnValue(result);
  renderForm();
  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));
  expect(screen.getAllByText(result.error[0].message)).toHaveLength(2);
  expect(screen.getAllByText(result.error[1].message)).toHaveLength(2);

  await user.click(screen.getByRole("radio", { name: "Par 3" }));

  expect(screen.queryAllByText(result.error[0].message)).toHaveLength(0);
  expect(screen.getAllByText(result.error[1].message)).toHaveLength(2);
});

it("does no work when disabled", async () => {
  const user = userEvent.setup();
  const { createSeed, onGenerate } = renderForm({ disabled: true });
  for (const fieldset of screen.getAllByRole("group")) {
    expect(fieldset).toBeDisabled();
  }
  expect(screen.getByLabelText(/optional seed\/course code/i)).toBeDisabled();
  const submitButton = screen.getByRole("button", { name: /generate worksheet/i });
  expect(submitButton).toBeDisabled();

  await user.click(submitButton);
  fireEvent.submit(submitButton.closest("form")!);
  expect(createSeed).not.toHaveBeenCalled();
  expect(onGenerate).not.toHaveBeenCalled();
});

it("generates a new seed for every blank submission", async () => {
  const user = userEvent.setup();
  const createSeed = vi.fn()
    .mockReturnValueOnce("golf-a4c91e2b")
    .mockReturnValueOnce("golf-b3d02f1c");
  const { onGenerate } = renderForm({ createSeed });

  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));
  await user.click(screen.getByRole("button", { name: /generate worksheet/i }));

  expect(createSeed).toHaveBeenCalledTimes(2);
  expect(onGenerate).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      identity: expect.objectContaining({ seed: "golf-a4c91e2b" }),
    }),
  );
  expect(onGenerate).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      identity: expect.objectContaining({ seed: "golf-b3d02f1c" }),
    }),
  );
});
