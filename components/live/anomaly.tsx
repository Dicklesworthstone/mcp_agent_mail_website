"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LiveTile } from "./tile";
import { useNear } from "@/lib/engine/use-engine";
import { call, type Reply } from "@/lib/engine/client";
import { Say } from "./say";
import s from "./anomaly.module.css";

const CALLS = 300;
/** Rows of the run-length posterior asked for: run lengths 0 to 128. */
const ROWS = 129;
/** bocpd.rs CHANGE_WINDOW: a change point is more than half the belief on a run shorter than this. */
const SHORT_RUN = 15;
const TOOL = "fetch_inbox";

/** One fixed draw of noise (mulberry32), so every pattern and size reshapes the same 300 calls. */
const NOISE = (() => {
  let a = 20251207;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: CALLS }, () => {
    const z = Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-9))) * Math.cos(2 * Math.PI * rand());
    return { z, u: rand(), v: rand() };
  });
})();

const PATTERNS = [
  { label: "Slowdown and recovery", knob: "Slowdown", min: 5, max: 200, step: 5, size: 55, unit: (v: number) => `+${v} ms` },
  { label: "Noisy but steady", knob: "Noise", min: 5, max: 60, step: 5, size: 25, unit: (v: number) => `±${v}%` },
  { label: "Creeping drift", knob: "Drift", min: 10, max: 200, step: 10, size: 60, unit: (v: number) => `+${v} ms` },
  { label: "Spike storm", knob: "Spikes", min: 20, max: 300, step: 10, size: 120, unit: (v: number) => `+${v} ms` },
];

/** Whole milliseconds, as the console records a tool call: ~40 ms, reshaped by the pattern. */
function latencies(pattern: number, size: number): number[] {
  return NOISE.map(({ z, u, v }, i) => {
    let base = 40;
    let spread = 0.09;
    if (pattern === 0 && i >= 100 && i < 190) base += size;
    if (pattern === 1) spread = size / 100;
    if (pattern === 2) base += (size * i) / (CALLS - 1);
    let x = base * Math.exp(spread * z);
    if (pattern === 3 && i >= 120 && i < 190 && u < 0.3) x += size * (0.5 + v);
    return Math.max(1, Math.round(x));
  });
}

interface Change {
  at: number;
  probability: number;
  pre_mean: number;
  post_mean: number;
}
interface StreamReply {
  intervals: ([number, number] | null)[];
  run_length: number[];
  changes: Change[];
  /** Each probability p as round(-20·log10 p), 255 below about 1e-12.75 (engine/src/metrics.rs). */
  posterior_code: number[][];
  coverage: number;
}

/** Probability to colour on a log scale (1e-10 .. 1): ember, coral, then white-hot. */
const DECADES = 10;
const STOPS: [number, number, number, number, number][] = [
  [0, 4, 7, 12, 0],
  [0.16, 58, 16, 34, 0.7],
  [0.4, 128, 32, 46, 0.95],
  [0.66, 228, 88, 64, 1],
  [0.85, 255, 160, 108, 1],
  [1, 255, 242, 224, 1],
];
const LUT = Array.from({ length: 256 }, (_, k) => {
  const t = k / 255;
  const j = Math.max(0, STOPS.findIndex((st) => st[0] >= t) - 1);
  const [t0, r0, g0, b0, a0] = STOPS[j]!;
  const [t1, r1, g1, b1, a1] = STOPS[Math.min(j + 1, STOPS.length - 1)]!;
  const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
  return [r0 + (r1 - r0) * f, g0 + (g1 - g0) * f, b0 + (b1 - b0) * f, 255 * (a0 + (a1 - a0) * f)];
});

