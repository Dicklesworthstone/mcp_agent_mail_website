"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { LiveTile } from "./tile";
import { useNear } from "@/lib/engine/use-engine";
import { Say } from "./say";
import { AGENT, END, PROGRAMS, STREAMS, gapAt, shareBelief, suspects, watch, type Action, type State, type Watch } from "./liveness-model";
import s from "./liveness.module.css";

const STATES: State[] = ["Alive", "Flaky", "Dead"];
const ACTIONS: { id: Action; label: string }[] = [
  { id: "DeclareAlive", label: "DeclareAlive" },
  { id: "Suspect", label: "Suspect" },
  { id: "ReleaseReservations", label: "Release" },
];
const TONE = ["var(--ok)", "var(--warn)", "var(--refuse)"];

// The chart, in viewBox units.
const W = 340;
const H = 182;
const PL = 30;
const PW = W - PL - 8;
const PT = 18;
const PB = 128;
const RIBBON = 152;
const LO = 8;
const x = (t: number) => PL + (Math.min(Math.max(t, 0), END) / END) * PW;
const y = (sec: number) => PB - ((Math.log(Math.min(Math.max(sec, LO), END)) - Math.log(LO)) / Math.log(END / LO)) * (PB - PT);
const Y_TICKS: [number, string][] = [
  [10, "10s"],
  [60, "1m"],
  [600, "10m"],
];

const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const dur = (sec: number) => (sec < 90 ? `${Math.round(sec)} s` : `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, "0")}s`);

