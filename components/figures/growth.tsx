import type { CSSProperties, ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import { compact, facts, fmt, history } from "@/lib/facts";
import s from "./growth.module.css";

/*
 * Ten months on one time axis. The shapes are SVG stretched to the plot's width (strokes keep their
 * width), and every label is HTML placed by percentage, so text stays the same size from a phone to
 * a wide screen. The milestones are a radio group read by CSS: hover a mark, or focus the group and
 * step with the arrow keys; the full list sits under the chart for screen readers and phones.
 */

/**
 * The first commit, so the curves start where the repository did: 213eac77 on 2026-02-05.
 * Counted like history.json's month-end snapshots, in mcp_agent_mail_rust:
 * `git grep -c '' 213eac77 -- 'crates/*.rs'` → 15,237 lines;
 * `git grep -cE '^[[:space:]]*#\[test\]' 213eac77 -- 'crates/*.rs'` → 22 tests.
 */
const FIRST_COMMIT = { date: "2026-02-05", rev: "213eac77", rustLines: 15_237, tests: 22 };

const DAY = 86_400_000;
const T0 = Date.parse("2026-02-01T00:00:00Z");
const months = history.monthly;
const last = months[months.length - 1];
/** A snapshot is taken at the end of its day; the axis ends two days after the last one. */
const snapAt = (iso: string) => Date.parse(`${iso}T00:00:00Z`) + DAY;
const T1 = snapAt(last.snapshot.date) + DAY;
const tx = (t: number) => ((t - T0) / (T1 - T0)) * 1000;
const pct = (x1000: number) => (x1000 / 10).toFixed(3);

const fmtDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const fmtMonth = (ym: string, style: "short" | "long" = "short") =>
  new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });

interface Point {
  t: number;
  v: number;
  label: string;
}

