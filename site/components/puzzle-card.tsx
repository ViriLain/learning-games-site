import Link from "next/link";
import type { ReactElement } from "react";

type PuzzleType = "golf" | "kenken" | "symbol-grid";

type PuzzleCardProps = Readonly<{
  accent: "blue" | "coral" | "green";
  description: string;
  href: string;
  linkLabel: string;
  puzzleType: PuzzleType;
  title: string;
}>;

function SymbolGridPreview() {
  const symbols = ["★", "◆", "●", "◆", "●", "★", "●", "★", "◆"];

  return (
    <div className="mini-grid mini-grid--symbols" aria-hidden="true">
      {symbols.map((symbol, index) => (
        <span key={`${symbol}-${index}`}>{symbol}</span>
      ))}
      <b className="mini-grid__sum mini-grid__sum--row">= 18</b>
      <b className="mini-grid__sum mini-grid__sum--column">= 15</b>
    </div>
  );
}

function KenKenPreview() {
  const cells = ["6×", "", "3−", "", "2÷", "", "9+", "", ""];

  return (
    <div className="mini-grid mini-grid--kenken" aria-hidden="true">
      {cells.map((label, index) => (
        <span key={`${label}-${index}`}>{label}</span>
      ))}
    </div>
  );
}

function GolfPreview() {
  const gridDots = Array.from({ length: 30 }, (_, index) => ({
    x: 18 + (index % 6) * 24,
    y: 20 + Math.floor(index / 6) * 24,
  }));

  return (
    <svg
      aria-hidden="true"
      className="golf-preview"
      viewBox="0 0 156 136"
    >
      <path
        className="golf-preview__terrain golf-preview__terrain--fairway"
        d="M8 111C29 91 38 96 54 80C72 61 76 48 98 41C116 35 126 22 148 10L148 51C130 63 120 68 106 78C88 90 79 108 60 118C42 128 25 126 8 130Z"
      />
      <path
        className="golf-preview__terrain golf-preview__terrain--water"
        d="M8 48C24 36 39 36 52 48C41 61 26 66 8 62Z"
      />
      <path
        className="golf-preview__terrain golf-preview__terrain--sand"
        d="M106 91C119 83 135 85 148 96L148 120C131 126 115 117 106 106Z"
      />
      {gridDots.map(({ x, y }) => (
        <circle
          className="golf-preview__grid-dot"
          cx={x}
          cy={y}
          key={`${x}-${y}`}
          r="2"
        />
      ))}
      <circle className="golf-preview__tee" cx="18" cy="116" r="7" />
      <circle className="golf-preview__hole" cx="138" cy="20" r="7" />
      <path
        className="golf-preview__slope"
        d="M71 78L78 66L85 78Z"
      />
    </svg>
  );
}

const puzzlePreviews: Record<PuzzleType, () => ReactElement> = {
  golf: GolfPreview,
  kenken: KenKenPreview,
  "symbol-grid": SymbolGridPreview,
};

const puzzleLabels: Record<PuzzleType, string> = {
  golf: "Tee-to-hole routes",
  kenken: "Arithmetic cages",
  "symbol-grid": "Hidden values",
};

export function PuzzleCard({
  accent,
  description,
  href,
  linkLabel,
  puzzleType,
  title,
}: PuzzleCardProps) {
  const Preview = puzzlePreviews[puzzleType];

  return (
    <article className={`puzzle-card puzzle-card--${accent}`}>
      <div className="puzzle-card__preview">
        <Preview />
      </div>
      <div className="puzzle-card__copy">
        <p className="puzzle-card__label">{puzzleLabels[puzzleType]}</p>
        <h3>{title}</h3>
        <p>{description}</p>
        <Link className="button-link" href={href}>
          {linkLabel}
          <span aria-hidden="true"> →</span>
        </Link>
      </div>
    </article>
  );
}
