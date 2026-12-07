import type { CSSProperties, ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import { perf } from "@/lib/facts";
import s from "./perf-wins.module.css";

/*
 * One log-scale time axis for every pair, from 1 ms to 20 s: decades are evenly spaced, so the gap
 * between a "before" bar and its "after" bar is the speed-up itself. The p50/p95 switch is a pair
 * of radio inputs read by CSS (:has), so the figure stays a server component with no client code.
 */
const LO_MS = 1;
const HI_MS = 20_000;
const DECADES = Math.log10(HI_MS / LO_MS);
const at = (ms: number) => Math.log10(ms / LO_MS) / DECADES;
const TICKS = [1, 10, 100, 1000, 10_000];

type Stat = "p50" | "p95";
interface Pair {
  before: number;
  after: number;
}
interface Row {
  label: string;
  /** Milliseconds before and after, per percentile, or one pair that holds for both. */
  values: Record<Stat, Pair>;
  verb: string;
}
interface Group {
  title: ReactNode;
  context: ReactNode;
  rows: Row[];
}

function duration(ms: number): string {
  if (ms >= 1000) return `${Number((ms / 1000).toPrecision(3))} s`;
  if (ms >= 1) return `${Number(ms.toPrecision(3))} ms`;
  return `${Number((ms * 1000).toPrecision(3))} µs`;
}

function times(r: number): string {
  return r >= 10 ? `${Math.round(r)}×` : `${r.toFixed(1)}×`;
}

const same = (p: Pair): Record<Stat, Pair> => ({ p50: p, p95: p });

const BATCH: Record<string, string> = {
  "batch-1": "Batch of 1",
  "batch-10": "Batch of 10",
  "batch-100": "Batch of 100",
  "batch-1000": "Batch of 1,000",
  "single-attachment": "One attachment",
};

const archive = perf.archiveWrite;
const query = perf.queryPath;
const cache = perf.canonicalIdCache;

const groups: Group[] = [
  {
    title: (
      <>
        Archive writes at{" "}
        <span className={s.stat}>
          <ByStat p50="p50" p95="p95" />
        </span>
      </>
    ),
    context: <Context text="The batch-write fix · release build" date={archive.date} />,
    // Only rows measured again after the fix; the others carry one artifact in both phases.
    rows: archive.rows
      .filter((r) => r.remeasured)
      .map((r) => ({
        label: BATCH[r.point] ?? r.point,
        values: {
          p50: { before: r.pre.p50 / 1000, after: r.post.p50 / 1000 },
          p95: { before: r.pre.p95 / 1000, after: r.post.p95 / 1000 },
        },
        verb: "faster",
      })),
  },
  {
    title: "CPU per lookup",
    context: (
      <Context text={`A narrower query projection · FrankenSQLite ${query.engine.replace("fsqlite ", "")}`} date={query.date} />
    ),
    rows: query.rows.map((r) => ({
      label: r.query[0].toUpperCase() + r.query.slice(1),
      values: same({ before: r.legacyCpuMs, after: r.candidateCpuMs }),
      verb: "less CPU",
    })),
  },
  {
    title: "Canonical-ID cache",
    context: (
      <Context
        text={`Archive p50, median of ${cache.rounds.filter((r) => r.arm === "control").length} rounds per arm`}
        date={cache.date}
      />
    ),
    rows: [
      {
        // The note on this artifact: its 16×30 storm shows no p50 gain, so only the sequential sends are cited.
        label: `${cache.title.match(/(\d+) sequential sends/)?.[1] ?? "60"} sequential sends`,
        values: same({ before: cache.summary.controlMedianP50Ms, after: cache.summary.candidateMedianP50Ms }),
        verb: "faster",
      },
    ],
  },
];

function Context({ text, date }: { text: string; date: string }) {
  return (
    <>
      {text} · <span className={s.date}>{date}</span>
    </>
  );
}

/** Text that follows the p50/p95 switch; one span when both percentiles read the same. */
function ByStat({ p50, p95 }: { p50: string; p95: string }) {
  if (p50 === p95) return <>{p95}</>;
  return (
    <>
      <span data-stat="p50">{p50}</span>
      <span data-stat="p95">{p95}</span>
    </>
  );
}

function PairRow({ row }: { row: Row }) {
  const { p50, p95 } = row.values;
  const bar = (k: keyof Pair) => ({ "--a": at(p50[k]).toFixed(4), "--b": at(p95[k]).toFixed(4) }) as CSSProperties;
  return (
    <li className={s.row}>
      <p className={s.label}>{row.label}</p>
      <div className={s.track} aria-hidden="true">
        <i className={s.before} style={bar("before")} />
        <i className={s.after} style={bar("after")} />
      </div>
      <p className={`${s.vals} num`}>
        <span className={s.vBefore}>
          <span className="sr">before </span>
          <ByStat p50={duration(p50.before)} p95={duration(p95.before)} />
        </span>
        <span className={s.arrow} aria-hidden="true">
          →
        </span>
        <span className={s.vAfter}>
          <span className="sr">, after </span>
          <ByStat p50={duration(p50.after)} p95={duration(p95.after)} />
        </span>
      </p>
      <p className={s.ratio}>
        <b className="num">
          <ByStat p50={times(p50.before / p50.after)} p95={times(p95.before / p95.after)} />
        </b>{" "}
        <span>{row.verb}</span>
      </p>
    </li>
  );
}

/** Before and after one fix each, from the repository's performance artifacts. */
export default function PerfWins() {
  return (
    <Figure
      title="Before and after"
      tag="Checked-in benchmarks"
      foot={
        <>
          From <code className={s.path}>{archive.source}</code> ({archive.context.profile} build, {archive.date}),{" "}
          <code className={s.path}>{query.source}</code> ({query.date}) and{" "}
          <code className={s.path}>{cache.source.replace(/:\d+$/, "")}</code> ({cache.date}), in mcp_agent_mail_rust.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.bar}>
          <div className={`seg ${s.seg}`} role="radiogroup" aria-label="Archive write percentile">
            <input className="sr" type="radio" name="perf-wins-stat" id="perf-wins-p50" value="p50" />
            <label htmlFor="perf-wins-p50">p50</label>
            <input className="sr" type="radio" name="perf-wins-stat" id="perf-wins-p95" value="p95" defaultChecked />
            <label htmlFor="perf-wins-p95">p95</label>
          </div>
          <p className={s.key} aria-hidden="true">
            <span>
              <i className={s.kBefore} />
              before
            </span>
            <span>
              <i className={s.kAfter} />
              after the fix
            </span>
          </p>
        </div>
        <ol className={s.groups}>
          {groups.map((g, i) => (
            <li key={i} className={s.group}>
              <div className={s.head}>
                <p className={s.title}>{g.title}</p>
                <p className={s.context}>{g.context}</p>
              </div>
              <ul className={s.rows}>
                {g.rows.map((r) => (
                  <PairRow key={r.label} row={r} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <div className={s.axis} aria-hidden="true">
          <span className={s.axisName}>log scale</span>
          <div className={s.ticks}>
            {TICKS.map((t) => (
              <span key={t} className="num" style={{ "--x": at(t).toFixed(4) } as CSSProperties}>
                {duration(t)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Figure>
  );
}
