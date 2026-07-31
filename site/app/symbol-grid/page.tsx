import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "../../components/site-header";
import { SymbolGridScreen } from "./symbol-grid-screen";

export const metadata: Metadata = {
  title: "Symbol Grid Worksheet Generator | Puzzle Worksheets",
  description:
    "Generate fresh Symbol Grid puzzles for printable classroom worksheets and answer keys.",
};

export default function SymbolGridPage() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main id="main-content" className="generator-main" tabIndex={-1}>
        <Link className="back-link" href="/">
          <span aria-hidden="true">←</span> All puzzle types
        </Link>
        <SymbolGridScreen />
      </main>
      <footer className="site-footer generator-footer">
        <p>Made for pencils, printers, and productive head-scratching.</p>
      </footer>
    </div>
  );
}
