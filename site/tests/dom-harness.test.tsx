// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

function ToggleButton() {
  const [enabled, setEnabled] = useState(false);

  return (
    <button type="button" onClick={() => setEnabled((value) => !value)}>
      {enabled ? "Enabled" : "Disabled"}
    </button>
  );
}

describe("DOM test harness", () => {
  it("renders and handles user interaction", async () => {
    const user = userEvent.setup();
    render(<ToggleButton />);

    expect(
      screen.getByRole("button", { name: "Disabled" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Disabled" }));

    expect(
      screen.getByRole("button", { name: "Enabled" }),
    ).toBeInTheDocument();
  });
});
