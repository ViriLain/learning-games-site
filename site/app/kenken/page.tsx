import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "../../components/site-header";
import { KenKenScreen } from "./kenken-screen";

export const metadata: Metadata = {
  title: "KenKen Worksheet Generator | Puzzle Worksheets",
  description:
    "Generate fresh KenKen puzzles for printable classroom worksheets and answer keys.",
};

export default function KenKenPage() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main id="main-content" className="generator-main" tabIndex={-1}>
        <Link className="back-link" href="/">
          <span aria-hidden="true">←</span> All puzzle types
        </Link>
        <KenKenScreen />
      </main>
      <footer className="site-footer generator-footer">
        <p>Made for pencils, printers, and productive head-scratching.</p>
      </footer>
    </div>
  );
}