export default function Liveness() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const [prog, setProg] = useState(0);
  const [quiet, setQuiet] = useState(10);
  const [picked, setPicked] = useState<number | null>(null);
  const [res, setRes] = useState<(Watch & { prog: number; quiet: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const quietId = useId();
  const nowId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // The picture stays with the activity its reply was computed from until the next reply lands.
  const shownProg = res?.prog ?? prog;
  const shownQuiet = res?.quiet ?? quiet;
  const act = useMemo(() => STREAMS[shownProg]!.filter((a) => a <= shownQuiet * 60), [shownProg, shownQuiet]);

  useEffect(() => {
    if (!near) return;
    let live = true;
    queueMicrotask(() => live && setBusy(true));
    void watch(PROGRAMS[prog]!.id, STREAMS[prog]!.filter((a) => a <= quiet * 60), () => live).then((r) => {
      if (!live || r === null) return;
      setBusy(false);
      if (typeof r === "string") setError(r);
      else {
        setError(null);
        setRes({ ...r, prog, quiet });
      }
    });
    return () => {
      live = false;
    };
  }, [near, prog, quiet]);

  const reviews = res?.reviews ?? [];
  const thr: number[] = [];
  for (const r of reviews) {
    const g = gapAt(act, r.t);
    if (g >= 0 && thr[g] === undefined) thr[g] = r.threshold;
  }
  const suspectAt = [...suspects(act, reviews).values()];
  const released = reviews.find((r) => r.action === "ReleaseReservations")?.t;
  // Until someone moves it, "now" sits halfway between the first Suspect and the release.
  const auto = suspectAt[0] === undefined ? 1125 : Math.round(((suspectAt[0] + (released ?? END)) / 2) / 15) * 15;
  const now = picked ?? auto;
  useEffect(() => {
    if (res) shareBelief({ program: PROGRAMS[res.prog]!.label, reviews: res.reviews, now });
  }, [res, now]);
  const last = act[gapAt(act, now)];
  const silence = last === undefined ? 0 : now - last;
  const review = reviews.findLast((r) => r.t <= now);
  const threshold = thr[gapAt(act, now)];
  const decision = reviews.findLast((r) => r.t <= now && r.action !== null && (last === undefined || r.t > last));
  const suspicious = threshold !== undefined && silence > threshold;
  const lossMin = review ? Math.min(...review.losses) : null;

  // The silence since the last activity, and the part of it past the threshold.
  let line = `M${x(0)} ${y(0)}`;
  let over = "";
  act.forEach((a, i) => {
    const end = Math.min(act[i + 1] ?? END, END);
    line += `L${x(a)} ${y(0)}`;
    for (let t = a + 4; t < end; t += t - a < 120 ? 4 : 15) line += `L${x(t).toFixed(1)} ${y(t - a).toFixed(1)}`;
    line += `L${x(end)} ${y(end - a).toFixed(1)}`;
    const from = thr[i] === undefined ? Infinity : a + thr[i]!;
    if (from < end) {
      over += `M${x(from).toFixed(1)} ${y(thr[i]!).toFixed(1)}`;
      for (let t = from + 5; t < end; t += 15) over += `L${x(t).toFixed(1)} ${y(t - a).toFixed(1)}`;
      over += `L${x(end)} ${y(end - a).toFixed(1)}`;
    }
  });
  let stair = "";
  act.forEach((a, i) => {
    if (thr[i] === undefined) return;
    stair += `${stair ? "V" : "M" + x(a)} ${y(thr[i]!).toFixed(1)}H${x(Math.min(act[i + 1] ?? END, END)).toFixed(1)}`;
  });
  const ribbon: { from: number; to: number; state: State }[] = [];
  reviews.forEach((r, i) => {
    const to = reviews[i + 1]?.t ?? END;
    const prev = ribbon.at(-1);
    if (prev && prev.state === r.state) prev.to = to;
    else ribbon.push({ from: r.t, to, state: r.state });
  });
  const marks = [
    ...suspectAt.map((t) => ({ t, kind: 1 })),
    ...(released === undefined ? [] : [{ t: released, kind: 2 }]),
  ].filter((m) => m.t <= END);

  // Playing sweeps "now" to the end of the chart in a few seconds; any other move stops it.
  const stop = () => {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
  };
  const pick = (t: number | null) => {
    stop();
    setPicked(t);
  };
  const play = () => {
    if (playing) return stop();
    const from = now >= END - 15 ? 0 : now;
    const start = performance.now();
    const span = ((END - from) / END) * 6000;
    const step = (ts: number) => {
      const k = Math.min((ts - start) / span, 1);
      setPicked(Math.round((from + (END - from) * k) / 15) * 15);
      if (k < 1) frame.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    setPlaying(true);
    frame.current = requestAnimationFrame(step);
  };
  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || (e.type === "pointermove" && !e.currentTarget.hasPointerCapture(e.pointerId))) return;
    const t = (((e.clientX - box.left) / box.width) * W - PL) / PW;
    pick(Math.round((Math.min(Math.max(t, 0), 1) * END) / 15) * 15);
  };

  let verdict: string;
  if (!review) verdict = near && !error ? "Reading the rhythm…" : "";
  else if (review.state === "Dead" && released !== undefined)
    verdict = `${dur(released - (act.at(-1) ?? 0))} into the silence, releasing costs less than suspecting: ATC picks ReleaseReservations at ${clock(released)} and stops reviewing ${AGENT} until it is heard from again.`;
  else if (last === undefined) verdict = `${AGENT} has not been heard from yet.`;
  else if (!suspicious)
    verdict = `Silent ${dur(silence)}, inside its ${dur(threshold ?? 0)} threshold. Nothing to decide.`;
  else if (decision?.action === "Suspect")
    verdict = `Silent ${dur(silence)}. Suspect costs ${review.losses[1]!.toFixed(1)}, releasing ${review.losses[2]!.toFixed(1)}: ATC marks ${AGENT} Flaky and checks again every minute.`;
  else
    verdict = `Silent ${dur(silence)}, past its ${dur(threshold ?? 0)} threshold, yet DeclareAlive is still cheapest (${review.losses[0]!.toFixed(1)}). ATC checks again in 30 s.`;

  const shown = review && decision ? decision.action : null;
  const stat =
    review?.state === "Dead" ? "Released" : shown === "Suspect" ? "Suspect" : shown === "DeclareAlive" ? "Alive" : review ? "None due" : "–";

  return (
    <LiveTile
      ref={ref}
      area="ATC"
      colour="var(--k-amber)"
      title="Is this agent thinking, or gone?"
      blurb={`ATC learns ${AGENT}'s rhythm from its tool calls (mail sent, inboxes checked, leases taken), then prices suspecting it against releasing its files. Choose when it goes quiet and scrub through what ATC decides.`}
      sources={["server/atc_engine.rs"]}
      ms={res?.ms ?? null}
      busy={busy}
      error={error}
      controls={
        <>
          <div className="seg" role="group" aria-label="Agent program">
            {PROGRAMS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={i === prog}
                onClick={() => {
                  setProg(i);
                  pick(null);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button type="button" className={s.play} aria-label={playing ? "Pause" : `Play the ${END / 60} minutes`} onClick={play}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d={playing ? "M4 3h3v10H4zM9 3h3v10H9z" : "M4.5 2.5 13 8l-8.5 5.5z"} />
            </svg>
          </button>
          <label className={s.slider} htmlFor={quietId}>
            <span>Quiet at</span>
            <input
              id={quietId}
              type="range"
              min={4}
              max={20}
              step={1}
              value={quiet}
              aria-valuetext={`minute ${quiet}`}
              onChange={(e) => {
                setQuiet(Number(e.target.value));
                pick(null);
              }}
            />
            <output htmlFor={quietId}>{quiet}:00</output>
          </label>
        </>
      }
      stats={[
        { label: "Learned gap", value: review ? `${Math.round(review.avg)} s` : "–" },
        { label: "Threshold", value: threshold !== undefined ? `${Math.round(threshold)} s` : "–" },
        { label: "ATC's call", value: stat, hot: stat === "Suspect" || stat === "Released" },
      ]}
    >
      <div className={s.board}>
        <div className={s.chart} style={{ "--pl": `${(PL / W) * 100}%`, "--pw": `${(PW / W) * 100}%`, "--rib": `${((RIBBON + 3) / H) * 100}%` } as CSSProperties}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${AGENT}'s silence over ${END / 60} minutes on a log scale against ATC's learned threshold. It goes quiet at minute ${shownQuiet}${suspectAt[0] !== undefined ? `; ATC suspects it at ${clock(suspectAt[0])}` : ""}${released !== undefined ? ` and releases its reservations at ${clock(released)}` : ""}.`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              scrub(e);
            }}
            onPointerMove={scrub}
          >
            <defs>
              <linearGradient id="lv-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--k-amber)" stopOpacity="0.2" />
                <stop offset="1" stopColor="var(--k-amber)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {Y_TICKS.map(([v, l]) => (
              <g key={l} className={s.grid}>
                <line x1={PL} x2={PL + PW} y1={y(v)} y2={y(v)} />
                <text x={PL - 5} y={y(v) + 3.5}>
                  {l}
                </text>
              </g>
            ))}
            {[0, 10, 20, 30, 40].map((m) => (
              <text key={m} className={s.tick} x={x(m * 60)} y={H - 6} textAnchor={m === 0 ? "start" : "middle"}>
                {m === 0 ? "0 min" : m}
              </text>
            ))}
            <path className={s.area} d={`${line}L${x(END)} ${PB}L${x(0)} ${PB}Z`} fill="url(#lv-fill)" />
            <path className={s.silence} d={line} />
            {stair && <path className={s.stair} d={stair} />}
            {over && <path className={s.over} d={over} />}
            {act.map((a) => (
              <line key={a} className={s.act} x1={x(a)} x2={x(a)} y1={PB + 7} y2={PB + 17} />
            ))}
            <rect x={PL} y={RIBBON} width={PW} height={6} rx={3} className={s.rail} />
            {ribbon.map((r) => (
              <rect key={r.from} x={x(r.from)} y={RIBBON} width={Math.max(x(r.to) - x(r.from), 0.5)} height={6} fill={TONE[STATES.indexOf(r.state)]} />
            ))}
            {reviews.map((r) =>
              r.action ? <line key={r.t} className={s.review} x1={x(r.t)} x2={x(r.t)} y1={RIBBON - 2.5} y2={RIBBON + 8.5} /> : null,
            )}
            <rect className={s.future} x={x(now)} y={PT - 4} width={Math.max(x(END) - x(now), 0)} height={RIBBON + 10 - PT} />
            <line className={s.nowLine} x1={x(now)} x2={x(now)} y1={PT - 2} y2={RIBBON + 8} />
            {marks.map(({ t, kind }) => {
              const a = act[gapAt(act, t)] ?? 0;
              const left = x(t) > PL + PW - 48;
              return (
                <g key={t} className={`${s.mark} ${t > now ? s.later : ""}`} style={{ "--m": TONE[kind] } as CSSProperties}>
                  <line x1={x(t)} x2={x(t)} y1={y(t - a)} y2={RIBBON} />
                  <circle cx={x(t)} cy={y(t - a)} r={3.2} />
                  <text x={x(t) + (left ? -4 : 4)} y={RIBBON - 6} textAnchor={left ? "end" : "start"}>
                    {kind === 1 ? "Suspect" : "Release"}
                  </text>
                </g>
              );
            })}
            <g className={s.now}>
              <rect x={Math.min(Math.max(x(now) - 22, 0), W - 44)} y={0.5} width={44} height={15} rx={7.5} />
              <text x={Math.min(Math.max(x(now), 22), W - 22)} y={12} textAnchor="middle">
                {clock(now)}
              </text>
            </g>
            <g className={s.legend} transform={`translate(${PL + 6} ${PT + 9})`}>
              <line x1={0} x2={12} y1={-3.5} y2={-3.5} className={s.silence} />
              <text x={16}>silence</text>
              <line x1={72} x2={84} y1={-3.5} y2={-3.5} className={s.stair} />
              <text x={88}>threshold, k = {res?.k ?? 3}</text>
            </g>
          </svg>
          <input
            id={nowId}
            className={s.now}
            type="range"
            min={0}
            max={END}
            step={15}
            value={now}
            aria-label="Now"
            aria-valuetext={`${clock(now)}, ${last === undefined ? "before any activity" : `silent ${dur(silence)}`}`}
            onChange={(e) => pick(Number(e.target.value))}
          />
        </div>
        <div className={s.readout}>
          <div>
            <p className={s.head}>Belief at {clock(now)}</p>
            {STATES.map((st, i) => (
              <Bar key={st} label={st} value={review?.posterior[i]} scale={1} text={(v) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`} tone={TONE[i]!} />
            ))}
          </div>
          <div>
            <p className={s.head}>Expected loss</p>
            {ACTIONS.map((a, i) => (
              <Bar
                key={a.id}
                label={a.label}
                value={review?.losses[i]}
                scale={review ? Math.max(...review.losses) : 1}
                text={(v) => v.toFixed(v < 10 ? 2 : 1)}
                tone={TONE[i]!}
                best={lossMin !== null && review?.losses[i] === lossMin}
              />
            ))}
          </div>
        </div>
        <Say text={verdict} hold={playing} />
        <p className={s.verdict}>
          {verdict}
          {res && (
            <span className={s.prior}>
              {" "}
              {PROGRAMS[res.prog]!.label} prior: {res.prior} s.
            </span>
          )}
        </p>
      </div>
    </LiveTile>
  );
}

function Bar({ label, value, scale, text, tone, best }: { label: string; value?: number; scale: number; text: (v: number) => string; tone: string; best?: boolean }) {
  return (
    <div className={`${s.bar} ${best ? s.best : ""}`} style={{ "--v": value === undefined ? 0 : Math.min(value / scale, 1), "--c": tone } as CSSProperties}>
      <span>{label}</span>
      <i aria-hidden="true" />
      <b>{value === undefined ? "–" : text(value)}</b>
    </div>
  );
}
