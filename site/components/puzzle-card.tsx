import Link from "next/link";

type PuzzleCardProps = Readonly<{
  accent: "blue" | "coral";
  description: string;
  href: string;
  linkLabel: string;
  puzzleType: "kenken" | "symbol-grid";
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

export function PuzzleCard({
  accent,
  description,
  href,
  linkLabel,
  puzzleType,
  title,
}: PuzzleCardProps) {
  return (
    <article className={`puzzle-card puzzle-card--${accent}`}>
      <div className="puzzle-card__preview">
        {puzzleType === "symbol-grid" ? (
          <SymbolGridPreview />
        ) : (
          <KenKenPreview />
        )}
      </div>
      <div className="puzzle-card__copy">
        <p className="puzzle-card__label">
          {puzzleType === "symbol-grid" ? "Hidden values" : "Arithmetic cages"}
        </p>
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
