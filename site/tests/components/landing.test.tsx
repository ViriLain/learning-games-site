// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

import { metadataForOrigin } from "../../app/layout";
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

  it("uses semantic headings and links for both puzzle choices", () => {
    render(<Home />);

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

  it("publishes validated product social metadata", () => {
    const metadata = metadataForOrigin(new URL("https://worksheets.example/"));

    expect(metadata.title).toBe(
      "Puzzle Worksheets | Printable Math Puzzles",
    );
    expect(metadata.description).toMatch(/teachers.*printable worksheets/i);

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
