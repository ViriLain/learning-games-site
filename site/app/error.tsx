"use client";

import { useEffect, useRef } from "react";

export default function ErrorPage({
  error,
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    console.error(error);
    headingRef.current?.focus();
  }, [error]);

  return (
    <main className="error-page">
      <section
        className="error-card"
        aria-labelledby="error-title"
        role="alert"
      >
        <p className="eyebrow">Whoops—broken pencil moment.</p>
        <h1 id="error-title" ref={headingRef} tabIndex={-1}>
          This worksheet got a little crumpled.
        </h1>
        <p>Try again and we&apos;ll make a fresh copy.</p>
        <button className="button-link" type="button" onClick={reset}>
          Try again
        </button>
      </section>
    </main>
  );
}
