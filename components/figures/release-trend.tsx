import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import { fmt, perf } from "@/lib/facts";
import s from "./release-trend.module.css";

/*
 * Small multiples, one per back-to-back session of the release smoke test. Each panel has its own
 * linear scale from zero: the loop is closed (a faster server sends more mail in the same soak, which
 * raises read cost), so the two arms of one session compare and different dates do not.
 */

/**
 * Which tagged release each measured main-branch build went out in.
 * `git merge-base --is-ancestor 35bd0a17 v0.3.38` and `git merge-base --is-ancestor 62740a64 v0.3.40`
 * both succeed in mcp_agent_mail_rust, and the same check fails against v0.3.37 and v0.3.39.
 */
const SHIPPED_IN: Record<string, string> = {
  "main@35bd0a17": "v0.3.38",
  "main@62740a64": "v0.3.40",
};

interface Arm {
  name: string;
  sub?: string;
  /** Seconds. */
  value: number;
}
interface Run {
  caption?: string;
  old: Arm;
  next: Arm;
  note: string;
}
interface Panel {
  date: string;
  metric: string;
  runs: Run[];
  verb: string;
}

const soak = perf.soakFetchInbox;
const swarm = perf.swarmReservations;
type SoakRow = (typeof soak.rows)[number];

const soakSecs = soak.title.match(/(\d+) s write soak/)?.[1] ?? "300";
const swarmAgents = swarm.title.match(/(\d+) agents/)?.[1] ?? "60";

