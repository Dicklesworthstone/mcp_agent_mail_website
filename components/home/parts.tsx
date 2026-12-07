import type { CSSProperties, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { chapters, type ChapterId } from "@/lib/content";

/** One chapter of the home page: its colour reaches every figure and control inside it. */
export function Chapter({ id, children }: { id: ChapterId; children: ReactNode }) {
  const c = chapters.find((x) => x.id === id)!;
  return (
    <section className="chapter" id={id} aria-labelledby={`${id}-title`} style={{ "--chapter": c.colour } as CSSProperties}>
      {children}
    </section>
  );
}

export interface Fact {
  value: ReactNode;
  label: ReactNode;
}

/** A chapter's opening: its number and name, a headline, one paragraph, and its numbers. */
export function Opener({
  id,
  title,
  lede,
  facts,
  art,
}: {
  id: ChapterId;
  title: ReactNode;
  lede: ReactNode;
  facts?: Fact[];
  art?: ReactNode;
}) {
  const n = chapters.findIndex((x) => x.id === id) + 1;
  const c = chapters[n - 1]!;
  return (
    <header className="opener">
      <div className="wrap">
        <div className={`opener-grid${art ? " with-art" : ""}`}>
          <div>
            <p className="kick">
              <span className="num">{String(n).padStart(2, "0")}</span>
              <i aria-hidden="true" />
              {c.label}
            </p>
            <h2 className="d2" id={`${id}-title`}>
              {title}
            </h2>
            <p className="lede">{lede}</p>
            {facts && (
              <ul className="opener-facts">
                {facts.map((f, i) => (
                  <li key={i}>
                    <b>{f.value}</b>
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {art}
        </div>
      </div>
    </header>
  );
}

/**
 * A section of a chapter: a small label, a title and a paragraph, then the thing itself. `split`
 * sets the words in a column that stays in view beside a tall figure.
 */
export function Section({
  id,
  eyebrow,
  title,
  kicker,
  points,
  more,
  split = false,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: ReactNode;
  kicker?: ReactNode;
  points?: ReactNode[];
  more?: { href: string; label: string };
  split?: boolean;
  children?: ReactNode;
}) {
  const head = (
    <div className="sec-head reveal">
      <p className="micro">{eyebrow}</p>
      <h3 className="d3">{title}</h3>
      {kicker && <p className="kicker">{kicker}</p>}
      {points && (
        <ul className="points">
          {points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      {more && (
        <a className="more" href={more.href}>
          {more.label}
          <ArrowRight aria-hidden="true" />
        </a>
      )}
    </div>
  );
  return (
    <div className="sec" id={id}>
      <div className="wrap">
        {split ? (
          <div className="split-grid">
            {head}
            <div className="sec-body">{children}</div>
          </div>
        ) : (
          <>
            {head}
            {children && <div className="sec-body">{children}</div>}
          </>
        )}
      </div>
    </div>
  );
}

/** A framed figure: a title, a tag saying what drives it, the picture, and one line of source. */
export function Figure({
  title,
  tag,
  live = false,
  foot,
  children,
  className = "",
  id,
}: {
  title: ReactNode;
  tag?: ReactNode;
  live?: boolean;
  foot?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <figure className={`fig reveal ${className}`} id={id}>
      <div className="fig-head">
        <p className="fig-title">{title}</p>
        {tag && <span className={`tagged${live ? " live" : ""}`}>{tag}</span>}
      </div>
      <div className="fig-body">{children}</div>
      {foot && <figcaption className="fig-foot">{foot}</figcaption>}
    </figure>
  );
}

/** Stands where a figure is still being drawn. */
export function Soon({ children }: { children: ReactNode }) {
  return <div className="soon">{children}</div>;
}
