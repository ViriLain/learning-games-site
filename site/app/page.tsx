import { PuzzleCard } from "../components/puzzle-card";
import { SiteHeader } from "../components/site-header";

export default function Home() {
  return (
    <div className="site-shell">
      <SiteHeader />

      <main id="main-content" className="landing-main" tabIndex={-1}>
        <section className="hero" aria-labelledby="page-title">
          <div className="hero__copy">
            <p className="eyebrow">Fresh puzzles. Zero prep.</p>
            <h1 id="page-title">
              Printable math puzzles <span>for curious minds.</span>
            </h1>
            <p className="hero__lede">
              Teachers, tutors, and grown-ups can make a fresh worksheet in a
              few clicks—then print it and let the puzzling begin.
            </p>
          </div>

          <aside className="hero-note" aria-label="How it works">
            <p className="hero-note__title">Today&apos;s lesson plan</p>
            <ol>
              <li>Pick a puzzle</li>
              <li>Choose the challenge</li>
              <li>Print &amp; play</li>
            </ol>
          </aside>
        </section>

        <section className="puzzle-picker" aria-labelledby="puzzle-picker-title">
          <div className="section-heading">
            <p className="section-heading__kicker">Three ways to stretch a brain</p>
            <h2 id="puzzle-picker-title">Choose a puzzle</h2>
            <p>Every worksheet is generated fresh, so repeat visits stay interesting.</p>
          </div>

          <div className="puzzle-grid">
            <PuzzleCard
              accent="coral"
              description="Crack the value of each symbol using the row and column totals. It’s algebra in a sneaky disguise."
              href="/symbol-grid"
              linkLabel="Make a Symbol Grid"
              puzzleType="symbol-grid"
              title="Symbol Grid"
            />
            <PuzzleCard
              accent="blue"
              description="Fill the grid with numbers while arithmetic cages supply the clues. Logic, number sense, and satisfying little victories."
              href="/kenken"
              linkLabel="Make a KenKen"
              puzzleType="kenken"
              title="KenKen"
            />
            <PuzzleCard
              accent="green"
              description="Plot a route from tee to hole across terrain, trees, and broad connected slope regions. One seeded course, two ways to play."
              href="/golf"
              linkLabel="Make a Golf course"
              puzzleType="golf"
              title="Golf"
            />
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <p>Made for pencils, printers, and productive head-scratching.</p>
      </footer>
    </div>
  );
}
