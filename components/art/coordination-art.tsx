import { clients, facts } from "@/lib/facts";
import { bez, bow, path, r1, seeded, travel, type Pt } from "./cmld-kit";
import s from "./coordination-art.module.css";

/*
 * The coordination opener: Agent Mail at the centre of the coding agents its installer configures
 * (data/clients.json), its tool groups as a ring of ticks (data/facts.json clusters), and four named
 * agents passing mail through it.
 */

const W = 480;
const H = 400;
const C: Pt = [240, 192];
const RX = 176;
const RY = 120;

/** Where each named agent runs, as a client id from data/clients.json, and its colour. */
const AGENTS = [
  { name: "GreenCastle", host: "claude", colour: "var(--a-green)" },
  { name: "BlueLake", host: "codex", colour: "var(--a-blue)" },
  { name: "RedStone", host: "cursor", colour: "var(--a-red)" },
  { name: "GoldFox", host: "gemini", colour: "var(--a-gold)" },
] as const;

/** Slots on the ring for the agents' hosts, spread out so mail crosses the whole picture. */
const HOST_SLOTS = [0, 3, 6, 8];

/** Mail in flight: sender → recipient, by index into AGENTS. */
const FLIGHTS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
];

const DUR = 11;

function ring() {
  const n = clients.clients.length;
  const slots: (typeof clients.clients)[number][] = new Array(n);
  AGENTS.forEach((a, i) => {
    const c = clients.clients.find((x) => x.id === a.host);
    if (c) slots[HOST_SLOTS[i]! % n] = c;
  });
  const rest = clients.clients.filter((c) => !slots.includes(c));
  for (let i = 0; i < n; i++) slots[i] ??= rest.shift()!;
  return slots.map((c, i) => {
    const t = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const at: Pt = [C[0] + RX * Math.cos(t), C[1] + RY * Math.sin(t)];
    const agent = AGENTS.find((a) => a.host === c.id);
    const [name, aka] = c.name.split(/ (?=\()/);
    return { c, at, up: Math.sin(t) < 0.05, agent, name: name!, aka };
  });
}

/** Ticks around the hub: one per MCP tool, grouped by cluster with a gap between groups. */
function toolTicks() {
  const groups = facts.clusters;
  const gap = 9;
  const per = (360 - gap * groups.length) / facts.counts.tools;
  const out: { a: number; g: number }[] = [];
  let a = -90 + gap / 2;
  groups.forEach((g, gi) => {
    for (let i = 0; i < g.count; i++) out.push({ a: a + i * per + per / 2, g: gi });
    a += g.count * per + gap;
  });
  return out;
}

/** A thin sky of points, seeded so the server and the browser draw the same one. */
function sky() {
  const rand = seeded(11);
  const out: { x: number; y: number; r: number; o: number; tw: boolean }[] = [];
  while (out.length < 54) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 0.5 + rand() * 0.9;
    const o = 0.18 + rand() * 0.42;
    if (((x - C[0]) / 70) ** 2 + ((y - C[1]) / 60) ** 2 < 1) continue;
    out.push({ x, y, r, o, tw: rand() < 0.22 });
  }
  return out;
}

