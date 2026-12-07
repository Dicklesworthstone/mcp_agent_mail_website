import type { CSSProperties } from "react";
import s from "./hero-swarm.module.css";

/**
 * The hero's picture: six coding agents around one Agent Mail server, each holding a lease, mail
 * moving between them through the server, and one claim bouncing off another agent's lease. Pure
 * SVG and CSS; the motion stops for readers who ask for less of it.
 */

const W = 560;
const H = 470;
const CX = W / 2;
const CY = 228;
const RX = 214;
const RY = 158;

interface Agent {
  name: string;
  program: string;
  lease: string;
  colour: string;
  angle: number;
}
const AGENTS: Agent[] = [
  { name: "GreenCastle", program: "claude-code", lease: "src/auth/**", colour: "var(--a-green)", angle: -150 },
  { name: "BlueLake", program: "codex-cli", lease: "src/db/*.rs", colour: "var(--a-blue)", angle: -90 },
  { name: "GoldFox", program: "gemini-cli", lease: "docs/**", colour: "var(--a-gold)", angle: -30 },
  { name: "RedStone", program: "claude-code", lease: "tests/api/**", colour: "var(--a-red)", angle: 30 },
  { name: "PurpleBear", program: "cursor", lease: "src/api/routes.rs", colour: "var(--a-purple)", angle: 90 },
  { name: "SilverOtter", program: "opencode", lease: "Cargo.toml", colour: "var(--a-silver)", angle: 150 },
];
const at = (a: Agent) => {
  const t = (a.angle * Math.PI) / 180;
  return { x: +(CX + RX * Math.cos(t)).toFixed(1), y: +(CY + RY * Math.sin(t)).toFixed(1) };
};

/** A message's route: sender to the server, then on to the recipient, bowing gently. */
function route(from: Agent, to: Agent) {
  const a = at(from);
  const b = at(to);
  const bow = (p: { x: number; y: number }) => ({ x: +((p.x + CX) / 2 + (CY - p.y) * 0.12).toFixed(1), y: +((p.y + CY) / 2 + (p.x - CX) * 0.08).toFixed(1) });
  const c1 = bow(a);
  const c2 = bow(b);
  return `M${a.x} ${a.y} Q${c1.x} ${c1.y} ${CX} ${CY} Q${c2.x} ${c2.y} ${b.x} ${b.y}`;
}

/** Mail in flight: [from, to, seconds per trip, delay]. */
const MAIL: [number, number, number, number][] = [
  [0, 1, 6.5, 0],
  [3, 0, 7.5, 1.6],
  [2, 4, 7, 3.1],
  [5, 3, 8, 0.8],
  [1, 2, 6, 4.4],
  [4, 5, 7.2, 2.4],
];

export default function HeroSwarm() {
  const contested = AGENTS[0]!;
  const claimer = AGENTS[4]!;
  const cp = at(claimer);
  const hp = at(contested);
  return (
    <figure className={s.wrap} aria-label="Six coding agents coordinating through one Agent Mail server">
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-labelledby="hero-swarm-title">
        <title id="hero-swarm-title">
          Six agents, each holding a file lease, exchange mail through one Agent Mail server; PurpleBear&apos;s claim on
          src/auth/session.rs is refused because GreenCastle holds src/auth/**.
        </title>
        <defs>
          <radialGradient id="hs-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffa14a" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#ffa14a" stopOpacity="0" />
          </radialGradient>
          <pattern id="hs-dots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="rgb(190 210 235 / 0.1)" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#hs-dots)" className={s.dots} />
        <ellipse cx={CX} cy={CY} rx={RX} ry={RY} className={s.orbit} />
        <ellipse cx={CX} cy={CY} rx={RX * 0.58} ry={RY * 0.58} className={s.orbit} />

        {AGENTS.map((a) => {
          const p = at(a);
          return <line key={a.name} x1={CX} y1={CY} x2={p.x} y2={p.y} className={s.spoke} style={{ "--c": a.colour } as CSSProperties} />;
        })}

        {MAIL.map(([f, t, dur, delay], i) => (
          <g key={i} className={s.mail} style={{ "--route": `path("${route(AGENTS[f]!, AGENTS[t]!)}")`, "--dur": `${dur}s`, "--delay": `${delay}s`, "--c": AGENTS[f]!.colour } as CSSProperties}>
            <rect x={-6} y={-4.2} width={12} height={8.4} rx={1.6} />
            <path d="M-6 -3.4 L0 1 L6 -3.4" />
          </g>
        ))}

        {/* PurpleBear reaches for GreenCastle's files inside the orbit; the reservation index refuses it. */}
        <path
          d={`M${cp.x - 10} ${cp.y - 12} C${cp.x - 90} ${cp.y - 40} ${hp.x + 20} ${hp.y + 120} ${hp.x + 12} ${hp.y + 16}`}
          className={s.claim}
        />
        <g className={s.refused} transform={`translate(${hp.x - 34} ${hp.y + 96})`}>
          <rect width="156" height="40" rx="8" />
          <text x="10" y="16">
            claim refused · held by
          </text>
          <text x="10" y="31" className={s.refusedHolder}>
            GreenCastle · src/auth/**
          </text>
        </g>

        <g className={s.core}>
          <circle cx={CX} cy={CY} r="74" fill="url(#hs-core)" />
          <circle cx={CX} cy={CY} r="46" className={s.ring} />
          <circle cx={CX} cy={CY} r="46" className={s.ringPulse} />
          <rect x={CX - 58} y={CY - 27} width="116" height="54" rx="13" className={s.server} />
          <path
            d={`M${CX - 13} ${CY - 13} h26 a3 3 0 0 1 3 3 v14 a3 3 0 0 1 -3 3 h-26 a3 3 0 0 1 -3 -3 v-14 a3 3 0 0 1 3 -3 z M${CX - 15} ${CY - 9} l15 10 l15 -10`}
            className={s.glyph}
          />
          <text x={CX} y={CY + 42} className={s.serverLabel}>
            127.0.0.1:8765/mcp
          </text>
        </g>

        {AGENTS.map((a) => {
          const p = at(a);
          const below = a.angle > 0;
          return (
            <g key={a.name} transform={`translate(${p.x} ${p.y})`} style={{ "--c": a.colour } as CSSProperties} className={s.agent}>
              <circle r="7" className={s.dot} />
              <circle r="13" className={s.halo} />
              <text y={below ? 28 : -30} className={s.name}>
                {a.name}
              </text>
              <text y={below ? 41 : -17} className={s.program}>
                {a.program}
              </text>
              <g transform={`translate(0 ${below ? 52 : -66})`}>
                <rect x={-a.lease.length * 3.5 - 9} y={-1} width={a.lease.length * 7 + 18} height={18} rx={5} className={s.lease} />
                <text y={12} className={s.leaseText}>
                  {a.lease}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
