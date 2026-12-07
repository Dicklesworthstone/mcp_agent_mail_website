"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Mail, Pause, Play, SkipForward, Unlock } from "lucide-react";
import { Figure } from "@/components/home/figure";
import s from "./atc-radar.module.css";

/* ================================================================================================
   ATC's liveness rules, ported line for line from mcp_agent_mail_rust (read-only), so the replay
   below decides exactly as the engine would on the same activity.
   ================================================================================================ */

/** AM_ATC_SUSPICION_K default: suspect once silence passes the expected gap by k std devs (README.md:1663). */
const K = 3;
/** AM_ATC_PROBE_INTERVAL_SECS default (README.md:1655). A suspicious agent is re-reviewed every quarter of it
 *  while Alive and every half while Flaky (next_review_time_for_policy, atc_engine.rs:5390-5424). */
const PROBE_INTERVAL = 120;
/** AM_ATC_ADVISORY_COOLDOWN_SECS default (README.md:1656): one advisory per agent per 300 s; repeats are
 *  reported as throttled:liveness_monitoring (lib.rs:8136, family from atc_engine.rs:6281). */
const ADVISORY_COOLDOWN = 300;

type Action = "DeclareAlive" | "Suspect" | "ReleaseReservations";
type Liveness = "Alive" | "Flaky" | "Dead";
const ACTIONS: Action[] = ["DeclareAlive", "Suspect", "ReleaseReservations"];
/** default_liveness_core(), atc_engine.rs:446-479: prior over (Alive, Flaky, Dead), loss L(action, state), EWMA alpha. */
const PRIOR: [number, number, number] = [0.95, 0.04, 0.01];
const LOSS: Record<Action, readonly [number, number, number]> = {
  DeclareAlive: [0, 3, 50],
  Suspect: [8, 2, 6],
  ReleaseReservations: [100, 20, 1],
};
const ALPHA = 0.3;
/** program_prior_interval_secs, atc_engine.rs:1864. */
const PROGRAM_PRIOR: Record<string, number> = { "claude-code": 60, "codex-cli": 120, "gemini-cli": 120 };

/** AgentRhythm, atc_engine.rs:1674-1812: EWMA of gaps and squared deviations, blended with a program prior. */
class Rhythm {
  avg: number;
  variance: number;
  recent: number[] = [];
  n = 0;
  last = Number.NEGATIVE_INFINITY;
  constructor(readonly prior: number) {
    this.avg = prior;
    this.variance = (prior * 0.5) ** 2;
  }
  effectiveAvg() {
    return (this.n * this.avg + 3 * this.prior) / (this.n + 3);
  }
  std() {
    return Math.sqrt(Math.max(this.variance, 0));
  }
  observe(t: number) {
    if (this.last > Number.NEGATIVE_INFINITY && t > this.last) {
      const gap = t - this.last;
      const old = this.effectiveAvg();
      this.avg = 0.1 * gap + 0.9 * this.avg;
      this.variance = 0.1 * (gap - old) ** 2 + 0.9 * this.variance;
      this.recent.push(gap);
      if (this.recent.length > 50) this.recent.shift();
      this.n += 1;
    }
    this.last = Math.max(this.last, t);
  }
  /** suspicion_threshold: mean + k·σ, raised to a Hill-estimator CVaR when the recent gaps are long-tailed. */
  threshold(k: number): { limit: number; normal: number } {
    const normal = this.effectiveAvg() + k * this.std();
    if (this.recent.length < 10) return { limit: normal, normal };
    const sorted = [...this.recent].sort((a, b) => b - a);
    const tail = Math.min(Math.max(Math.floor(sorted.length / 5), 3), sorted.length - 1);
    const floor = Math.max(sorted[tail], 1e-6);
    let logSum = 0;
    for (let i = 0; i < tail; i++) logSum += Math.log(sorted[i] / floor);
    if (logSum <= Number.EPSILON) return { limit: normal, normal };
    const alpha = Math.max(tail / logSum, 1.05);
    const q = 1 - 0.03 / Math.max(k, 1);
    const tailProb = tail / sorted.length;
    let cvar = normal;
    if (q >= 1 - tailProb) {
      const tq = 1 - (1 - q) / tailProb;
      cvar = ((floor * (1 - tq) ** (-1 / alpha)) * alpha) / (alpha - 1);
    }
    return { limit: Math.max(cvar, normal), normal };
  }
}

