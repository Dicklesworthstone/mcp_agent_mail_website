import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import s from "./health-cards.module.css";

/*
 * The scorer below is compute_agent_health from mcp_agent_mail_rust
 * crates/mcp-agent-mail-core/src/agent_health.rs:167-370, ported line for line: the weights in
 * basis points, ratio scores rounded half up, the response-time and recency ladders, renormalising
 * over the metrics that have evidence, and the A-F bands (docs/AGENT_HEALTH_SCORING.md). The
 * inputs are a plausible 30-day window for five agents; every score, grade and evidence string on
 * the cards is computed from them, not typed in.
 */

const MIN = 60;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** AgentHealthInputs (agent_health.rs:93-107), in seconds instead of microseconds. */
interface Inputs {
  ackOnTime: number;
  ackLate: number;
  ackPending: number;
  ackP50: number | null;
  resClean: number;
  resLate: number;
  resExpired: number;
  resActive: number;
  contactRespected: number | null;
  contactViolations: number | null;
  lastActiveAge: number | null;
  decisions: number;
}

type Kind = "ack" | "reservation" | "contact" | "response" | "recency";
/** Labels and weights in basis points, agent_health.rs:9-13 and 33-53. */
const METRICS: { kind: Kind; label: string; weight: number }[] = [
  { kind: "ack", label: "Ack discipline", weight: 3000 },
  { kind: "reservation", label: "Reservation discipline", weight: 2500 },
  { kind: "contact", label: "Contact policy", weight: 1500 },
  { kind: "response", label: "Response time", weight: 1500 },
  { kind: "recency", label: "Activity recency", weight: 1500 },
];

interface Metric {
  kind: Kind;
  label: string;
  weight: number;
  available: boolean;
  score: number;
  evidence: string;
}

/** ratio_score: good/total as a percentage, rounded half up; None when there is no evidence. */
function ratio(good: number, total: number): number | null {
  if (total === 0) return null;
  return Math.min(100, Math.floor((good * 100 + Math.floor(total / 2)) / total));
}
/** latency_score: p50 ack latency bands (≤5m 100, ≤15m 92, ≤30m 84, ≤1h 72, ≤4h 56, ≤24h 32, ≤3d 16, else 0). */
function latency(sec: number): number {
  if (sec <= 5 * MIN) return 100;
  if (sec <= 15 * MIN) return 92;
  if (sec <= 30 * MIN) return 84;
  if (sec <= HOUR) return 72;
  if (sec <= 4 * HOUR) return 56;
  if (sec <= DAY) return 32;
  if (sec <= 3 * DAY) return 16;
  return 0;
}
/** recency_score: ≤7d 100, ≤14d 80, ≤21d 60, ≤30d 40, else 0. */
function recency(sec: number): number {
  if (sec <= 7 * DAY) return 100;
  if (sec <= 14 * DAY) return 80;
  if (sec <= 21 * DAY) return 60;
  if (sec <= 30 * DAY) return 40;
  return 0;
}
/** format_duration: whole seconds, minutes, hours or days. */
function duration(sec: number): string {
  if (sec < MIN) return `${Math.floor(sec)}s`;
  if (sec < HOUR) return `${Math.floor(sec / MIN)}m`;
  if (sec < DAY) return `${Math.floor(sec / HOUR)}h`;
  return `${Math.floor(sec / DAY)}d`;
}

function measure(kind: Kind, x: Inputs): { score: number | null; evidence: string } {
  switch (kind) {
    case "ack": {
      const total = x.ackOnTime + x.ackLate + x.ackPending;
      return {
        score: ratio(x.ackOnTime, total),
        evidence:
          total === 0
            ? "no ack-required deliveries in the scoring window"
            : `${x.ackOnTime} on-time, ${x.ackLate} late, ${x.ackPending} pending`,
      };
    }
    case "reservation": {
      const total = x.resClean + x.resLate + x.resExpired;
      return {
        score: ratio(x.resClean, total),
        evidence:
          total === 0 && x.resActive === 0
            ? "no completed reservations in the scoring window"
            : `${x.resClean} clean, ${x.resLate} late, ${x.resExpired} expired, ${x.resActive} active`,
      };
    }
    case "contact": {
      const known = x.contactRespected !== null && x.contactViolations !== null;
      const r = x.contactRespected ?? 0;
      const v = x.contactViolations ?? 0;
      const score = known ? ratio(r, r + v) : null;
      return {
        score,
        evidence:
          score === null
            ? "no inbound contact-policy evaluations in the scoring window"
            : `${r} compliant deliveries, ${v} violations`,
      };
    }
    case "response":
      return x.ackP50 === null
        ? { score: null, evidence: "no acknowledged deliveries in the scoring window" }
        : { score: latency(x.ackP50), evidence: `p50 ack latency ${duration(x.ackP50)}` };
    case "recency":
      return x.lastActiveAge === null
        ? { score: 0, evidence: "never active" }
        : { score: recency(x.lastActiveAge), evidence: `last active ${duration(x.lastActiveAge)}` };
  }
}

