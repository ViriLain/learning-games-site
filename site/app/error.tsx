"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="error-page">
      <section className="error-card" aria-labelledby="error-title">
        <p className="eyebrow">Whoops—broken pencil moment.</p>
        <h1 id="error-title">This worksheet got a little crumpled.</h1>
        <p>Try again and we&apos;ll make a fresh copy.</p>
        <button className="button-link" type="button" onClick={reset}>
          Try again
        </button>
      </section>
    </main>
  );
}