/** The posterior as an image, one column per call, run length 0 at the bottom. */
function paint(posterior: number[][]): string {
  const canvas = document.createElement("canvas");
  canvas.width = posterior.length;
  canvas.height = ROWS;
  const g = canvas.getContext("2d");
  if (!g || !posterior.length) return "";
  const img = g.createImageData(posterior.length, ROWS);
  posterior.forEach((col, i) => {
    for (let r = 0; r < ROWS; r++) {
      // log10 p is -code / 20; 255 stands for "below the scale".
      const code = col[r] ?? 255;
      const t = code >= 255 ? 0 : Math.min(1, Math.max(0, (DECADES - code / 20) / DECADES));
      const c = LUT[Math.round(t * 255)]!;
      img.data.set(c, ((ROWS - 1 - r) * posterior.length + i) * 4);
    }
  });
  g.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

// The figure, in viewBox units: a latency panel above the run-length posterior, sharing the call axis.
const X0 = 30;
const PW = 304;
const LY0 = 24;
const LH = 100;
const HY0 = 150;
const HH = 84;
const xAt = (i: number) => X0 + (i / (CALLS - 1)) * PW;
const yRun = (r: number) => HY0 + HH - (Math.min(r, ROWS - 1) / (ROWS - 1)) * HH;

function niceMax(v: number): [number, number] {
  for (const step of [10, 20, 25, 50, 100, 200, 250]) if (v / step <= 4) return [Math.ceil(v / step) * step, step];
  return [Math.ceil(v / 500) * 500, 500];
}

export default function Anomaly() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const sliderId = useId();
  const [pattern, setPattern] = useState(0);
  const [sizes, setSizes] = useState(PATTERNS.map((p) => p.size));
  // What the engine is asked about trails the slider by at most one throttle step.
  const [asked, setAsked] = useState({ pattern: 0, size: PATTERNS[0]!.size });
  const pending = useRef(asked);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ask = (next: { pattern: number; size: number }) => {
    pending.current = next;
    if (timer.current) return;
    setAsked(next);
    timer.current = setTimeout(() => {
      timer.current = null;
      setAsked(pending.current);
    }, 120);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const [shown, setShown] = useState<{ lat: number[]; reply: StreamReply & Reply } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!near) return;
    let live = true;
    const lat = latencies(asked.pattern, asked.size);
    queueMicrotask(() => live && setBusy(true));
    void call("metrics.stream", { latencies: lat, rows: ROWS }).then((reply) => {
      if (!live) return;
      setBusy(false);
      if (reply.ok) {
        setShown({ lat, reply: reply as StreamReply & Reply });
        setError(null);
      } else setError(reply.error ?? "The engine did not answer.");
    });
    return () => {
      live = false;
    };
  }, [near, asked]);

  const heat = useMemo(() => (shown ? paint(shown.reply.posterior_code) : ""), [shown]);
  const p = PATTERNS[pattern]!;
  const size = sizes[pattern]!;
  const r = shown?.reply;
  // Before the first reply, the calls alone (whole numbers, so the server draws them as the browser does).
  const first = useMemo(() => latencies(0, PATTERNS[0]!.size), []);
  const lat = shown?.lat ?? first;
  const changes = r?.changes ?? [];
  const last = changes[changes.length - 1];
  const coverage = r ? r.coverage : null;

  const top = Math.max(60, ...lat, ...(r?.intervals ?? []).map((iv) => (iv ? iv[1] : 0)));
  const [yMax, yStep] = niceMax(top);
  const yLat = (v: number) => LY0 + LH - (Math.max(0, Math.min(v, yMax)) / yMax) * LH;
  const ticks = Array.from({ length: Math.floor(yMax / yStep) + 1 }, (_, k) => k * yStep);

  // The band: one closed shape for each unbroken run of intervals (the first 30 calls have none).
  let band = "";
  if (r) {
    let lo: string[] = [];
    let hi: string[] = [];
    const flush = () => {
      if (hi.length) band += `M${hi.join("L")}L${lo.reverse().join("L")}Z`;
      lo = [];
      hi = [];
    };
    r.intervals.forEach((iv, i) => {
      if (!iv) return flush();
      hi.push(`${xAt(i).toFixed(1)} ${yLat(iv[1]).toFixed(1)}`);
      lo.push(`${xAt(i).toFixed(1)} ${yLat(iv[0]).toFixed(1)}`);
    });
    flush();
  }
  const map = r ? r.run_length.map((n, i) => `${xAt(i).toFixed(1)},${yRun(n).toFixed(1)}`).join(" ") : "";
  // Flags only where they fit; every change point keeps its line.
  const flagged: Change[] = [];
  for (const c of changes) if (!flagged.length || xAt(c.at) - xAt(flagged[flagged.length - 1]!.at) > 50) flagged.push(c);
  const severe = last && Math.abs(last.post_mean - last.pre_mean) > 100;

  return (
    <LiveTile
      ref={ref}
      area="Console"
      colour="var(--k-coral)"
      title={<>Which call made {TOOL} slow?</>}
      blurb="The console's change-point detector and 90% conformal interval, set as on its Tool Metrics screen, read 300 calls. Pick a pattern and drag its size."
      sources={["core/bocpd.rs", "core/conformal.rs"]}
      ms={r?.ms ?? null}
      busy={busy}
      error={error}
      controls={
        <>
          <div className={s.presets} role="group" aria-label="Latency pattern">
            {PATTERNS.map((q, i) => (
              <button
                key={q.label}
                type="button"
                className={s.preset}
                aria-pressed={i === pattern}
                onClick={() => {
                  setPattern(i);
                  ask({ pattern: i, size: sizes[i]! });
                }}
              >
                {q.label}
              </button>
            ))}
          </div>
          <label className={s.slider} htmlFor={sliderId}>
            <span>{p.knob}</span>
            <input
              id={sliderId}
              type="range"
              min={p.min}
              max={p.max}
              step={p.step}
              value={size}
              aria-valuetext={p.unit(size)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSizes((all) => all.map((x, i) => (i === pattern ? v : x)));
                ask({ pattern, size: v });
              }}
            />
            <output htmlFor={sliderId}>{p.unit(size)}</output>
          </label>
        </>
      }
      stats={[
        { label: "Change pts", value: r ? changes.length : "–", hot: changes.length > 0 },
        {
          label: "Coverage",
          value:
            coverage !== null ? (
              <>
                {(coverage * 100).toFixed(1)}%<small className={s.target}>/90</small>
              </>
            ) : (
              "–"
            ),
          hot: coverage !== null && coverage < 0.85,
        },
        { label: "Last shift", value: last ? `${Math.round(last.pre_mean)}→${Math.round(last.post_mean)} ms` : "–" },
      ]}
    >
      <div className={s.board}>
        <svg
          className={s.plot}
          viewBox="0 0 340 262"
          role="img"
          aria-label={`Latency of ${CALLS} ${TOOL} calls with the console's 90% interval, and BOCPD's run-length posterior below; ${
            changes.length ? `change points at call ${changes.map((c) => c.at).join(", ")}` : "no change point"
          }.`}
        >
          <text className={s.cap} x={X0} y="13">
            {TOOL}, ms
          </text>
          <g className={s.key} transform="translate(334 13)">
            <text textAnchor="end">missed</text>
            <circle cx="-46" cy="-3.6" r="2.3" className={s.miss} />
            <text x="-56" textAnchor="end">90% interval</text>
            <rect x="-150" y="-8.5" width="9" height="9" rx="2" className={s.bandKey} />
          </g>
          {ticks.map((t) => (
            <g key={t} className={s.grid}>
              <line x1={X0} x2={X0 + PW} y1={yLat(t)} y2={yLat(t)} />
              <text x={X0 - 5} y={yLat(t) + 3.8} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          <path d={band} className={s.band} />
          {lat.map((v, i) => {
            const iv = r?.intervals[i];
            const out = iv && (v < iv[0] || v > iv[1]);
            return (
              <circle
                key={i}
                cx={xAt(i)}
                cy={yLat(v)}
                r={out ? 1.9 : 1.35}
                className={out ? s.miss : iv ? s.dot : s.early}
              />
            );
          })}

          <text className={s.cap} x={X0} y={HY0 - 7}>
            run-length posterior
          </text>
          <g className={s.key} transform={`translate(334 ${HY0 - 7})`}>
            <text textAnchor="end">most probable</text>
            <line x1="-104" x2="-90" y1="-3.6" y2="-3.6" className={s.mapKey} />
          </g>
          <rect className={s.heatBg} x={X0} y={HY0} width={PW} height={HH} />
          {heat && <image href={heat} x={X0} y={HY0} width={PW} height={HH} preserveAspectRatio="none" />}
          <line className={s.short} x1={X0} x2={X0 + PW} y1={yRun(SHORT_RUN)} y2={yRun(SHORT_RUN)} />
          {[SHORT_RUN, 64, ROWS - 1].map((t) => (
            <text key={t} className={s.axis} x={X0 - 5} y={yRun(t) + 3.8} textAnchor="end">
              {t}
            </text>
          ))}
          {map && <polyline points={map} className={s.map} />}

          {changes.map((c) => (
            <line key={c.at} className={s.cp} x1={xAt(c.at)} x2={xAt(c.at)} y1={LY0 - 2} y2={HY0 + HH} />
          ))}
          {flagged.map((c) => (
            <g key={c.at} className={s.flag} transform={`translate(${Math.min(xAt(c.at), X0 + PW - 23)} ${LY0 + 7})`}>
              <rect x="-23" y="-7.5" width="46" height="14" rx="3.5" />
              <text y="3.6" textAnchor="middle">
                p={c.probability.toFixed(2)}
              </text>
            </g>
          ))}
          {[0, 100, 200, 299].map((t) => (
            <text key={t} className={s.axis} x={xAt(t)} y={HY0 + HH + 14} textAnchor={t ? (t === 299 ? "end" : "middle") : "start"}>
              {t === 299 ? "300 calls" : t}
            </text>
          ))}
        </svg>

        <Say
          text={
            !r
              ? ""
              : last
                ? `${changes.length} change point${changes.length === 1 ? "" : "s"}; the last shifts ${TOOL} from ${Math.round(last.pre_mean)} to ${Math.round(last.post_mean)} ms.`
                : "No change point."
          }
        />
        <div className={`${s.card} ${last ? s.alert : r ? s.quiet : ""}`}>
          {!r && "Reading the calls…"}
          {r && last && (
            <>
              <p className={s.cardHead}>
                Change points (BOCPD) · {changes.length} <span>each in the evidence ledger</span>
              </p>
              <p className={s.headline}>
                <b className={severe ? s.high : s.med}>{severe ? "[HIGH]" : "[MED]"}</b> {TOOL}: latency shift{" "}
                {Math.round(last.pre_mean)}ms -&gt; {Math.round(last.post_mean)}ms
              </p>
              <p className={`${s.conf} ${last.probability >= 0.8 ? s.sure : s.unsure}`}>
                Conf: {Math.round(last.probability * 100)}%
                <span aria-hidden="true">
                  <i style={{ width: `${last.probability * 100}%` }} />
                </span>
              </p>
            </>
          )}
          {r && !last && (
            <p className={s.none}>
              <b>No change point:</b> BOCPD never put half its belief on a run under {SHORT_RUN} calls.{" "}
              {coverage !== null && coverage < 0.85
                ? `The shift shows in the interval instead, which held only ${(coverage * 100).toFixed(0)}% of calls against its 90% target.`
                : `The interval held ${((coverage ?? 0) * 100).toFixed(0)}% of calls against its 90% target.`}
            </p>
          )}
        </div>
      </div>
    </LiveTile>
  );
}
