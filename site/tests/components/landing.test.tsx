// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

import { metadataForOrigin } from "../../app/layout";
import Home from "../../app/page";
import { PuzzleCard } from "../../components/puzzle-card";

describe("landing page", () => {
  it("identifies the printable worksheet product and its adult audience", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /printable math puzzles for curious minds/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /teachers, tutors, and grown-ups can make a fresh worksheet in a few clicks/i,
      ),
    ).toBeInTheDocument();
  });

  it("keeps the skip target focusable without adding it to the tab order", async () => {
    const user = userEvent.setup();
    render(<Home />);

    const skipLink = screen.getByRole("link", { name: "Skip to main content" });
    const main = screen.getByRole("main");
    const homeLink = screen.getByRole("link", {
      name: "Puzzle Worksheets home",
    });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");

    await user.tab();
    expect(skipLink).toHaveFocus();
    await user.tab();
    expect(homeLink).toHaveFocus();
  });

  it("uses semantic headings and links for all three puzzle choices", () => {
    render(<Home />);

    expect(
      screen.getByText("Three ways to stretch a brain"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Choose a puzzle" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Symbol Grid" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "KenKen" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Golf" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /make a symbol grid/i }),
    ).toHaveAttribute("href", "/symbol-grid");
    expect(
      screen.getByRole("link", { name: /make a kenken/i }),
    ).toHaveAttribute("href", "/kenken");
    expect(
      screen.getByRole("link", { name: /make a golf course/i }),
    ).toHaveAttribute("href", "/golf");
  });

  it("selects the compact Golf preview and green card accent", () => {
    const { container } = render(
      <PuzzleCard
        accent="green"
        description="Plot a route from tee to hole."
        href="/golf"
        linkLabel="Make a Golf course"
        puzzleType="golf"
        title="Golf"
      />,
    );

    expect(container.querySelector(".puzzle-card--green")).not.toBeNull();
    expect(container.querySelector(".golf-preview")).not.toBeNull();
    expect(
      container.querySelectorAll(".golf-preview__grid-dot").length,
    ).toBeGreaterThan(0);
    expect(container.querySelector(".golf-preview__tee")).not.toBeNull();
    expect(container.querySelector(".golf-preview__hole")).not.toBeNull();
    expect(container.querySelector(".golf-preview__terrain")).not.toBeNull();
    expect(container.querySelector(".golf-preview__slope")).not.toBeNull();
  });

  it("publishes validated product social metadata", () => {
    const metadata = metadataForOrigin(new URL("https://worksheets.example/"));

    expect(metadata.title).toBe(
      "Puzzle Worksheets | Printable Math Puzzles",
    );
    expect(metadata.description).toMatch(/teachers.*printable worksheets/i);
    expect(metadata.description).toMatch(/Symbol Grid.*KenKen.*Golf/i);

    const serializedMetadata = JSON.stringify(metadata);
    expect(serializedMetadata).toContain('"card":"summary_large_image"');
    expect(serializedMetadata).toContain('"url":"/og.png"');
    expect(serializedMetadata).toContain('"width":1730');
    expect(serializedMetadata).toContain('"height":909');
    expect(serializedMetadata).not.toMatch(
      /Starter Project|Your site is taking shape|codex-preview/i,
    );
  });
});
