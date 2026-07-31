// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../../lib/puzzles/validation", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("../../lib/puzzles/validation")
  >();

  return {
    ...actual,
    validateKenKenSelection: vi.fn(() => ({
      ok: false as const,
      error: [
        {
          field: "presetName" as const,
          message: "Choose a supported KenKen difficulty.",
        },
      ],
    })),
  };
});

import { KenKenForm } from "../../components/generator/kenken-form";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("focuses the KenKen validation summary after an invalid submission", async () => {
  const user = userEvent.setup();
  const onGenerate = vi.fn();
  render(<KenKenForm onGenerate={onGenerate} />);

  await user.click(screen.getByRole("button", { name: "Generate worksheet" }));

  const summary = screen.getByRole("alert");
  expect(summary).toHaveTextContent("Fix these settings");
  expect(summary).toHaveFocus();
  expect(summary).toHaveAttribute("tabindex", "-1");
  expect(onGenerate).not.toHaveBeenCalled();
});