/* ================================================================================================
   The scene: five agents with their own rhythms; RedStone stops at t = 27 s. Seeded, so it is the
   same replay every time.
   ================================================================================================ */

interface AgentDef {
  name: string;
  program: string;
  colour: string;
  mean: number;
  cv: number;
  seed: number;
  stopAfter?: number;
}
const AGENTS: AgentDef[] = [
  { name: "GreenCastle", program: "claude-code", colour: "var(--a-green)", mean: 34, cv: 0.3, seed: 11 },
  { name: "BlueLake", program: "codex-cli", colour: "var(--a-blue)", mean: 88, cv: 0.25, seed: 23 },
  { name: "RedStone", program: "claude-code", colour: "var(--a-red)", mean: 46, cv: 0.28, seed: 37, stopAfter: 60 },
  { name: "GoldFox", program: "gemini-cli", colour: "var(--a-gold)", mean: 104, cv: 0.22, seed: 41 },
  { name: "PurpleBear", program: "claude-code", colour: "var(--a-purple)", mean: 52, cv: 0.32, seed: 53 },
];
const QUIET = 2;
const QUIET_NAME = AGENTS[QUIET].name;
/** Seconds of history fed to the rhythms before the replay starts. */
const HISTORY = 1500;
/** Seconds across a lane, and where "now" sits on it. */
const SPAN = 1000;
const NOW = 0.75;
/** Replay speed: one second on screen is forty in the scene. */
const SPEED = 40;
/** Scene seconds the replay holds on its last decision before it starts again. */
const HOLD = 180;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Stat {
  eff: number;
  std: number;
  limit: number;
  normal: number;
  gaps: number;
}
interface Lane {
  pulses: number[];
  /** The learned rhythm after each pulse. */
  stats: Stat[];
}

function buildLane(a: AgentDef, end: number): Lane {
  const rand = mulberry32(a.seed);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand());
  const pulses: number[] = [];
  let t = -HISTORY + rand() * a.mean;
  while (t < end && (a.stopAfter === undefined || t <= a.stopAfter)) {
    pulses.push(Math.round(t * 10) / 10);
    const gap = a.mean * (1 + a.cv * gauss());
    t += Math.min(Math.max(gap, 0.45 * a.mean), a.mean * (1 + 2.2 * a.cv));
  }
  const rhythm = new Rhythm(PROGRAM_PRIOR[a.program] ?? 300);
  const stats = pulses.map((p) => {
    rhythm.observe(p);
    const { limit, normal } = rhythm.threshold(K);
    return { eff: rhythm.effectiveAvg(), std: rhythm.std(), limit, normal, gaps: rhythm.n };
  });
  return { pulses, stats };
}

interface Decision {
  id: number;
  action: Exclude<Action, "DeclareAlive">;
  message: string;
  /** Repeats inside the advisory cooldown never reach the executor. */
  throttled: boolean;
}
interface Review {
  t: number;
  n: number;
  silence: number;
  ratio: number;
  posterior: [number, number, number];
  losses: Record<Action, number>;
  action: Action;
  state: Liveness;
  next: number | null;
  decision: Decision | null;
}

const fmt1 = (x: number) => x.toFixed(1);
const fmt2 = (x: number) => x.toFixed(2);

