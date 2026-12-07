import type { CSSProperties, ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import { fmt, perf } from "@/lib/facts";
import s from "./latency-table.module.css";

/*
 * One log axis from 1 µs to 1 s for every hot path: tool handlers, the search index, the server's
 * cold start and the console's frames. A server component; the only motion is the marks settling
 * in once the figure is in view.
 */
const LO_US = 1;
const DECADES = 6;
const at = (us: number) => Math.log10(us / LO_US) / DECADES;
const TICKS = [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000];

type Stat = "median" | "p50" | "p95" | "p99";
interface Mark {
  stat: Stat;
  us: number;
}
interface Row {
  label: ReactNode;
  marks: Mark[];
  value: ReactNode;
  /** Extra points drawn as ticks on the row (the console's screens). */
  strip?: { name: string; us: number }[];
}
interface Group {
  title: string;
  context: string;
  stats: string;
  rows: Row[];
}

function duration(us: number): string {
  if (us >= 1_000_000) return `${Number((us / 1_000_000).toPrecision(3))} s`;
  if (us >= 1000) return `${Number((us / 1000).toPrecision(3))} ms`;
  return `${Number(us.toPrecision(3))} µs`;
}

/** Several values in one unit: "382 · 531 · 706 µs", or each with its own unit when they differ. */
function series(us: number[]): string {
  const parts = us.map(duration);
  const units = parts.map((p) => p.split(" ")[1]);
  if (units.every((u) => u === units[0])) return `${parts.map((p) => p.split(" ")[0]).join(" · ")} ${units[0]}`;
  return parts.join(" · ");
}

const month = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

const tm = perf.toolMedians;
const sl = perf.searchLexical;
const cs = perf.coldStart;
const tr = perf.tuiRender;

const groups: Group[] = [
  {
    title: "MCP tool handlers",
    context: `Criterion medians, ${month(tm.date)}`,
    stats: "median",
    // search_messages measured the retired FTS5 path in this baseline; Search V3 has its own rows below.
    rows: tm.rows
      .filter((r) => r.tool !== "search_messages")
      .sort((a, b) => a.medianUs - b.medianUs)
      .map((r) => ({
        label: <code className={s.tool}>{r.tool}</code>,
        marks: [{ stat: "median", us: r.medianUs }],
        value: duration(r.medianUs),
      })),
  },
  {
    title: "Search V3, lexical",
    context: `One query, top 20 hits · ${sl.date}`,
    stats: "p50 · p95 · p99",
    rows: sl.rows.map((r) => ({
      label: `${fmt(r.messages)} messages`,
      marks: [
        { stat: "p50", us: r.p50Us },
        { stat: "p95", us: r.p95Us },
        { stat: "p99", us: r.p99Us },
      ],
      value: series([r.p50Us, r.p95Us, r.p99Us]),
    })),
  },
  {
    title: "Server start",
    context: `am serve-http, ${cs.startup.samples} cold starts · ${cs.date}`,
    stats: "p95 · peak memory",
    rows: [
      {
        label: "Cold start",
        marks: [{ stat: "p95", us: cs.startup.p95Ms * 1000 }],
        value: (
          <>
            {duration(cs.startup.p95Ms * 1000)} · {cs.peakRss.display}
          </>
        ),
      },
    ],
  },
  {
    title: "Console frames",
    context: `Headless 120×40, no terminal I/O · ${tr.date}`,
    stats: "p50 · p95",
    rows: [
      ...tr.fullApp.map((r) => ({
        label: r.surface.replace(/\s*\(120×40\)/, ""),
        marks: [
          { stat: "p50" as const, us: r.p50Us },
          { stat: "p95" as const, us: r.p95Us },
        ],
        value: series([r.p50Us, r.p95Us]),
      })),
      {
        label: `Each of ${tr.perScreen.length} screens`,
        marks: [],
        strip: tr.perScreen.map((x) => ({ name: x.surface, us: x.p95Us })),
        value: (() => {
          const p95 = tr.perScreen.map((x) => x.p95Us);
          return `${Math.min(...p95)}–${duration(Math.max(...p95))} p95`;
        })(),
      },
    ],
  },
];

const x = (us: number) => ({ "--x": at(us).toFixed(4) }) as CSSProperties;

function Plot({ row }: { row: Row }) {
  const xs = row.marks.map((m) => m.us);
  return (
    <div className={s.plot} aria-hidden="true">
      {xs.length > 1 && (
        <i
          className={s.range}
          style={
            {
              "--x": at(Math.min(...xs)).toFixed(4),
              "--w": (at(Math.max(...xs)) - at(Math.min(...xs))).toFixed(4),
            } as CSSProperties
          }
        />
      )}
      {row.strip?.map((p) => <i key={p.name} className={s.tick} style={x(p.us)} title={`${p.name}: ${duration(p.us)} p95`} />)}
      {row.marks.map((m) => (
        <i key={m.stat} className={`${s.mark} ${s[m.stat]}`} style={x(m.us)} />
      ))}
    </div>
  );
}

/** Medians and tails for the hot calls, the search index and the console's render. */
export default function LatencyTable() {
  return (
    <Figure
      title="Hot paths, measured"
      tag="Criterion · CI baselines"
      foot={
        <>
          Tool medians from Criterion in <code className={s.path}>{tm.source}</code>; search and console frames from{" "}
          <code className={s.path}>benches/BUDGETS.md</code>; cold start and memory from{" "}
          <code className={s.path}>{cs.startup.source.replace(/:\d+$/, "")}</code>, in mcp_agent_mail_rust.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.legend} aria-hidden="true">
          <span>
            <i className={`${s.mark} ${s.p50}`} />
            median or p50
          </span>
          <span>
            <i className={`${s.mark} ${s.p95}`} />
            p95
          </span>
          <span>
            <i className={`${s.mark} ${s.p99}`} />
            p99
          </span>
          <span>
            <i className={s.tick} />a screen, p95
          </span>
        </div>
        <div className={`${s.row} ${s.zones}`} aria-hidden="true">
          <span />
          <p className={s.zoneBar}>
            <span>microseconds</span>
            <span>milliseconds</span>
          </p>
          <span />
        </div>
        {groups.map((g) => (
          <section key={g.title} className={s.group} aria-label={`${g.title}, ${g.context}`}>
            <div className={s.head}>
              <p className={s.title}>
                {g.title}
                <span>
                  {g.context.split(" · ").map((part, i, all) => (
                    <span key={i} className={s.part}>
                      {part}
                      {i < all.length - 1 ? " · " : ""}
                    </span>
                  ))}
                </span>
              </p>
              <p className={s.stats}>{g.stats}</p>
            </div>
            <ul>
              {g.rows.map((r, i) => (
                <li key={i} className={s.row}>
                  <p className={s.label}>{r.label}</p>
                  <Plot row={r} />
                  <p className={`${s.value} num`}>{r.value}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <ul className="sr">
          {tr.perScreen.map((p) => (
            <li key={p.surface}>
              {p.surface} screen: {duration(p.p95Us)} p95
            </li>
          ))}
        </ul>
        <div className={`${s.row} ${s.axis}`} aria-hidden="true">
          <p className={s.axisName}>log scale</p>
          <div className={s.ticks}>
            {TICKS.map((t) => (
              <span key={t} className="num" style={x(t)}>
                {duration(t)}
              </span>
            ))}
          </div>
          <span />
        </div>
      </div>
    </Figure>
  );
}