type Grade = "A" | "B" | "C" | "D" | "F";
/** AgentHealthGrade::from_score. */
function grade(score: number): Grade {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

function scorecard(x: Inputs) {
  const metrics: Metric[] = METRICS.map((m) => {
    const { score, evidence } = measure(m.kind, x);
    return { ...m, available: score !== null, score: score ?? 0, evidence };
  });
  const observed = metrics.filter((m) => m.available).reduce((a, m) => a + m.weight, 0);
  const points = metrics.filter((m) => m.available).reduce((a, m) => a + m.score * m.weight, 0);
  const score = observed === 0 ? 0 : Math.floor((points + Math.floor(observed / 2)) / observed);
  const g = grade(score);
  return { metrics, observed, score, grade: g, attention: g === "C" || g === "D" || g === "F" };
}

/** Five agents over a rolling 30-day window. */
const AGENTS: { name: string; program: string; colour: string; inputs: Inputs }[] = [
  {
    name: "GreenCastle",
    program: "claude-code",
    colour: "var(--a-green)",
    inputs: {
      ackOnTime: 45, ackLate: 2, ackPending: 1, ackP50: 9 * MIN,
      resClean: 31, resLate: 0, resExpired: 0, resActive: 2,
      contactRespected: 64, contactViolations: 0, lastActiveAge: 2 * MIN, decisions: 3,
    },
  },
  {
    name: "GoldFox",
    program: "gemini-cli",
    colour: "var(--a-gold)",
    inputs: {
      ackOnTime: 29, ackLate: 1, ackPending: 0, ackP50: 41 * MIN,
      resClean: 12, resLate: 1, resExpired: 0, resActive: 0,
      contactRespected: 33, contactViolations: 1, lastActiveAge: 26 * MIN, decisions: 2,
    },
  },
  {
    name: "PurpleBear",
    program: "claude-code",
    colour: "var(--a-purple)",
    inputs: {
      ackOnTime: 19, ackLate: 5, ackPending: 2, ackP50: 26 * MIN,
      resClean: 9, resLate: 0, resExpired: 1, resActive: 1,
      contactRespected: null, contactViolations: null, lastActiveAge: 2 * DAY, decisions: 5,
    },
  },
  {
    name: "BlueLake",
    program: "codex-cli",
    colour: "var(--a-blue)",
    inputs: {
      ackOnTime: 31, ackLate: 11, ackPending: 4, ackP50: 48 * MIN,
      resClean: 15, resLate: 3, resExpired: 2, resActive: 1,
      contactRespected: 41, contactViolations: 0, lastActiveAge: HOUR, decisions: 6,
    },
  },
  {
    name: "RedStone",
    program: "claude-code",
    colour: "var(--a-red)",
    inputs: {
      ackOnTime: 20, ackLate: 10, ackPending: 6, ackP50: 5 * HOUR,
      resClean: 14, resLate: 3, resExpired: 4, resActive: 2,
      contactRespected: 27, contactViolations: 2, lastActiveAge: 3 * HOUR, decisions: 14,
    },
  },
];

const CARDS = AGENTS.map((a) => ({ ...a, card: scorecard(a.inputs) })).sort((a, b) => b.card.score - a.card.score);

/** The ladder draws each band at equal width; a score sits proportionally inside its band. */
const BANDS: { g: Grade; lo: number; hi: number }[] = [
  { g: "F", lo: 0, hi: 40 },
  { g: "D", lo: 40, hi: 60 },
  { g: "C", lo: 60, hi: 75 },
  { g: "B", lo: 75, hi: 90 },
  { g: "A", lo: 90, hi: 101 },
];
function ladderAt(score: number): number {
  const i = BANDS.findIndex((b) => score >= b.lo && score < b.hi);
  const b = BANDS[i];
  return ((i + (score - b.lo) / (b.hi - b.lo)) / BANDS.length) * 100;
}
const gradeVar = (g: Grade) => `var(--g${g})`;

export default function HealthCards() {
  const flagged = CARDS.filter((c) => c.card.attention).length;
  return (
    <Figure
      title="Health grades for a working swarm"
      tag="am robot agents --health"
      foot={
        <>
          Scores computed in this page by a line-for-line port of <code>compute_agent_health</code> (
          <code>crates/mcp-agent-mail-core/src/agent_health.rs</code>) from a plausible 30-day window of inputs; evidence
          lines are the strings the drill-down prints.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.ladder} role="img" aria-label={`Grade bands with ${CARDS.map((c) => `${c.name} ${c.card.grade} ${c.card.score}`).join(", ")}`}>
          <div className={s.bands}>
            {BANDS.map((b) => (
              <span key={b.g} style={{ "--g": gradeVar(b.g) } as CSSProperties}>
                <b>{b.g}</b>
              </span>
            ))}
          </div>
          <div className={s.ticks} aria-hidden="true">
            {[0, 40, 60, 75, 90, 100].map((v, i) => (
              <span key={v} style={{ left: `${(i / BANDS.length) * 100}%` }}>
                {v}
              </span>
            ))}
          </div>
          {CARDS.map((c, i) => (
            <span
              key={c.name}
              className={`${s.pin} ${i % 2 === 0 ? s.up : s.down}`}
              style={{ left: `${ladderAt(c.card.score)}%`, "--a": c.colour } as CSSProperties}
              aria-hidden="true"
            >
              <span>
                <i>{c.name} </i>
                <b>{c.card.score}</b>
              </span>
            </span>
          ))}
        </div>
        <p className={s.legend}>
          Each signal scores 0 to 100 over the last 30 days and counts by its weight; a signal with no evidence drops out
          and the rest are reweighted. <b>A</b> is 90 and up, <b>B</b> 75, <b>C</b> 60, <b>D</b> 40. Anything at C or
          below is flagged: {flagged === 1 ? "one agent here" : `${flagged} agents here`}.
        </p>

        <div className={s.cards}>
          {CARDS.map(({ name, program, colour, inputs, card }) => (
            <article
              key={name}
              className={`${s.card} ${card.attention ? s.flag : ""}`}
              style={{ "--a": colour, "--g": gradeVar(card.grade) } as CSSProperties}
              aria-label={`${name}: grade ${card.grade}, score ${card.score}`}
            >
              <div className={s.head}>
                <div className={s.who}>
                  <b>{name}</b>
                  <span>{program}</span>
                </div>
                <div className={s.grade}>
                  <span className={s.letter}>{card.grade}</span>
                  <span className={s.score}>{card.score}</span>
                </div>
              </div>
              <div className={s.stack} aria-hidden="true">
                {card.metrics.map((m) =>
                  m.available ? <i key={m.kind} style={{ width: `${(m.score * m.weight) / card.observed}%` }} /> : null,
                )}
              </div>
              <p className={s.stackNote}>
                <span>points by signal</span>
                <span>{card.observed === 10000 ? "of 100" : `weights over ${card.observed / 100}%`}</span>
              </p>
              <ul className={s.metrics}>
                {card.metrics.map((m) => (
                  <li key={m.kind} className={!m.available ? s.na : m.score < 60 ? s.weak : undefined}>
                    <div className={s.mHead}>
                      <span>{m.label}</span>
                      <em>{m.weight / 100}%</em>
                    </div>
                    <div className={s.mBar}>
                      <span className={s.track}>
                        <i style={{ transform: `scaleX(${m.available ? m.score / 100 : 0})` }} />
                      </span>
                      <span className={s.val}>{m.available ? m.score : "n/a"}</span>
                    </div>
                    <p className={s.ev}>{m.evidence}</p>
                  </li>
                ))}
              </ul>
              <div className={s.foot}>
                <span>
                  {inputs.decisions} ATC decision{inputs.decisions === 1 ? "" : "s"}
                </span>
                {card.attention ? <span className={s.flagChip}>needs attention</span> : <span>badge {card.grade} {card.score}</span>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </Figure>
  );
}
