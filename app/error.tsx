"use client";

import type { CSSProperties } from "react";
import { RotateCcw } from "lucide-react";

/** Shown when a page throws: one sentence and a retry, in the site's own frame. */
export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" tabIndex={-1} style={{ "--chapter": "var(--k-coral)" } as CSSProperties}>
      <header className="page-head" style={{ minHeight: "60svh" }}>
        <div className="wrap">
          <p className="kick">
            <span className="num">Error</span>
            <i aria-hidden="true" />
            Returned to sender
          </p>
          <h1 className="d2">
            Something went wrong <em className="g">on this page.</em>
          </h1>
          <p className="lede">Try it again; if it keeps happening, the home page still works.</p>
          <div className="cta">
            <button type="button" className="btn go" onClick={reset}>
              <RotateCcw aria-hidden="true" />
              Try again
            </button>
            <a className="btn" href="/">
              Home page
            </a>
          </div>
        </div>
      </header>
    </main>
  );
}