/** evaluate_liveness for the quiet agent: likelihoods from silence/rhythm, posterior update, cheapest action. */
function buildReviews(lane: Lane): Review[] {
  const last = lane.pulses[lane.pulses.length - 1];
  const st = lane.stats[lane.stats.length - 1];
  const reviews: Review[] = [];
  let post: [number, number, number] = [...PRIOR];
  let state: Liveness = "Alive";
  // The operator loop wakes when the review is due; its tick lands a moment after the limit.
  let t = last + st.limit + 0.25;
  let id = 412;
  let lastAdvisory = Number.NEGATIVE_INFINITY;
  for (let n = 1; state !== "Dead" && n < 60; n++) {
    const silence = t - last;
    const ratio = silence / Math.max(st.eff, 1);
    const alive = Math.max(Math.exp(-ratio * 0.5), 0.01);
    const flaky = Math.max(Math.exp(-ratio * 0.1), 0.05);
    const dead = 1 - alive;
    const raw = [post[0] * alive ** ALPHA, post[1] * flaky ** ALPHA, post[2] * dead ** ALPHA].map((p) => Math.max(p, 1e-10));
    const total = raw[0] + raw[1] + raw[2];
    post = [raw[0] / total, raw[1] / total, raw[2] / total];
    const losses = Object.fromEntries(
      ACTIONS.map((a) => [a, LOSS[a][0] * post[0] + LOSS[a][1] * post[1] + LOSS[a][2] * post[2]]),
    ) as Record<Action, number>;
    // choose_action: first strictly cheaper action wins, in declaration order.
    let best: Action = "DeclareAlive";
    let bestLoss = Number.POSITIVE_INFINITY;
    let runnerUp = Number.POSITIVE_INFINITY;
    for (const a of ACTIONS) {
      if (losses[a] < bestLoss) {
        runnerUp = bestLoss;
        bestLoss = losses[a];
        best = a;
      } else if (losses[a] < runnerUp) runnerUp = losses[a];
    }
    if (best === "Suspect") state = "Flaky";
    if (best === "ReleaseReservations") state = "Dead";
    let decision: Decision | null = null;
    if (best !== "DeclareAlive") {
      // EvidenceLedger records only interventions; AtcDecisionRecord::format_message, atc_engine.rs:634.
      const evidence = `silence ${Math.floor(silence)}s (avg ${Math.floor(st.eff)}s, ${fmt1(ratio)}σ)`;
      const message = [
        `[ATC Decision #${id}] ${best} on ${QUIET_NAME}.`,
        `Evidence: ${evidence}.`,
        `Posterior: P(Alive)=${fmt2(post[0])}, P(Flaky)=${fmt2(post[1])}, P(Dead)=${fmt2(post[2])}.`,
        `Expected loss: ${fmt1(bestLoss)} (runner-up: ${fmt1(runnerUp)}).`,
      ].join("\n");
      let throttled = false;
      if (best === "Suspect") {
        throttled = t - lastAdvisory < ADVISORY_COOLDOWN;
        if (!throttled) lastAdvisory = t;
      }
      decision = { id, action: best, message, throttled };
      id += 1;
    }
    const step = state === "Flaky" ? PROBE_INTERVAL / 2 : PROBE_INTERVAL / 4;
    reviews.push({ t, n, silence, ratio, posterior: post, losses, action: best, state, next: state === "Dead" ? null : t + step, decision });
    t += step;
  }
  return reviews;
}

const QUIET_LANE = buildLane(AGENTS[QUIET], Number.POSITIVE_INFINITY);
const REVIEWS = buildReviews(QUIET_LANE);
const RELEASE_T = REVIEWS[REVIEWS.length - 1].t;
const LOOP_END = RELEASE_T + HOLD;
const LANES: Lane[] = AGENTS.map((a, i) => (i === QUIET ? QUIET_LANE : buildLane(a, LOOP_END)));
const QUIET_STAT = QUIET_LANE.stats[QUIET_LANE.stats.length - 1];
/** The quiet agent's limit is plain mean + 3σ here (its gaps are not long-tailed), so the line is labelled 3σ. */
const QUIET_LIMIT_LABEL = Math.abs(QUIET_STAT.limit - QUIET_STAT.normal) < 0.01 ? "3σ" : "limit";

