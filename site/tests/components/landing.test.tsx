// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

import { metadata } from "../../app/layout";
import Home from "../../app/page";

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

  it("uses semantic headings and links for both puzzle choices", () => {
    render(<Home />);

    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", "#main-content");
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
      screen.getByRole("link", { name: /make a symbol grid/i }),
    ).toHaveAttribute("href", "/symbol-grid");
    expect(
      screen.getByRole("link", { name: /make a kenken/i }),
    ).toHaveAttribute("href", "/kenken");
  });

  it("publishes product metadata without starter preview language", () => {
    expect(metadata.title).toBe(
      "Puzzle Worksheets | Printable Math Puzzles",
    );
    expect(metadata.description).toMatch(/teachers.*printable worksheets/i);

    const serializedMetadata = JSON.stringify(metadata);
    expect(serializedMetadata).not.toMatch(
      /Starter Project|Your site is taking shape|codex-preview/i,
    );
  });
});
