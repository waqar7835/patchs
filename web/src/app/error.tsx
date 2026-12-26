"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="narrow">
      <h1 className="pagehead__title pagehead__title--sm">Something went wrong</h1>
      <p className="pagehead__lead" style={{ marginBottom: 22 }}>This is on our side. Please try again in a moment.</p>
      <button type="button" className="btn btn--primary" onClick={reset}>Try again</button>
    </main>
  );
}
