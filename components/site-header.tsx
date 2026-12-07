import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Menu } from "lucide-react";
import { chapters, navItems, siteConfig } from "@/lib/content";

/**
 * The mark: an envelope whose flap is drawn in the chapters' spectrum, with an unread dot. The
 * same drawing heads the footer, the icon and the share cards.
 */
export function Mark({ id = "mark" }: { id?: string }) {
  return (
    <span className="mark" aria-hidden="true">
      <svg viewBox="0 0 32 32">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#6ea8fe" />
            <stop offset="0.5" stopColor="#3ccbe6" />
            <stop offset="1" stopColor="#f8c24a" />
          </linearGradient>
        </defs>
        <rect x="3" y="8" width="24" height="18" rx="3.5" fill="none" stroke="#fff" strokeWidth="2.2" />
        <path
          d="M4.5 10.2 15 18.4l10.5-8.2"
          fill="none"
          stroke={`url(#${id}-g)`}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="27" cy="7.5" r="4.2" fill="#ffa14a" stroke="#05080d" strokeWidth="2" />
      </svg>
    </span>
  );
}

/**
 * Fixed across the top of every page. The chapter links point into the home page from anywhere, as
 * plain anchors (client-shell.tsx turns them into in-page links on a page that holds the tour, marks
 * the chapter in view and fades the header's ground in once the page scrolls). Page links don't
 * prefetch, so a page never fetches the home page's code before the reader asks for it.
 */
export default function SiteHeader() {
  return (
    <header className="top">
      <div className="bar">
        <Link href="/" prefetch={false} className="brand" aria-label={`${siteConfig.name}, home`}>
          <Mark />
          <span>Agent Mail</span>
          <small>MCP</small>
        </Link>
        <nav className="chapters" aria-label="Chapters">
          {chapters.map((c) => (
            <a
              key={c.id}
              href={`/#${c.id}`}
              data-chapter={c.id}
              data-chapter-link={c.id}
              style={{ "--chapter": c.colour } as CSSProperties}
            >
              <span className="joint" aria-hidden="true" />
              {c.label}
            </a>
          ))}
        </nav>
        <div className="tools">
          <Link className="btn sm ghost docs" href="/spec-explorer" prefetch={false}>
            <BookOpen aria-hidden="true" />
            Docs
          </Link>
          <a className="btn sm go" href={siteConfig.github}>
            GitHub
            <ArrowUpRight aria-hidden="true" />
          </a>
          <details className="menu">
            <summary aria-label="Menu">
              <Menu aria-hidden="true" />
            </summary>
            <nav aria-label="Menu">
              {chapters.map((c) => (
                <a
                  key={c.id}
                  href={`/#${c.id}`}
                  data-chapter-link={c.id}
                  style={{ "--chapter": c.colour } as CSSProperties}
                >
                  <span className="joint" aria-hidden="true" />
                  {c.label}
                </a>
              ))}
              {navItems
                .filter((n) => n.href !== "/")
                .map((n) => (
                  <a key={n.href} href={n.href}>
                    {n.label}
                  </a>
                ))}
              <a className="btn go" href={siteConfig.github}>
                GitHub
                <ArrowUpRight aria-hidden="true" />
              </a>
            </nav>
          </details>
        </div>
      </div>
      <span className="progress" aria-hidden="true">
        <i />
      </span>
    </header>
  );
}
