import Link from "next/link";

export function SiteHeader() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to puzzle choices
      </a>
      <div className="site-header-band">
        <header className="site-header">
          <Link className="wordmark" href="/" aria-label="Puzzle Worksheets home">
            <span className="wordmark__mark" aria-hidden="true">
              2+2
            </span>
            <span>
              <strong>Puzzle</strong>
              <span>Worksheets</span>
            </span>
          </Link>
          <p className="site-header__note">
            Made for grown-ups. Printed for puzzlers.
          </p>
        </header>
      </div>
    </>
  );
}
