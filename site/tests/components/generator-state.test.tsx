// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";

interface CourseLike {
  readonly courseCode: string;
  readonly holeCount: number;
}

const COURSE: CourseLike = {
  courseCode: "g1-p4-h1:state-contract",
  holeCount: 1,
};

function SingularOutputHarness() {
  const generator = useWorksheetGenerator({
    generate: () => ({ ok: true as const, value: COURSE }),
  });

  return (
    <>
      <button onClick={() => generator.start("settings")} type="button">
        Generate
      </button>
      {generator.state.status === "ready" ? (
        <output>{JSON.stringify(generator.state.output)}</output>
      ) : null}
    </>
  );
}

afterEach(cleanup);

describe("useWorksheetGenerator", () => {
  it("exposes a singular generated result directly as ready output", async () => {
    const user = userEvent.setup();
    render(<SingularOutputHarness />);

    await user.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText(JSON.stringify(COURSE))).toBeInTheDocument();
  });
});