/** The line and area of one series, in a 1000 × 100 box (y grows downward). */
function shapes(points: Point[], max: number) {
  const xy = points.map((p) => [tx(p.t), 100 - (p.v / max) * 100] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  const area = `${line} L${xy[xy.length - 1][0].toFixed(2)} 100 L${xy[0][0].toFixed(2)} 100 Z`;
  return { xy, line, area };
}

const linePoints: Point[] = [
  { t: Date.parse(`${FIRST_COMMIT.date}T12:00:00Z`), v: FIRST_COMMIT.rustLines, label: `${fmtDay(FIRST_COMMIT.date)}, first commit` },
  ...months.map((m) => ({ t: snapAt(m.snapshot.date), v: m.rustLines, label: fmtDay(m.snapshot.date) })),
];
const testPoints: Point[] = [
  { t: Date.parse(`${FIRST_COMMIT.date}T12:00:00Z`), v: FIRST_COMMIT.tests, label: `${fmtDay(FIRST_COMMIT.date)}, first commit` },
  ...months.map((m) => ({ t: snapAt(m.snapshot.date), v: m.tests, label: fmtDay(m.snapshot.date) })),
];

/** Month bands: [start, end) in time, the last one cut at the axis end. */
const bands = months.map((m) => {
  const start = Date.parse(`${m.month}-01T00:00:00Z`);
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { m, start, end: Math.min(next.getTime(), T1) };
});

const tagsTotal = months.reduce((n, m) => n + m.tags, 0);
const m0Year = months[0].month.slice(0, 4);

const milestones = [...history.milestones].sort((a, b) => a.date.localeCompare(b.date));

const at = (x: number, y?: number) =>
  ({ "--x": pct(x), ...(y === undefined ? {} : { "--y": y.toFixed(2) }) }) as CSSProperties;

function MonthGrid() {
  return (
    <>
      {bands.slice(1).map((b) => (
        <line key={b.m.month} x1={tx(b.start)} x2={tx(b.start)} y1={0} y2={100} className={s.grid} />
      ))}
    </>
  );
}

function Series({
  id,
  points,
  max,
  ticks,
  tickLabel,
  title,
  end,
  unit,
  tone,
}: {
  id: string;
  points: Point[];
  max: number;
  ticks: number[];
  tickLabel: (v: number) => string;
  title: ReactNode;
  end: string;
  unit: string;
  tone: "a" | "b";
}) {
  const { xy, line, area } = shapes(points, max);
  const yEnd = xy[xy.length - 1][1];
  return (
    <div className={`${s.panel} ${s[`h${id}`]}`} data-tone={tone}>
      <p className={s.ptitle}>{title}</p>
      <div className={s.ylab} aria-hidden="true">
        {ticks.map((t) => (
          <span key={t} className="num" style={{ "--y": (100 - (t / max) * 100).toFixed(2) } as CSSProperties}>
            {tickLabel(t)}
          </span>
        ))}
      </div>
      <div className={s.plot}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id={`growth-fill-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className={s.stopTop} />
              <stop offset="1" className={s.stopBottom} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <line key={t} x1={0} x2={1000} y1={100 - (t / max) * 100} y2={100 - (t / max) * 100} className={s.hgrid} />
          ))}
          <MonthGrid />
          <path d={area} fill={`url(#growth-fill-${id})`} className={s.area} />
          <path d={line} className={s.line} />
        </svg>
        {xy.map(([x, y], i) => (
          <i key={i} className={s.dot} style={at(x, y)} title={`${points[i].label}: ${fmt(points[i].v)} ${unit}`} />
        ))}
      </div>
      <p className={s.end} style={{ "--y": yEnd.toFixed(2) } as CSSProperties}>
        <b className="num">{end}</b>
        <span>{unit}</span>
      </p>
    </div>
  );
}

function Tools() {
  // MCP tools at each month's end, held across that month.
  const steps = bands.map((b) => ({ x0: tx(Math.max(b.start, Date.parse(`${FIRST_COMMIT.date}T12:00:00Z`))), x1: tx(b.end), v: b.m.tools }));
  // Headroom above the top step leaves its value label inside the panel.
  const lo = 30;
  const hi = 56;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const d = steps.map((st, i) => `${i ? "L" : "M"}${st.x0.toFixed(2)} ${y(st.v).toFixed(2)} L${st.x1.toFixed(2)} ${y(st.v).toFixed(2)}`).join(" ");
  const changes = steps.filter((st, i) => i === 0 || st.v !== steps[i - 1].v);
  return (
    <div className={`${s.panel} ${s.hC}`} data-tone="a">
      <p className={s.ptitle}>MCP tools at each month&apos;s end</p>
      <div className={s.ylab} aria-hidden="true" />
      <div className={s.plot}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <MonthGrid />
          <path d={d} className={s.step} />
        </svg>
        {changes.map((st) => (
          <span key={st.x0} className={`${s.stepLabel} num`} style={at(st.x0, y(st.v))} aria-hidden="true">
            {st.v}
          </span>
        ))}
      </div>
      <p className={s.end} style={{ "--y": y(last.tools).toFixed(2) } as CSSProperties}>
        <b className="num">{last.tools}</b>
        <span>tools</span>
      </p>
    </div>
  );
}

function Tags() {
  const max = 36;
  return (
    <div className={`${s.panel} ${s.hD}`} data-tone="b">
      <p className={s.ptitle}>Tagged versions per month</p>
      <div className={s.ylab} aria-hidden="true" />
      <div className={s.plot}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <MonthGrid />
          {bands
            .filter((b) => b.m.tags > 0)
            .map((b) => {
              const x0 = tx(b.start);
              const w = tx(b.end) - x0;
              const h = (b.m.tags / max) * 100;
              return <rect key={b.m.month} x={x0 + w * 0.2} width={w * 0.6} y={100 - h} height={h} className={s.tagBar} />;
            })}
        </svg>
        {bands
          .filter((b) => b.m.tags > 0)
          .map((b) => (
            <span
              key={b.m.month}
              className={`${s.tagLabel} num`}
              style={at((tx(b.start) + tx(b.end)) / 2, 100 - (b.m.tags / max) * 100)}
              aria-hidden="true"
            >
              {b.m.tags}
            </span>
          ))}
      </div>
      <p className={s.end} style={{ "--y": "50" } as CSSProperties}>
        <b className="num">{tagsTotal}</b>
        <span>in 2026</span>
      </p>
    </div>
  );
}

/** The year in the repository: code, tests and tools by month, with the milestones that shaped it. */
export default function GrowthFigure() {
  return (
    <Figure
      title="Ten months of Agent Mail in Rust"
      tag="git history"
      foot={
        <>
          From mcp_agent_mail_rust at {facts.rustHead.sha.slice(0, 8)}: lines are every line of the tracked{" "}
          <code className={s.path}>crates/**/*.rs</code> files and tests are <code className={s.path}>#[test]</code>{" "}
          functions, both at each month&apos;s last commit (the first point is the first commit, {FIRST_COMMIT.rev});
          tools from <code className={s.path}>TOOL_CLUSTER_MAP</code>; versions from git tags.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.chart}>
          <Series
            id="A"
            points={linePoints}
            max={1_500_000}
            ticks={[0, 500_000, 1_000_000, 1_500_000]}
            tickLabel={(v) => (v ? compact(v) : "0")}
            title={
              <>
                Lines in <code>.rs</code> files, tests included
              </>
            }
            end={compact(last.rustLines)}
            unit="lines"
            tone="a"
          />
          <Series
            id="B"
            points={testPoints}
            max={25_000}
            ticks={[0, 10_000, 20_000]}
            tickLabel={(v) => (v ? compact(v) : "0")}
            title={
              <>
                <code>#[test]</code> functions
              </>
            }
            end={fmt(last.tests)}
            unit="tests"
            tone="b"
          />
          <Tools />
          <Tags />
          <div className={s.months} aria-hidden="true">
            {bands.map((b, i) => (
              <span key={b.m.month} style={at(tx(b.start))}>
                {fmtMonth(b.m.month)}
                {i === 0 && <small> {m0Year}</small>}
              </span>
            ))}
          </div>
          <div className={s.ms} role="radiogroup" aria-label="Milestones: hover a mark, or use the arrow keys">
            <p className={s.msTitle} aria-hidden="true">
              Milestones <span>hover a mark or use ← →</span>
            </p>
            {milestones.map((m, i) => (
              <MilestoneMark key={m.date + m.title} m={m} i={i} />
            ))}
          </div>
        </div>
        <table className="sr">
          <caption>Agent Mail in Rust by month, at each month&apos;s last commit</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Lines of Rust</th>
              <th scope="col">Tests</th>
              <th scope="col">MCP tools</th>
              <th scope="col">Tagged versions</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row">
                  {fmtMonth(m.month, "long")} {m.month.slice(0, 4)}
                  {m.snapshot.partial ? ` (to ${fmtDay(m.snapshot.date)})` : ""}
                </th>
                <td>{fmt(m.rustLines)}</td>
                <td>{fmt(m.tests)}</td>
                <td>{m.tools}</td>
                <td>{m.tags}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className={`deep ${s.list}`}>
          <summary>All {milestones.length} milestones, in order</summary>
          <ol className="deep-body">
            {milestones.map((m) => (
              <li key={m.date + m.title}>
                <p>
                  <time dateTime={m.date} className="num">
                    {fmtDay(m.date)}
                  </time>
                  <b>{m.title}</b>
                </p>
                <p>{m.detail}</p>
              </li>
            ))}
          </ol>
        </details>
      </div>
    </Figure>
  );
}

function MilestoneMark({ m, i }: { m: (typeof milestones)[number]; i: number }) {
  const id = `growth-ms-${i}`;
  const x = tx(Date.parse(`${m.date}T12:00:00Z`));
  return (
    <>
      <input className="sr" type="radio" name="growth-ms" id={id} defaultChecked={i === 0} aria-describedby={`${id}-card`} />
      <label htmlFor={id} className={s.mark} style={at(x)}>
        <span className="sr">
          {fmtDay(m.date)}: {m.title}
        </span>
      </label>
      <div className={s.card} id={`${id}-card`}>
        <p className={s.cardHead}>
          <time dateTime={m.date} className="num">
            {fmtDay(m.date)}
          </time>
          <b>{m.title}</b>
          <span className="num" aria-hidden="true">
            {i + 1} / {milestones.length}
          </span>
        </p>
        <p className={s.cardBody}>{m.detail}</p>
        <p className={s.cardEvidence}>{m.evidence.replace(/, (closed|in_progress|open)\)$/, ")")}</p>
      </div>
    </>
  );
}