/** A main-branch build is newer than the tag it is compared with; two tags compare by version. */
function newer(a: string, b: string): boolean {
  if (a.startsWith("main@") !== b.startsWith("main@")) return a.startsWith("main@");
  const v = (x: string) => x.replace(/^v/, "").split(".").map(Number);
  const [x, y] = [v(a), v(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

const arm = (release: string, value: number): Arm => ({
  name: release,
  sub: SHIPPED_IN[release] ? `shipped in ${SHIPPED_IN[release]}` : undefined,
  value,
});

/** The soak sessions in date order, each split into its two arms (in the order they ran). */
const sessions = [...new Set(soak.rows.map((r) => r.pair))].map((pair) => {
  const rows = soak.rows.filter((r) => r.pair === pair);
  const [a, b] = rows as [SoakRow, SoakRow];
  const [o, n] = newer(a.release, b.release) ? [b, a] : [a, b];
  return { pair, date: a.date, first: a.release, old: o, next: n };
});

function soakRun(x: (typeof sessions)[number], caption?: string): Run {
  return {
    caption,
    old: arm(x.old.release, x.old.p99S),
    next: arm(x.next.release, x.next.p99S),
    note: `${fmt(x.old.reads)} → ${fmt(x.next.reads)} inbox reads in ${soakSecs} s`,
  };
}

const panels: Panel[] = [];
for (const date of [...new Set(sessions.map((x) => x.date))]) {
  const day = sessions.filter((x) => x.date === date);
  panels.push({
    date,
    metric: `fetch_inbox p99 · ${soakSecs} s write soak`,
    // A day with two sessions ran the same pair in both orders.
    runs: day.map((x) => soakRun(x, day.length > 1 ? `${x.first.startsWith("main@") ? "main" : x.first} ran first` : undefined)),
    verb: "lower p99",
  });
}

// The swarm phase: only the 2026-10-13 session pairs v0.3.38 with v0.3.39 on one idle host.
const lease = swarm.sessions.find((x) => x.paired && x.releases.some((r) => r.release === "v0.3.38"));
if (lease) {
  const [a, b] = lease.releases;
  const [o, n] = newer(a.release, b.release) ? [b, a] : [a, b];
  panels.push({
    date: lease.date,
    metric: `file_reservation_paths p50 · ${swarmAgents} agents`,
    runs: [
      {
        old: arm(o.release, o.medianP50S),
        next: arm(n.release, n.medianP50S),
        note: `Median of ${Math.min(o.runs, n.runs)} runs per release, one idle host`,
      },
    ],
    verb: "faster leases",
  });
}
panels.sort((a, b) => a.date.localeCompare(b.date));

function duration(sec: number): string {
  const ms = sec * 1000;
  if (ms >= 1000) return `${Number(sec.toPrecision(3))} s`;
  return `${Number(ms.toPrecision(3))} ms`;
}

function times(r: number): string {
  return r >= 10 ? `${Math.round(r)}` : r.toFixed(1);
}

/**
 * A zero-based scale: the smallest round maximum with two to four intervals, and the fewest
 * intervals for that maximum, so the tick labels fit a phone-width panel.
 */
function scale(max: number): { top: number; n: number } {
  let best = { top: Infinity, n: 0 };
  for (let k = -3; k <= 2; k++) {
    for (const m of [1, 2, 2.5, 5]) {
      const step = m * 10 ** k;
      const n = Math.ceil(max / step - 1e-9);
      if (n < 2 || n > 4) continue;
      const top = n * step;
      if (top < best.top - 1e-9 || (Math.abs(top - best.top) < 1e-9 && n < best.n)) best = { top, n };
    }
  }
  return best;
}

function tickLabel(v: number, unitMs: boolean): string {
  return fmt(unitMs ? Math.round(v * 1000) : Number(v.toPrecision(3)));
}

function Bar({ a, top, kind }: { a: Arm; top: number; kind: "old" | "next" }) {
  const f = a.value / top;
  return (
    <div className={`${s.row} ${kind === "old" ? s.old : s.next}`}>
      <p className={s.name}>
        <span className="num">{a.name}</span>
        {a.sub && <small>{a.sub}</small>}
      </p>
      <div className={s.track} style={{ "--f": f.toFixed(4) } as CSSProperties}>
        <i className={s.fill} />
        {/* A long bar carries its value inside its end; a short one, just past it. */}
        <b className={`${s.val} ${f > 0.5 ? s.in : s.out} num`}>{duration(a.value)}</b>
      </div>
    </div>
  );
}

function PanelView({ p }: { p: Panel }) {
  const { top, n } = scale(Math.max(...p.runs.map((r) => r.old.value)));
  const unitMs = top <= 1;
  const ratios = p.runs.map((r) => r.old.value / r.next.value).sort((a, b) => a - b);
  const lo = times(ratios[0]);
  const hi = times(ratios[ratios.length - 1]);
  const head = lo === hi ? `${hi}×` : `${lo}–${hi}×`;
  return (
    <li className={s.panel}>
      <div className={s.top}>
        <div>
          <p className={`${s.date} num`}>{p.date}</p>
          <p className={s.metric}>
            <code>{p.metric.split(" · ")[0]}</code>
            <span> · {p.metric.split(" · ").slice(1).join(" · ")}</span>
          </p>
        </div>
        <p className={s.head}>
          <b className="num">{head}</b>
          <span>{p.verb}</span>
        </p>
      </div>
      <div className={s.plot} style={{ "--n": n } as CSSProperties}>
        {p.runs.map((r, i) => (
          <div key={i} className={s.run}>
            {r.caption && <p className={s.caption}>{r.caption}</p>}
            <Bar a={r.old} top={top} kind="old" />
            <Bar a={r.next} top={top} kind="next" />
            <p className={s.note}>{r.note}</p>
          </div>
        ))}
        <div className={s.row} aria-hidden="true">
          <p className={`${s.unit} num`}>{unitMs ? "ms" : "s"}</p>
          <div className={s.ticks}>
            {Array.from({ length: n + 1 }, (_, i) => (
              <span key={i} className="num" style={{ "--x": (i / n).toFixed(4) } as CSSProperties}>
                {tickLabel((top / n) * i, unitMs)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Soak inbox p99 and swarm lease latency, release by release, from the release smoke receipts. */
export default function ReleaseTrend() {
  const files = [...new Set([...soak.rows.map((r) => r.pair), ...(lease ? [`${lease.session}.json`] : [])])].sort();
  return (
    <Figure
      title="The same swarm against each release"
      tag="Release smoke test"
      foot={
        <>
          From docs/evidence/release_smoke/ in mcp_agent_mail_rust:{" "}
          {files.map((f, i) => (
            <span key={f}>
              <code className={s.path}>{f}</code>
              {i < files.length - 2 ? ", " : i === files.length - 2 ? " and " : "."}
            </span>
          ))}
        </>
      }
    >
      <p className={s.lede}>
        Each panel is one session: two builds run back to back on one host under the same load, drawn on a scale of
        its own that starts at zero.
      </p>
      <ol className={s.grid}>
        {panels.map((p) => (
          <PanelView key={p.date + p.metric} p={p} />
        ))}
      </ol>
    </Figure>
  );
}
