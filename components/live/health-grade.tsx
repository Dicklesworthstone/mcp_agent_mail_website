"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { LiveTile } from "./tile";
import { latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { Say } from "./say";
import s from "./health-grade.module.css";

const MIN = 60;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** agent_health.rs's five signals, in its order, with their labels and weights (basis points). */
const SIGNALS = [
  { kind: "ack_discipline", label: "Ack discipline", weight: 3000, colour: "var(--k-cyan)" },
  { kind: "reservation_discipline", label: "Reservation discipline", weight: 2500, colour: "var(--k-green)" },
  { kind: "contact_policy_compliance", label: "Contact policy", weight: 1500, colour: "var(--k-blue)" },
  { kind: "response_time", label: "Response time", weight: 1500, colour: "var(--k-amber)" },
  { kind: "activity_recency", label: "Activity recency", weight: 1500, colour: "var(--a-purple)" },
] as const;
type Grade = "a" | "b" | "c" | "d" | "f";
const GRADE_COLOUR: Record<Grade, string> = {
  a: "var(--ok)",
  b: "var(--k-teal)",
  c: "var(--k-orange)",
  d: "var(--k-coral)",
  f: "var(--refuse)",
};
/** AgentHealthGrade::from_score's bands, as [grade, lowest score, next band's lowest]. */
const BANDS: [Grade, number, number][] = [
  ["f", 0, 40],
  ["d", 40, 60],
  ["c", 60, 75],
  ["b", 75, 90],
  ["a", 90, 100],
];
const LADDER = [...BANDS].reverse();

/** How long ago the agent last did anything; the slider walks these steps (seconds). */
const AGES = [2 * MIN, 20 * MIN, HOUR, 5 * HOUR, DAY, 3 * DAY, 6 * DAY, 9 * DAY, 13 * DAY, 16 * DAY, 20 * DAY, 24 * DAY, 28 * DAY, 33 * DAY, 45 * DAY];
const ago = (sec: number) =>
  sec < HOUR ? `${sec / MIN} min ago` : sec < DAY ? `${sec / HOUR} h ago` : `${sec / DAY} day${sec === DAY ? "" : "s"} ago`;

/** Five agents over the 30-day window `am robot agents --health` scores. */
interface Agent {
  id: string;
  name: string;
  colour: string;
  /** Ack-required deliveries the agent acknowledged, and the share of those past the 30-minute mark. */
  answered: number;
  late: number;
  pending: number;
  /** Reservations: clean, released late, expired, still active. */
  leases: [number, number, number, number];
  /** Deliveries that respected the recipient's contact policy, and violations; null when none were evaluated. */
  contact: [number, number] | null;
  age: number;
  decisions: number;
}
const AGENTS: Agent[] = [
  { id: "Model citizen", name: "GreenCastle", colour: "var(--a-green)", answered: 48, late: 4, pending: 1, leases: [31, 0, 0, 2], contact: [64, 0], age: 0, decisions: 3 },
  { id: "Slow to ack", name: "BlueLake", colour: "var(--a-blue)", answered: 40, late: 60, pending: 6, leases: [12, 1, 0, 1], contact: [30, 0], age: 1, decisions: 4 },
  { id: "Lease hoarder", name: "RedStone", colour: "var(--a-red)", answered: 30, late: 10, pending: 1, leases: [3, 5, 9, 11], contact: [18, 3], age: 2, decisions: 9 },
  { id: "Gone quiet", name: "GoldFox", colour: "var(--a-gold)", answered: 14, late: 7, pending: 12, leases: [8, 0, 3, 0], contact: null, age: 13, decisions: 2 },
  { id: "Brand new", name: "SilverOtter", colour: "var(--a-silver)", answered: 0, late: 0, pending: 0, leases: [0, 0, 0, 1], contact: null, age: 0, decisions: 0 },
];

/**
 * A median the counts allow: on-time acks land between 30 s and 30 min after delivery, late ones
 * between 30 min and 48 h (log-uniform), so the p50 passes 30 min exactly when half are late.
 */
function p50(answered: number, late: number): number {
  const f = late / answered;
  return Math.round(late * 2 <= answered ? 30 * 60 ** (0.5 / (1 - f)) : 1800 * 96 ** ((f - 0.5) / f));
}

/** AgentHealthInputs, in microseconds as the product counts them. */
function inputsOf(a: Agent, latePct: number, age: number) {
  const late = Math.round((a.answered * latePct) / 100);
  return {
    ack_on_time_count: a.answered - late,
    ack_late_count: late,
    ack_pending_count: a.pending,
    ack_p50_latency_micros: a.answered ? p50(a.answered, late) * 1e6 : null,
    reservation_clean_count: a.leases[0],
    reservation_late_release_count: a.leases[1],
    reservation_expired_count: a.leases[2],
    reservation_active_count: a.leases[3],
    contact_policy_respected_count: a.contact?.[0] ?? null,
    contact_policy_violation_count: a.contact?.[1] ?? null,
    last_active_age_micros: AGES[age]! * 1e6,
    decision_count: a.decisions,
  };
}

interface Metric {
  kind: (typeof SIGNALS)[number]["kind"];
  available: boolean;
  raw_score: number;
  weight_bp: number;
  evidence: string;
}
interface Card {
  score: number;
  grade: Grade;
  observed_weight_bp: number;
  decision_count: number;
  metrics: Metric[];
}

/** The ring: 100 points around, filled from twelve o'clock by each available signal's share of the score. */
const R = 50;
function arcsOf(card: Card) {
  const arcs: { colour: string; start: number; len: number }[] = [];
  let at = 0;
  card.metrics.forEach((m, i) => {
    if (!m.available || card.observed_weight_bp === 0) return;
    const len = (m.raw_score * m.weight_bp) / card.observed_weight_bp;
    if (len > 0) arcs.push({ colour: SIGNALS[i]!.colour, start: at, len });
    at += len;
  });
  return arcs;
}

/** A point on the ring at `score`, rounded so the server's and the browser's trigonometry agree. */
const ringAt = (score: number, r: number) => {
  const t = (score / 100) * 2 * Math.PI;
  return [Math.round((70 + r * Math.sin(t)) * 100) / 100, Math.round((70 - r * Math.cos(t)) * 100) / 100] as const;
};

export default function HealthGrade() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const uid = useId();
  const [agent, setAgent] = useState(AGENTS[0]!);
  const [latePct, setLatePct] = useState(agent.late);
  const [age, setAge] = useState(agent.age);
  const pick = (a: Agent) => {
    setAgent(a);
    setLatePct(a.late);
    setAge(a.age);
  };

  const state = useEngine<{ cards: Card[] }>("health.grade", { inputs: inputsOf(agent, latePct, age) }, near);
  const card = latest(state)?.cards[0];
  const error = state.status === "error" ? state.error : null;
  const grade = card?.grade;
  const gColour = grade ? GRADE_COLOUR[grade] : "var(--line-3)";
  const observed = card?.observed_weight_bp ?? 10000;
  const attention = grade === "c" || grade === "d" || grade === "f";
  const lateCount = Math.round((agent.answered * latePct) / 100);

  const arcs = card ? arcsOf(card) : [];

  return (
    <LiveTile
      ref={ref}
      area="Agents"
      colour="var(--k-teal)"
      title="A report card for every agent"
      blurb="compute_agent_health weighs five signals from the last 30 days into one grade, with the evidence for each. Pick an agent, then drag."
      sources={["core/agent_health.rs"]}
      ms={latest(state)?.ms ?? null}
      busy={state.status === "loading"}
      error={error}
      controls={
        <>
          <div className={s.presets} role="group" aria-label="Agent">
            {AGENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={s.preset}
                aria-pressed={a === agent}
                style={{ "--a": a.colour } as CSSProperties}
                onClick={() => pick(a)}
              >
                {a.id}
              </button>
            ))}
          </div>
          <label className={s.slider} htmlFor={`${uid}-late`}>
            <span className={s.sliderHead}>
              <span>Acks past 30 min</span>
              <b>{agent.answered ? `${latePct}% · ${lateCount} of ${agent.answered}` : "none yet"}</b>
            </span>
            <input
              id={`${uid}-late`}
              type="range"
              min={0}
              max={100}
              step={5}
              value={latePct}
              disabled={!agent.answered}
              aria-valuetext={`${latePct}% acknowledged after 30 minutes, ${lateCount} of ${agent.answered}`}
              style={{ "--pct": `${latePct}%` } as CSSProperties}
              onChange={(e) => setLatePct(Number(e.target.value))}
            />
          </label>
          <label className={s.slider} htmlFor={`${uid}-age`}>
            <span className={s.sliderHead}>
              <span>Last active</span>
              <b>{ago(AGES[age]!)}</b>
            </span>
            <input
              id={`${uid}-age`}
              type="range"
              min={0}
              max={AGES.length - 1}
              step={1}
              value={age}
              aria-valuetext={`Last active ${ago(AGES[age]!)}`}
              style={{ "--pct": `${(age / (AGES.length - 1)) * 100}%` } as CSSProperties}
              onChange={(e) => setAge(Number(e.target.value))}
            />
          </label>
        </>
      }
      stats={[
        { label: "Score", value: card ? `${card.score} / 100` : "–", hot: true },
        { label: "Weight seen", value: card ? `${observed / 100}%` : "–" },
        { label: "Attention", value: card ? (attention ? "Needed" : "None") : "–", hot: attention },
      ]}
    >
      <div className={s.stage}>
        <p className={s.who} style={{ "--a": agent.colour } as CSSProperties}>
          <span>
            <i aria-hidden="true" />
            <b>{agent.name}</b> <em>{agent.id.toLowerCase()}</em>
          </span>
          {card && attention ? <span className={s.flag}>needs attention</span> : <span className={s.window}>30-day window</span>}
        </p>
        <div className={s.body}>
          <div className={s.gauge} style={{ "--g": gColour } as CSSProperties}>
            <svg
              viewBox="0 0 140 140"
              role="img"
              aria-label={card ? `Grade ${card.grade.toUpperCase()}, ${card.score} of 100 points` : "Grade pending"}
            >
              <circle cx={70} cy={70} r={R} className={s.track} />
              <g transform="rotate(-90 70 70)">
                {arcs.map((a) => (
                  <circle
                    key={a.colour}
                    cx={70}
                    cy={70}
                    r={R}
                    pathLength={100}
                    className={s.arc}
                    style={{ color: a.colour }}
                    strokeDasharray={`${Math.max(a.len - 0.7, 0.2)} ${100 - Math.max(a.len - 0.7, 0.2)}`}
                    strokeDashoffset={-a.start}
                  />
                ))}
              </g>
              {BANDS.slice(1).map(([g, lo]) => {
                const [x1, y1] = ringAt(lo, R - 8);
                const [x2, y2] = ringAt(lo, R + 8);
                return <line key={g} x1={x1} y1={y1} x2={x2} y2={y2} className={s.tick} />;
              })}
              {BANDS.map(([g, lo, hi]) => {
                const [x, y] = ringAt((lo + hi) / 2, R + 14);
                return (
                  <text key={g} x={x} y={y} className={`${s.band} ${g === grade ? s.on : ""}`} style={{ "--b": GRADE_COLOUR[g] } as CSSProperties}>
                    {g.toUpperCase()}
                  </text>
                );
              })}
              <text x={70} y={61} className={s.letter}>
                {grade ? grade.toUpperCase() : "–"}
              </text>
              <text x={70} y={101} className={s.score}>
                {card ? card.score : "··"}
                <tspan className={s.of}> /100</tspan>
              </text>
            </svg>
            <p className={s.decisions}>
              {card ? `${card.decision_count} ATC decision${card.decision_count === 1 ? "" : "s"}` : " "}
            </p>
          </div>
          <div className={s.ladder}>
            <ul aria-label="Grade bands">
              {LADDER.map(([g, lo, hi]) => (
                <li key={g} className={g === grade ? s.on : undefined} style={{ "--b": GRADE_COLOUR[g] } as CSSProperties}>
                  <b>{g.toUpperCase()}</b>
                  <span>
                    {lo}–{hi === 100 ? 100 : hi - 1}
                  </span>
                  {g === grade && card && <em>{card.score}</em>}
                </li>
              ))}
            </ul>
            <p>C or below: needs attention</p>
          </div>
          <ul className={s.metrics} aria-label="The five signals">
            {SIGNALS.map((sig, i) => {
              const m = card?.metrics[i];
              const off = m ? !m.available : false;
              return (
                <li key={sig.kind} className={off ? s.off : undefined} style={{ "--m": sig.colour } as CSSProperties}>
                  <p className={s.mHead}>
                    <i aria-hidden="true" />
                    <span className={s.mLabel}>{sig.label}</span>
                    <span className={s.weight}>{sig.weight / 100}%</span>
                    <b>{m ? (m.available ? m.raw_score : "n/a") : "··"}</b>
                  </p>
                  <span className={s.bar} aria-hidden="true">
                    <i style={{ transform: `scaleX(${m?.available ? m.raw_score / 100 : 0})` }} />
                  </span>
                  <p className={s.evidence}>{m ? m.evidence : " "}</p>
                </li>
              );
            })}
          </ul>
        </div>
        <Say
          text={card ? `${agent.name}: grade ${card.grade.toUpperCase()}, score ${card.score} of 100${attention ? ", needs attention" : ""}.` : ""}
        />
      </div>
    </LiveTile>
  );
}
