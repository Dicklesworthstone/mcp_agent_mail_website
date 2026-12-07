import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { chapters } from "@/lib/content";

export const metadata: Metadata = {
  title: "Not found",
  robots: { index: false, follow: true },
};

/** A 404 that still points somewhere useful: home, and each chapter. */
export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} style={{ "--chapter": "var(--k-amber)" } as CSSProperties}>
      <header className="page-head" style={{ minHeight: "70svh" }}>
        <div className="wrap">
          <p className="kick">
            <span className="num">404</span>
            <i aria-hidden="true" />
            Undeliverable
          </p>
          <h1 className="d2">
            No mailbox <em className="g">at this address.</em>
          </h1>
          <p className="lede">
            The page you asked for isn&apos;t here. The whole tour starts on the home page, or jump straight to a
            chapter.
          </p>
          <div className="cta">
            <Link className="btn go" href="/" prefetch={false}>
              Back to the home page
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <ul className="cards" style={{ marginTop: "2.4rem" }}>
            {chapters.map((c) => (
              <li key={c.id} style={{ "--chapter": c.colour } as CSSProperties}>
                <a className="card" href={`/${c.id}`} style={{ display: "block" }}>
                  <p className="micro" style={{ color: "var(--chapter)" }}>
                    {c.label}
                  </p>
                  <h3 style={{ marginTop: "0.5rem" }}>{c.title}</h3>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </header>
    </main>
  );
}
