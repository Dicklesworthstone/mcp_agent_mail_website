import type { ReactNode } from "react";

/**
 * A framed figure: a title, a tag saying what drives it, the picture, and one line of source.
 * Kept apart from parts.tsx, which reads lib/content.ts, so a client figure that imports this frame
 * doesn't carry the site's copy and facts into the browser.
 */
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
