import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "../../components/site-header";
import { GolfScreen } from "./golf-screen";

export const metadata: Metadata = {
  title: "Golf Puzzle Generator | Puzzle Worksheets",
  description:
    "Generate seeded Golf puzzles for printable Dice Golf and Speed Golf courses.",
};

export default function GolfPage() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <main id="main-content" className="generator-main" tabIndex={-1}>
        <Link className="back-link" href="/">
          <span aria-hidden="true">←</span> All puzzle types
        </Link>
        <GolfScreen />
      </main>
      <footer className="site-footer generator-footer">
        <p>Made for pencils, printers, and productive head-scratching.</p>
      </footer>
    </div>
  );
}
