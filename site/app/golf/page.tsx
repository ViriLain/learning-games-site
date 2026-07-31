import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "../../components/site-header";
import { GolfScreen } from "./golf-screen";

const golfTitle = "Golf Puzzle Generator | Puzzle Worksheets";
const golfDescription =
  "Generate seeded printable Golf puzzles with broad slope regions for Dice Golf and Speed Golf.";
const golfSocialImage = {
  url: "/og-golf-topology.jpg",
  width: 1200,
  height: 800,
  alt: "An illustrated printable golf grid with broad connected slope regions",
};

export const metadata: Metadata = {
  title: golfTitle,
  description: golfDescription,
  openGraph: {
    title: golfTitle,
    description: golfDescription,
    images: [golfSocialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: golfTitle,
    description: golfDescription,
    images: [golfSocialImage],
  },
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
