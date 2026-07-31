// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useWorksheetGenerator } from "../../components/generator/use-worksheet-generator";
import type { Result } from "../../lib/puzzles/result";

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

  it("reports an unmounted generation as abandoned so its Worker can be released", async () => {
    const user = userEvent.setup();
    const abandoned = vi.fn();
    // Never settles: models a course still generating when the user leaves.
    const { unmount } = render(
      <AbandonHarness generate={() => new Promise(() => {})} onAbandon={abandoned} />,
    );

    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(abandoned).not.toHaveBeenCalled();

    unmount();

    expect(abandoned).toHaveBeenCalledTimes(1);
  });

  it("does not report a settled generation as abandoned", async () => {
    const user = userEvent.setup();
    const abandoned = vi.fn();
    const { unmount } = render(
      <AbandonHarness
        generate={() => ({ ok: true as const, value: COURSE })}
        onAbandon={abandoned}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Generate" }));
    await screen.findByText(JSON.stringify(COURSE));
    unmount();

    expect(abandoned).not.toHaveBeenCalled();
  });
});

function AbandonHarness({
  generate,
  onAbandon,
}: {
  readonly generate: () => Result<CourseLike, never> | Promise<Result<CourseLike, never>>;
  readonly onAbandon: () => void;
}) {
  const generator = useWorksheetGenerator({ generate, onAbandon });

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
