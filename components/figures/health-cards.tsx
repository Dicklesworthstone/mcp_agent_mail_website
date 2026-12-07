import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import { engineAtBuild } from "@/lib/engine/build-time";
import s from "./health-cards.module.css";

/*
 * Five agents over a rolling 30-day window, graded by compute_agent_health itself
 * (mcp_agent_mail_rust crates/mcp-agent-mail-core/src/agent_health.rs), compiled to WebAssembly:
 * the live lab's engine, run while the page is prerendered. Every score, grade and evidence string
 * on the cards is the product's own answer for these inputs.
 */

const MIN = 60;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** AgentHealthInputs (agent_health.rs), with durations in seconds here and microseconds for the engine. */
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

const micros = (sec: number | null) => (sec === null ? null : Math.round(sec * 1_000_000));
const toEngine = (x: Inputs) => ({
  ack_on_time_count: x.ackOnTime,
  ack_late_count: x.ackLate,
  ack_pending_count: x.ackPending,
  ack_p50_latency_micros: micros(x.ackP50),
  reservation_clean_count: x.resClean,
  reservation_late_release_count: x.resLate,
  reservation_expired_count: x.resExpired,
  reservation_active_count: x.resActive,
  contact_policy_respected_count: x.contactRespected,
  contact_policy_violation_count: x.contactViolations,
  last_active_age_micros: micros(x.lastActiveAge),
  decision_count: x.decisions,
});

type Kind = "ack_discipline" | "reservation_discipline" | "contact_policy_compliance" | "response_time" | "activity_recency";
/** Each signal's `label()` (agent_health.rs:33-39); the engine sends the kind, not the label. */
const LABELS: Record<Kind, string> = {
  ack_discipline: "Ack discipline",
  reservation_discipline: "Reservation discipline",
  contact_policy_compliance: "Contact policy",
  response_time: "Response time",
  activity_recency: "Activity recency",
};

/** AgentHealthScorecard as the engine serialises it (engine/src/health.rs). */
interface EngineCard {
  score: number;
  grade: "a" | "b" | "c" | "d" | "f";
  observed_weight_bp: number;
  decision_count: number;
  metrics: { kind: Kind; available: boolean; raw_score: number; weight_bp: number; evidence: string }[];
}

type Grade = "A" | "B" | "C" | "D" | "F";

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

/** The five scorecards from the engine, highest score first. */
async function gradeAll() {
  const { cards } = await engineAtBuild<{ cards: EngineCard[] }>("health.grade", {
    inputs: AGENTS.map((a) => toEngine(a.inputs)),
  });
  if (cards.length !== AGENTS.length) throw new Error(`health.grade returned ${cards.length} cards for ${AGENTS.length} agents`);
  return AGENTS.map((a, i) => {
    const c = cards[i]!;
    const grade = c.grade.toUpperCase() as Grade;
    return {
      ...a,
      card: {
        score: c.score,
        grade,
        observed: c.observed_weight_bp,
        decisions: c.decision_count,
        // AgentHealthScorecard::needs_attention: grade C or below.
        attention: grade === "C" || grade === "D" || grade === "F",
        metrics: c.metrics.map((m) => ({
          kind: m.kind,
          label: LABELS[m.kind] ?? m.kind,
          weight: m.weight_bp,
          available: m.available,
          score: m.raw_score,
          evidence: m.evidence,
        })),
      },
    };
  }).sort((a, b) => b.card.score - a.card.score);
}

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
  const b = BANDS[i]!;
  return ((i + (score - b.lo) / (b.hi - b.lo)) / BANDS.length) * 100;
}
const gradeVar = (g: Grade) => `var(--g${g})`;

export default async function HealthCards() {
  const cards = await gradeAll();
  const flagged = cards.filter((c) => c.card.attention).length;
  return (
    <Figure
      title="Health grades for a working swarm"
      tag="am robot agents --health"
      foot={
        <>
          Scores from <code>compute_agent_health</code> itself (
          <code>crates/mcp-agent-mail-core/src/agent_health.rs</code>), compiled to WebAssembly and run over a 30-day window
          of inputs; evidence lines are the strings the drill-down prints. Grade your own agent in the live lab above.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.ladder} role="img" aria-label={`Grade bands with ${cards.map((c) => `${c.name} ${c.card.grade} ${c.card.score}`).join(", ")}`}>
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
          {cards.map((c, i) => (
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
          {cards.map(({ name, program, colour, card }) => (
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
                  {card.decisions} ATC decision{card.decisions === 1 ? "" : "s"}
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