export default function CoordinationArt() {
  const nodes = ring();
  const hostAt = (i: number) => nodes.find((n) => n.agent?.name === AGENTS[i]!.name)!.at;
  const ticks = toolTicks();
  const label = `Agent Mail at the centre of the ${clients.clients.length} coding agents its installer configures: ${clients.clients
    .map((c) => c.name)
    .join(", ")}. Agents ${AGENTS.map((a) => a.name).join(", ")} pass mail to each other through it.`;

  return (
    <div className={s.art}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={label}>
        <defs>
          <radialGradient id="co-core">
            <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.34" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="co-disc" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.55" stopColor="var(--chapter)" stopOpacity="0.07" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
          </radialGradient>
          <filter id="co-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
        </defs>

        {sky().map((p, i) => (
          <circle key={i} cx={r1(p.x)} cy={r1(p.y)} r={r1(p.r)} fill="var(--soft)" opacity={r1(p.o)} className={p.tw ? s.twinkle : undefined} style={p.tw ? { animationDelay: `${-i * 0.7}s` } : undefined} />
        ))}

        {/* The plane the agents stand on: a disc, its orbits and a slow drift of points along them. */}
        <ellipse cx={C[0]} cy={C[1]} rx={RX + 46} ry={RY + 32} fill="url(#co-disc)" />
        <ellipse cx={C[0]} cy={C[1]} rx={RX} ry={RY} fill="none" stroke="var(--line-2)" strokeDasharray="1.5 5" />
        <ellipse cx={C[0]} cy={C[1]} rx={RX * 0.56} ry={RY * 0.56} fill="none" stroke="var(--line)" />
        <ellipse cx={C[0]} cy={C[1]} rx={RX + 30} ry={RY + 21} fill="none" stroke="var(--line)" />
        <g transform={`translate(${C[0]} ${C[1]}) scale(1 ${r1((RY / RX) * 100) / 100})`}>
          <g className={s.orbit}>
            {[0, 120, 240].map((a) => (
              <circle key={a} cx={r1(RX * 0.56 * Math.cos((a * Math.PI) / 180))} cy={r1(RX * 0.56 * Math.sin((a * Math.PI) / 180))} r="1.6" fill="var(--chapter)" opacity="0.7" />
            ))}
          </g>
          <g className={s.orbitSlow}>
            {[60, 250].map((a) => (
              <circle key={a} cx={r1((RX + 30) * Math.cos((a * Math.PI) / 180))} cy={r1((RX + 30) * Math.sin((a * Math.PI) / 180))} r="1.4" fill="var(--soft)" opacity="0.5" />
            ))}
          </g>
        </g>

        {/* Every client is wired to the one server. */}
        {nodes.map(({ c, at, agent }) => (
          <path key={c.id} d={path([at, C])} stroke={agent ? agent.colour : "var(--line-2)"} strokeOpacity={agent ? 0.32 : 1} strokeWidth={agent ? 1.1 : 0.8} />
        ))}

        {/* The routes mail takes: sender → server → recipient, each bowed so they never retrace. */}
        {FLIGHTS.map(([a, b], i) => {
          const A = hostAt(a);
          const B = hostAt(b);
          const c1 = bow(A, C, 34);
          const c2 = bow(C, B, 34);
          const pts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => bez(A, c1, C, t)).concat([0.2, 0.4, 0.6, 0.8, 1].map((t) => bez(C, c2, B, t)));
          const route = `M${r1(A[0])} ${r1(A[1])}Q${r1(c1[0])} ${r1(c1[1])} ${C[0]} ${C[1]}Q${r1(c2[0])} ${r1(c2[1])} ${r1(B[0])} ${r1(B[1])}`;
          const col = AGENTS[a]!.colour;
          return (
            <g key={i}>
              <path d={route} fill="none" stroke={col} strokeOpacity="0.5" strokeWidth="1" strokeDasharray="2 4" />
              <g className={s.env} style={travel(pts, pts[3]!, { animationDelay: `${(-i * DUR) / FLIGHTS.length}s`, animationDuration: `${DUR}s` })}>
                <circle r="9" fill={col} opacity="0.35" filter="url(#co-glow)" />
                <rect x="-7" y="-5" width="14" height="10" rx="1.6" fill={col} />
                <path d="M-6.2 -4.2 0 0.6 6.2 -4.2" fill="none" stroke="#05080d" strokeWidth="1.2" strokeLinejoin="round" />
              </g>
            </g>
          );
        })}

        {/* The server: an envelope in a ring of its MCP tools, one tick per tool, a gap per group. */}
        <circle cx={C[0]} cy={C[1]} r="64" fill="url(#co-core)" />
        <circle cx={C[0]} cy={C[1]} r="30" fill="none" stroke="var(--chapter)" strokeOpacity="0.6" className={s.pulse} />
        <g transform={`translate(${C[0]} ${C[1]})`}>
          <g className={s.spin}>
            {ticks.map((t, i) => {
              const a = (t.a * Math.PI) / 180;
              return (
                <path
                  key={i}
                  d={path([
                    [39 * Math.cos(a), 39 * Math.sin(a)],
                    [45 * Math.cos(a), 45 * Math.sin(a)],
                  ])}
                  stroke="var(--chapter)"
                  strokeOpacity={t.g % 2 ? 0.55 : 0.95}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              );
            })}
          </g>
          <circle r="30" fill="#0a111b" stroke="var(--chapter)" strokeWidth="1.4" />
          <circle r="24" fill="none" stroke="var(--chapter)" strokeOpacity="0.22" />
          <rect x="-12.5" y="-8.5" width="25" height="17" rx="2.4" fill="none" stroke="var(--chapter)" strokeWidth="1.8" />
          <path d="M-11.2 -6.8 0 1.6 11.2 -6.8" fill="none" stroke="var(--chapter)" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
        <text x={C[0]} y={C[1] + 66} textAnchor="middle" className={s.hub}>
          Agent Mail
        </text>
        <text x={C[0]} y={C[1] + 81} textAnchor="middle" className={`${s.mono} ${s.detail}`}>
          {facts.counts.tools} tools · {facts.clusters.length} groups
        </text>

        {/* The clients, each named; the four with an agent at work carry its name in its colour. */}
        {nodes.map(({ c, at, up, agent, name, aka }) => {
          const y = up ? at[1] - (agent ? 28 : 12) : at[1] + 22;
          return (
            <g key={c.id}>
              {agent && <circle cx={r1(at[0])} cy={r1(at[1])} r="10" fill="none" stroke={agent.colour} strokeOpacity="0.45" className={s.halo} />}
              <circle cx={r1(at[0])} cy={r1(at[1])} r={agent ? 4.6 : 3.4} fill={agent ? agent.colour : "#0a111b"} stroke={agent ? "none" : "var(--line-3)"} strokeWidth="1.2" />
              <text x={r1(at[0])} y={r1(y)} textAnchor="middle" className={s.name}>
                {name}
                {aka && <tspan className={s.aka}> {aka}</tspan>}
              </text>
              {agent && (
                <text x={r1(at[0])} y={r1(y + 14)} textAnchor="middle" className={s.mono} fill={agent.colour}>
                  {agent.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
