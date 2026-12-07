"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { chapterLook, jobs } from "./jobs-data";
import s from "./jobs.module.css";

/**
 * Eight problems a swarm runs into, each as two short flows: how it goes today and how it goes with
 * Agent Mail, with a link to the chapter that shows the machinery. A tab list on the left picks one.
 */
export default function Jobs() {
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const job = jobs[at]!;
  const ch = chapterLook[job.chapter]!;
  const go = (i: number, focus = false) => {
    const n = (i + jobs.length) % jobs.length;
    setAt(n);
    if (focus) tabs.current[n]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) {
      e.preventDefault();
      go(at + step, true);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      go(e.key === "Home" ? 0 : jobs.length - 1, true);
    }
  };
  return (
    <section className={s.jobs} id="jobs" aria-labelledby="jobs-title">
      <div className="wrap">
        <div className={`${s.head} reveal`}>
          <p className="micro">What changes for you</p>
          <h2 className="d3" id="jobs-title">
            Eight jobs it takes <em className="g">off your plate.</em>
          </h2>
          <p className="kicker">
            The problems every multi-agent setup hits, how they go today, and what Agent Mail does about each one.
          </p>
        </div>
        <div className={`${s.board} reveal`} style={{ "--job": ch.colour } as CSSProperties}>
          <div className={s.list} role="tablist" aria-label="Jobs" aria-orientation="vertical" onKeyDown={onKey}>
            {jobs.map((j, i) => (
              <button
                key={j.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`job-tab-${j.id}`}
                aria-selected={i === at}
                aria-controls="job-panel"
                tabIndex={i === at ? 0 : -1}
                className={s.tab}
                onClick={() => go(i)}
              >
                <span className={s.n}>{String(i + 1).padStart(2, "0")}</span>
                {j.label}
              </button>
            ))}
          </div>
          <div className={s.panel} role="tabpanel" id="job-panel" aria-labelledby={`job-tab-${job.id}`}>
            <h3 className={s.title} key={job.id}>
              {job.title}
            </h3>
            <div className={s.flows}>
              <div className={`${s.flow} ${s.today}`}>
                <p className={s.which}>Today</p>
                <ol className={s.steps}>
                  {job.today.map((t) => (
                    <li key={t}>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
                <p className={s.note}>{job.todayNote}</p>
              </div>
              <div className={`${s.flow} ${s.with}`}>
                <p className={s.which}>With Agent Mail</p>
                <ol className={s.steps}>
                  {job.withMail.map((t) => (
                    <li key={t}>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
                <p className={s.note}>{job.withNote}</p>
              </div>
            </div>
            <div className={s.foot}>
              <a className={s.more} href={`#${job.chapter}`} data-chapter-link={job.chapter}>
                {job.more}
                <span className={s.where}>in {ch.label}</span>
                <ArrowRight aria-hidden="true" />
              </a>
              <div className={s.pager}>
                <button type="button" onClick={() => go(at - 1)} aria-label="Previous job">
                  <ArrowLeft aria-hidden="true" />
                </button>
                <span aria-hidden="true">
                  {at + 1} of {jobs.length}
                </span>
                <button type="button" onClick={() => go(at + 1)} aria-label="Next job">
                  <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
