// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import ErrorPage from "../../app/error";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("announces an unexpected route error and focuses its heading", () => {
  const error = new Error("unexpected route failure");
  const reset = vi.fn();
  const consoleError = vi
    .spyOn(console, "error")
    .mockImplementation(() => undefined);

  render(<ErrorPage error={error} reset={reset} />);

  const alert = screen.getByRole("alert");
  const heading = screen.getByRole("heading", {
    level: 1,
    name: "This worksheet got a little crumpled.",
  });
  expect(alert).toContainElement(heading);
  expect(heading).toHaveFocus();
  expect(heading).toHaveAttribute("tabindex", "-1");
  expect(consoleError).toHaveBeenCalledWith(error);
});