/* Every pulse and review in time order, and the scene after each one. */
type Ev = { t: number; agent: number; pulse: number } | { t: number; review: number };
const EVENTS: Ev[] = [
  ...LANES.flatMap((lane, agent) => lane.pulses.map((t, pulse) => ({ t, agent, pulse }))),
  ...REVIEWS.map((r, review) => ({ t: r.t, review })),
].sort((a, b) => a.t - b.t);
const EV_T = EVENTS.map((e) => e.t);
interface Snap {
  last: number[];
  review: number;
}
const SNAPS: Snap[] = [];
{
  let cur: Snap = { last: AGENTS.map(() => -1), review: -1 };
  for (const e of EVENTS) {
    cur = "review" in e ? { ...cur, review: e.review } : { ...cur, last: cur.last.map((v, i) => (i === e.agent ? e.pulse : v)) };
    SNAPS.push(cur);
  }
}
function indexAt(t: number): number {
  let lo = 0;
  let hi = EV_T.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (EV_T[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
const K_START = indexAt(0);
const FIRST_SUSPECT = REVIEWS.findIndex((r) => r.action === "Suspect");
/** With reduced motion the replay rests on the first Suspect decision. */
const T_REST = REVIEWS[FIRST_SUSPECT].t;

/* ================================================================================================
   Executor modes: the same decisions, different side effects (execute_atc_effect, lib.rs:9672).
   ================================================================================================ */

type Mode = "shadow" | "dry_run" | "canary" | "live";
const MODES: Mode[] = ["shadow", "dry_run", "canary", "live"];
const MODE_NOTE: Record<Mode, string> = {
  shadow: "observes and decides, then counts each effect as atc.shadow.would_insert. No mail, no releases. The default.",
  dry_run: "decides the same way and lists every suppressed effect in the operator snapshot.",
  canary: "sends advisories and probes as real mail, and never force-releases a reservation.",
  live: "executes every effect, including the release of a dead agent's reservations.",
};
interface Outcome {
  kind: "executed" | "suppressed" | "throttled";
  status: string;
  verb: string;
}
function outcome(d: Decision, mode: Mode): Outcome {
  if (d.throttled)
    return { kind: "throttled", status: "throttled:liveness_monitoring", verb: "inside the 300 s advisory cooldown, so no second mail" };
  if (d.action === "Suspect") {
    if (mode === "shadow") return { kind: "suppressed", status: "suppressed:executor_mode_shadow", verb: `would mail ${QUIET_NAME} an advisory` };
    if (mode === "dry_run") return { kind: "suppressed", status: "suppressed:executor_mode_dry_run", verb: `would mail ${QUIET_NAME} an advisory` };
    return { kind: "executed", status: "executed", verb: `advisory mailed to ${QUIET_NAME}` };
  }
  if (mode === "shadow") return { kind: "suppressed", status: "suppressed:executor_mode_shadow", verb: `would release ${QUIET_NAME}'s file leases` };
  if (mode === "dry_run") return { kind: "suppressed", status: "suppressed:executor_mode_dry_run", verb: `would release ${QUIET_NAME}'s file leases` };
  if (mode === "canary") return { kind: "suppressed", status: "suppressed:executor_mode_canary_release", verb: "canary never force-releases, so the leases stay" };
  return { kind: "executed", status: "executed", verb: `${QUIET_NAME}'s file leases released for the others` };
}

/* ================================================================================================
   Drawing helpers.
   ================================================================================================ */

const pct = (t: number) => `${(t / SPAN) * 100}%`;
const shift = (t: number) => `translateX(${(NOW - t / SPAN) * 100}%)`;
const row = (i: number) => `calc((${i} + 0.5) * var(--row))`;
function clock(t: number): string {
  const secs = Math.max(0, Math.floor(14 * 3600 + t));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const sec = secs % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
/** Expected loss on a log axis from 0.1 to 100. */
const logFrac = (v: number) => Math.min(1, Math.max(0.02, (Math.log10(Math.max(v, 0.1)) + 1) / 3));
const lossText = (v: number) => (v < 10 ? fmt2(v) : fmt1(v));
const GLOSS: Record<Action, string> = {
  DeclareAlive: "keep waiting",
  Suspect: "mark Flaky, mail an advisory",
  ReleaseReservations: "free its file leases",
};

function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const motionSnapshot = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const motionServer = () => false;

export default function AtcRadar() {
  const reduced = useSyncExternalStore(subscribeMotion, motionSnapshot, motionServer);
  const [k, setK] = useState(K_START);
  const [mode, setMode] = useState<Mode>("shadow");
  const [paused, setPaused] = useState(false);
  const [stepped, setStepped] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const pastRef = useRef<HTMLDivElement>(null);
  const futureRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const silenceRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const tRef = useRef(0);
  const kRef = useRef(K_START);

  // Reduced motion rests on a fixed frame until the reader steps.
  const resting = reduced && !stepped;
  const shownK = resting ? indexAt(T_REST) : k;
  const running = onScreen && !tabHidden && !paused && !reduced;

  /** Moves the lanes and the clocks to scene time t; no React state. */
  const paint = useCallback((t: number, at: number) => {
    const tr = shift(t);
    if (pastRef.current) pastRef.current.style.transform = tr;
    if (futureRef.current) futureRef.current.style.transform = tr;
    if (clockRef.current) clockRef.current.textContent = clock(t);
    const snap = SNAPS[at];
    LANES.forEach((lane, i) => {
      const el = silenceRefs.current[i];
      if (el) el.textContent = `${Math.max(0, Math.floor(t - lane.pulses[snap.last[i]]))} s`;
    });
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "80px" });
    io.observe(el);
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // At rest (reduced motion before any step), draw the resting frame.
  useLayoutEffect(() => {
    if (resting) paint(T_REST, indexAt(T_REST));
  }, [resting, paint]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let prev = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 100) / 1000;
      prev = now;
      let t = tRef.current + dt * SPEED;
      if (t > LOOP_END) t = 0;
      tRef.current = t;
      const at = indexAt(t);
      if (at !== kRef.current) {
        kRef.current = at;
        setK(at);
      }
      paint(t, at);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, paint]);

  function stepToNextReview() {
    const from = resting ? T_REST : tRef.current;
    const next = REVIEWS.find((r) => r.t > from + 0.01);
    const t = next ? next.t : 0;
    tRef.current = t;
    const at = indexAt(t);
    kRef.current = at;
    setK(at);
    setStepped(true);
    setPaused(true);
    paint(t, at);
  }

  const snap = SNAPS[shownK];
  const tEv = EV_T[shownK];
  const review = snap.review >= 0 ? REVIEWS[snap.review] : null;
  const decisions = REVIEWS.slice(0, snap.review + 1)
    .map((r) => r.decision)
    .filter((d): d is Decision => d !== null);
  const latest = decisions.slice(-3).reverse();
  const post = review ? review.posterior : PRIOR;
  const losses =
    review?.losses ??
    (Object.fromEntries(ACTIONS.map((a) => [a, LOSS[a][0] * PRIOR[0] + LOSS[a][1] * PRIOR[1] + LOSS[a][2] * PRIOR[2]])) as Record<Action, number>);
  const best = review?.action ?? "DeclareAlive";
  const state: Liveness = review?.state ?? "Alive";
  const released = state === "Dead" && mode === "live";

  const headline = !review
    ? `${QUIET_NAME} is inside its rhythm: waiting costs least.`
    : best === "DeclareAlive"
      ? "Past its 3σ line, but waiting is still the cheapest choice."
      : best === "Suspect"
        ? "Suspect is now cheapest: mark it Flaky and mail it an advisory."
        : "Releasing its file leases is now the cheapest choice.";

  return (
    <Figure
      title="ATC watches five agents"
      tag="Expected-loss decisions"
      live
      foot={
        <>
          ATC&apos;s liveness rules from <code>atc_engine.rs</code> (learned rhythm, the k&nbsp;=&nbsp;3 limit, the posterior
          update and the default loss matrix) and executor statuses from <code>lib.rs</code>, run in your browser on five
          simulated agents at 40× speed.
        </>
      }
    >
      <div className={s.root} ref={rootRef}>
        <div className={s.bar}>
          <div className={`seg ${s.modeSeg}`} role="group" aria-label="ATC executor mode (AM_ATC_EXECUTOR_MODE)">
            {MODES.map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
                {m}
              </button>
            ))}
          </div>
          <div className={s.play}>
            <button
              type="button"
              className={s.btn}
              onClick={() => setPaused((p) => !p)}
              disabled={reduced}
              aria-label={reduced ? "Replay paused for reduced motion" : paused ? "Play the replay" : "Pause the replay"}
            >
              {paused || reduced ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              {paused || reduced ? "Play" : "Pause"}
            </button>
            <button type="button" className={s.btn} onClick={stepToNextReview}>
              <SkipForward aria-hidden="true" />
              Next review
            </button>
            <span className={s.clock} aria-hidden="true">
              <span ref={clockRef}>{clock(0)}</span> <b>×{SPEED}</b>
            </span>
          </div>
        </div>
        <p className={s.modeNote}>
          <b>{mode}</b> {MODE_NOTE[mode]}
        </p>

        <div className={s.lanes}>
          {AGENTS.map((a, i) => {
            const st = LANES[i].stats[snap.last[i]];
            const over = i === QUIET && review !== null;
            return (
              <div key={a.name} style={{ display: "contents", "--a": a.colour } as CSSProperties}>
                <div className={s.who} style={{ gridRow: i + 1 }}>
                  <b>{a.name}</b>
                  <span>{a.program}</span>
                </div>
                <div
                  className={`${s.stat} ${over ? (state === "Dead" ? s.dead : s.alarm) : ""}`}
                  style={{ gridRow: i + 1 }}
                  aria-hidden="true"
                >
                  <span
                    ref={(el) => {
                      silenceRefs.current[i] = el;
                    }}
                  >
                    {Math.max(0, Math.floor(0 - LANES[i].pulses[SNAPS[K_START].last[i]]))} s
                  </span>
                  <small>{i === QUIET && state === "Dead" ? (released ? "released" : "Dead") : `limit ${Math.round(st.limit)} s`}</small>
                </div>
              </div>
            );
          })}

          <div className={s.tracks} aria-hidden="true">
            <div className={`${s.layer} ${s.past}`}>
              <div className={s.move} ref={pastRef} style={{ transform: shift(0) }}>
                {AGENTS.map((a, i) => {
                  const lane = LANES[i];
                  const li = snap.last[i];
                  const lastT = lane.pulses[li];
                  const st = lane.stats[li];
                  const shown: number[] = [];
                  for (let p = li; p >= 0 && lane.pulses[p] > tEv - SPAN; p--) shown.push(lane.pulses[p]);
                  return (
                    <div key={a.name} style={{ "--a": a.colour } as CSSProperties}>
                      <i className={s.base} style={{ top: row(i) }} />
                      <i className={s.quiet} style={{ top: row(i), left: pct(lastT), width: pct(st.limit) }} />
                      <i className={s.over} style={{ top: row(i), left: pct(lastT + st.limit) }} />
                      {shown.map((t, j) => (
                        <i key={t} className={`${s.pulse} ${j === 0 ? s.latest : ""}`} style={{ top: row(i), left: pct(t) }} />
                      ))}
                    </div>
                  );
                })}
                <div style={{ "--a": AGENTS[QUIET].colour } as CSSProperties}>
                  {REVIEWS.slice(0, snap.review + 1).map((r) => (
                    <i key={r.n} className={s.review} style={{ top: row(QUIET), left: pct(r.t) }} />
                  ))}
                  {REVIEWS.slice(0, snap.review + 1).map((r) => {
                    if (!r.decision || r.decision.throttled) return null;
                    const o = outcome(r.decision, mode);
                    const Icon = r.action === "Suspect" ? Mail : Unlock;
                    return (
                      <span
                        key={r.n}
                        className={`${s.mark} ${o.kind === "executed" ? "" : s.held}`}
                        style={{ top: row(QUIET), left: pct(r.t) }}
                      >
                        <Icon />
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className={s.layer}>
              <div className={s.move} ref={futureRef} style={{ transform: shift(0) }}>
                {AGENTS.map((a, i) => {
                  const lane = LANES[i];
                  const li = snap.last[i];
                  const lastT = lane.pulses[li];
                  const st = lane.stats[li];
                  if (i === QUIET && state === "Dead") return null;
                  return (
                    <div key={a.name} style={{ "--a": a.colour } as CSSProperties}>
                      <i className={s.expect} style={{ top: row(i), left: pct(lastT + st.eff) }} />
                      <i className={s.limit} style={{ top: row(i), left: pct(lastT + st.limit) }}>
                        {i === QUIET && <em>{QUIET_LIMIT_LABEL}</em>}
                      </i>
                    </div>
                  );
                })}
              </div>
            </div>
            <i className={s.nowLine} />
          </div>
          <div className={s.axis} aria-hidden="true">
            {[-600, -300, 0, 180].map((d) => (
              <span
                key={d}
                className={d === 0 ? s.nowTick : d === -300 ? "" : s.edge}
                style={{ left: `${(NOW + d / SPAN) * 100}%` }}
              >
                {d === 0 ? "now" : `${d > 0 ? "+" : "−"}${Math.abs(d) / 60} min`}
              </span>
            ))}
          </div>
        </div>

        <div className={s.panels}>
          <section className={s.panel} aria-label={`How ATC prices its choices for ${QUIET_NAME}`}>
            <div className={s.panelHead}>
              <h4>{QUIET_NAME}, as ATC sees it</h4>
              <span className={s.state} data-s={state}>
                {state}
              </span>
            </div>
            <dl className={s.facts}>
              <dt>Rhythm</dt>
              <dd>
                <b>{Math.round(QUIET_STAT.eff)} s</b> ± {fmt1(QUIET_STAT.std)} s, from {QUIET_STAT.gaps} gaps
              </dd>
              <dt>3σ limit</dt>
              <dd>
                <b>{Math.round(QUIET_STAT.limit)} s</b> = {Math.round(QUIET_STAT.eff)} + 3 × {fmt1(QUIET_STAT.std)}
              </dd>
              <dt>Review</dt>
              <dd>
                {review ? (
                  <>
                    <b>#{review.n}</b> · {Math.floor(review.silence)} s silent, {fmt1(review.ratio)}×
                  </>
                ) : (
                  `when silence passes ${Math.round(QUIET_STAT.limit)} s`
                )}
              </dd>
            </dl>
            <p className={s.sub}>
              <span>Posterior</span>
              <span>P(state | silence)</span>
            </p>
            <div className={s.post} role="img" aria-label={`Alive ${Math.round(post[0] * 100)}%, Flaky ${Math.round(post[1] * 100)}%, Dead ${Math.round(post[2] * 100)}%`}>
              <i className={s.pAlive} style={{ transform: `scaleX(${post[0]})` }} />
              <i className={s.pFlaky} style={{ transform: `translateX(${post[0] * 100}%) scaleX(${post[1]})` }} />
              <i className={s.pDead} style={{ transform: `translateX(${(post[0] + post[1]) * 100}%) scaleX(${post[2]})` }} />
            </div>
            <p className={s.postKey}>
              <span style={{ "--k": "var(--ok)" } as CSSProperties}>Alive {fmt2(post[0])}</span>
              <span style={{ "--k": "var(--chapter)" } as CSSProperties}>Flaky {fmt2(post[1])}</span>
              <span style={{ "--k": "var(--refuse)" } as CSSProperties}>Dead {fmt2(post[2])}</span>
            </p>
            <p className={s.sub}>
              <span>Expected loss</span>
              <span>
                <span className={s.wide}>Σ L(a, s) P(s), </span>log scale
              </span>
            </p>
            <ul className={s.losses}>
              {ACTIONS.map((a) => (
                <li key={a} className={`${s.loss} ${a === best ? s.best : ""}`}>
                  <span>
                    <b>{a}</b>
                    <small>{GLOSS[a]}</small>
                  </span>
                  <span className={s.lossTrack}>
                    <i style={{ transform: `scaleX(${logFrac(losses[a])})` }} />
                  </span>
                  <span className={s.lossVal}>{lossText(losses[a])}</span>
                </li>
              ))}
            </ul>
            <p className={s.note}>{headline}</p>
          </section>

          <section className={s.panel} aria-label="Evidence ledger">
            <div className={s.panelHead}>
              <h4>Evidence ledger</h4>
              <span className={s.state}>{decisions.length} recorded</span>
            </div>
            <ol className={s.ledger}>
              {latest.length === 0 && (
                <li className={s.empty}>
                  Nothing yet. ATC writes a decision here only when an action other than DeclareAlive wins, with the
                  evidence, the posterior and the runner-up&apos;s cost.
                </li>
              )}
              {latest.map((d, j) => {
                const o = outcome(d, mode);
                return (
                  <li key={d.id} className={`${s.entry} ${j === 0 ? s.fresh : ""}`}>
                    <div className={s.entryHead}>
                      <span>
                        <b>#{d.id}</b> {d.action}
                      </span>
                      <span className={s.status} data-k={o.kind} title={o.status}>
                        {o.status}
                      </span>
                    </div>
                    {j === 0 ? <pre>{d.message}</pre> : null}
                  </li>
                );
              })}
            </ol>
            <p className={s.note}>
              {latest.length > 0
                ? `#${latest[0].id}: ${outcome(latest[0], mode).verb}.`
                : "The same decisions in every mode; the mode decides what happens to them."}
            </p>
          </section>
        </div>
      </div>
    </Figure>
  );
}
