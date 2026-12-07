"use client";

import { forwardRef, type CSSProperties, type ReactNode } from "react";
import { engineManifest } from "@/lib/engine/client";
import s from "./tile.module.css";

export interface TileStat {
  label: ReactNode;
  value: ReactNode;
  /** Draws the value in the tile's colour. */
  hot?: boolean;
}

/**
 * One card of the live lab: what it shows, the picture, its controls and three numbers, and the
 * product files whose code produced them. `ms` is the engine's own time for the reply on screen.
 */
export const LiveTile = forwardRef<HTMLElement, {
  area: string;
  colour: string;
  title: ReactNode;
  blurb: ReactNode;
  sources: string[];
  /** The engine's run time for the reply on screen, or null before the first reply. */
  ms?: number | null;
  /** A sentence to show in place of the picture when the engine could not answer. */
  error?: string | null;
  busy?: boolean;
  controls?: ReactNode;
  stats?: TileStat[];
  children: ReactNode;
  className?: string;
  id?: string;
}>(function LiveTile({ area, colour, title, blurb, sources, ms, error, busy, controls, stats, children, className, id }, ref) {
  return (
    <article
      ref={ref}
      id={id}
      className={`${s.tile} reveal ${className ?? ""}`}
      style={{ "--tile": colour } as CSSProperties}
      aria-busy={busy || undefined}
    >
      <header className={s.head}>
        <p className={s.area}>
          <i aria-hidden="true" />
          {area}
        </p>
        <h3 className={s.title}>{title}</h3>
        <p className={s.blurb}>{blurb}</p>
      </header>
      <div className={s.stage}>
        {children}
        {error ? (
          <p className={s.error} role="status">
            {error}
          </p>
        ) : (
          <p className={s.badge} aria-live="off">
            <i aria-hidden="true" className={busy ? s.pulse : undefined} />
            Agent Mail&apos;s Rust
            {typeof ms === "number" && <span>{formatMs(ms)}</span>}
          </p>
        )}
      </div>
      {controls && <div className={s.controls}>{controls}</div>}
      {stats && (
        <dl className={s.stats}>
          {stats.map((st, i) => (
            <div key={i}>
              <dt>{st.label}</dt>
              <dd className={st.hot ? s.hot : undefined}>{st.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <footer className={s.foot}>
        <span className={s.files}>
          {sources.map((f) => (
            <code key={f}>{f}</code>
          ))}
        </span>
        <span className={s.commit}>@{engineManifest.rustCommit.slice(0, 7)}</span>
      </footer>
    </article>
  );
});

/**
 * Engine time, at a precision that reads at a glance. A worker's clock may tick in steps of 0.1 ms,
 * so a call shorter than one step reads as under it rather than as zero.
 */
export function formatMs(ms: number): string {
  if (ms < 0.1) return "<0.1 ms";
  if (ms < 1) return `${Math.round(ms * 1000)} µs`;
  if (ms < 100) return `${ms.toFixed(1)} ms`;
  return `${Math.round(ms)} ms`;
}
