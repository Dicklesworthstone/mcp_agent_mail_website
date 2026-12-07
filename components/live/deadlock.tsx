"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { LiveTile } from "./tile";
import { latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { Say } from "./say";
import s from "./deadlock.module.css";

/** Four agents in one project, clockwise round the ring from the top, each holding one exclusive lease. */
const AGENTS = [
  { name: "GreenCastle", lease: "src/auth/**", file: "src/auth/session.rs", colour: "var(--a-green)", x: 170, y: 34 },
  { name: "BlueLake", lease: "src/db/*.rs", file: "src/db/schema.rs", colour: "var(--a-blue)", x: 278, y: 124 },
  { name: "RedStone", lease: "docs/**", file: "docs/api.md", colour: "var(--a-red)", x: 170, y: 214 },
  { name: "GoldFox", lease: "tests/**", file: "tests/login.rs", colour: "var(--a-gold)", x: 62, y: 124 },
] as const;
const N = AGENTS.length;
const PROJECT = "/data/projects/acme-api";
const W = 112;
const H = 56;
const CX = 170;
const CY = 124;
const HELD = AGENTS.map((a) => ({ agent: a.name, pattern: a.lease }));

type Wants = readonly (string | null)[];
const PRESETS: { label: string; wants: Wants }[] = [
  { label: "Crossed claims", wants: ["src/db/schema.rs", "src/auth/session.rs", null, null] },
  { label: "Three-way ring", wants: ["src/db/schema.rs", "docs/api.md", "src/auth/session.rs", null] },
  { label: "A chain, no cycle", wants: ["src/db/schema.rs", "docs/api.md", "tests/login.rs", null] },
  // src/auth.rs sits beside src/auth/, not in it: the index finds no overlap, so the ring never closes.
  { label: "Ring with a near miss", wants: ["src/db/schema.rs", "docs/api.md", "tests/login.rs", "src/auth.rs"] },
];

interface Edge {
  holder: string;
  blocked: string;
  want: string;
  contested: string[];
}
interface DeadlockReply {
  edges: Edge[];
  cycles: string[][];
}

const at = (name: string) => AGENTS.findIndex((a) => a.name === name);
const short = (path: string) => (path.length <= 12 ? path : path.slice(path.lastIndexOf("/") + 1));
const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** What each agent may want, in click order: nothing, then a file in each other agent's lease. */
function options(i: number): (string | null)[] {
  return [null, ...Array.from({ length: N - 1 }, (_, k) => AGENTS[(i + 1 + k) % N]!.file)];
}

/** A point on the quadratic from a to b through c. */
function quad(a: number[], c: number[], b: number[], t: number) {
  const u = 1 - t;
  return [u * u * a[0]! + 2 * u * t * c[0]! + t * t * b[0]!, u * u * a[1]! + 2 * u * t * c[1]! + t * t * b[1]!];
}
const inside = (p: number[], i: number, pad: number) =>
  Math.abs(p[0]! - AGENTS[i]!.x) < W / 2 + pad && Math.abs(p[1]! - AGENTS[i]!.y) < H / 2 + pad;

/**
 * The arrow for "from waits for to", card edge to card edge. Neighbours on the ring are joined along
 * it (clockwise outside, the other way inside); agents across the ring by a line bent to its left.
 */
function arrow(from: number, to: number): string {
  const a = [AGENTS[from]!.x, AGENTS[from]!.y];
  const b = [AGENTS[to]!.x, AGENTS[to]!.y];
  const step = (to - from + N) % N;
  const mid = [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2];
  let c: number[];
  if (step === 1) c = from % 2 === 0 ? [b[0]!, a[1]!] : [a[0]!, b[1]!];
  else if (step === N - 1) c = [mid[0]! + (CX - mid[0]!) * 0.5, mid[1]! + (CY - mid[1]!) * 0.5];
  else {
    const len = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
    c = [mid[0]! + ((b[1]! - a[1]!) / len) * 18, mid[1]! - ((b[0]! - a[0]!) / len) * 18];
  }
  let t0 = 0;
  let t1 = 1;
  while (t0 < 1 && inside(quad(a, c, b, t0), from, 3)) t0 += 0.005;
  while (t1 > t0 && inside(quad(a, c, b, t1), to, 7)) t1 -= 0.005;
  // The same curve between t0 and t1: its control point is the blossom of the two.
  const k = [
    a[0]! * (1 - t0) * (1 - t1) + c[0]! * ((1 - t0) * t1 + t0 * (1 - t1)) + b[0]! * t0 * t1,
    a[1]! * (1 - t0) * (1 - t1) + c[1]! * ((1 - t0) * t1 + t0 * (1 - t1)) + b[1]! * t0 * t1,
  ];
  const p = quad(a, c, b, t0);
  const q = quad(a, c, b, t1);
  const f = (n: number) => n.toFixed(1);
  return `M${f(p[0]!)} ${f(p[1]!)}Q${f(k[0]!)} ${f(k[1]!)} ${f(q[0]!)} ${f(q[1]!)}`;
}

export default function Deadlock() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const uid = useId().replace(/[^\w-]/g, "");
  const [wants, setWants] = useState<Wants>(PRESETS[1]!.wants);
  const state = useEngine<DeadlockReply>(
    "atc.deadlock",
    { held: HELD, wants: AGENTS.flatMap((a, i) => (wants[i] ? [{ agent: a.name, pattern: wants[i] }] : [])) },
    near,
  );
  const r = latest(state);
  const edges = r?.edges ?? [];
  const cycles = r?.cycles ?? [];

  const cycleOf = new Map<string, number>();
  cycles.forEach((c, k) => c.forEach((name) => cycleOf.set(name, k)));
  // Stuck: in a cycle, or waiting (at any remove) on an agent that is.
  const stuck = new Set(cycleOf.keys());
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of edges)
      if (stuck.has(e.holder) && !stuck.has(e.blocked)) {
        stuck.add(e.blocked);
        grew = true;
      }
  }
  // With no cycle, the order the queue drains in: whoever waits on no one still working goes next.
  const order: string[] = [];
  if (r && cycles.length === 0) {
    const left = new Set(edges.flatMap((e) => [e.holder, e.blocked]));
    while (left.size) {
      const ready = AGENTS.map((a) => a.name).filter(
        (n) => left.has(n) && !edges.some((e) => e.blocked === n && left.has(e.holder)),
      );
      if (!ready.length) break;
      ready.forEach((n) => left.delete(n));
      order.push(...ready);
    }
  }
  // atc_engine.rs: every agent in a cycle is mailed the same advisory, naming the member that blocks
  // the most agents (weighted by how likely it is to be stale; all four are equally live here).
  const advisories = cycles.map((c) => {
    let best = c[0]!;
    let top = -1;
    for (const name of c) {
      const score = edges.filter((e) => e.holder === name).length;
      if (score > top) [best, top] = [name, score];
    }
    return {
      to: c,
      text: `[ATC] Deadlock in ${PROJECT}: ${c.join(" → ")}. ${best} is the likeliest stale-holder bottleneck; inspect the cycle and release only inactive work if safe.`,
    };
  });
  const free = AGENTS.filter((a, i) => r && wants[i] && !edges.some((e) => e.blocked === a.name));

  // A want from a scenario that is not on the agent's list (the near miss) moves on to its first file.
  const cycleWant = (i: number) =>
    setWants((w) => {
      const opts = options(i);
      const next = [...w];
      next[i] = opts[(Math.max(0, opts.indexOf(w[i] ?? null)) + 1) % opts.length] ?? null;
      return next;
    });
  const onKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      cycleWant(i);
    }
  };

  return (
    <LiveTile
      ref={ref}
      area="ATC"
      colour="var(--k-orange)"
      title="Who is waiting on whom?"
      blurb="Every want goes through the reservation tool's index; each conflict is a waits-for edge, and ATC's Tarjan search finds the cycles. Tap an agent to change its want."
      sources={["server/atc_engine.rs", "tools/reservation_index.rs"]}
      ms={r?.ms ?? null}
      busy={state.status === "loading"}
      error={state.status === "error" ? state.error : null}
      controls={
        <div className={s.presets} role="group" aria-label="Scenarios">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={s.preset}
              aria-pressed={p.wants.every((w, i) => w === wants[i])}
              onClick={() => setWants(p.wants)}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
      stats={[
        { label: "Edges", value: r ? edges.length : "–" },
        { label: "Cycles", value: r ? cycles.length : "–", hot: cycles.length > 0 },
        { label: "Agents stuck", value: r ? `${stuck.size} of ${N}` : "–", hot: stuck.size > 0 },
      ]}
    >
      <div className={s.board}>
        <svg className={s.graph} viewBox="0 0 340 246" role="group" aria-label="Waits-for graph of four agents">
          <defs>
            {(["hot", "cold"] as const).map((k) => (
              <marker
                key={k}
                id={`${uid}-${k}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M0 0.8 9 5 0 9.2 2.4 5z" className={k === "hot" ? s.headHot : s.headCold} />
              </marker>
            ))}
            <filter id={`${uid}-glow`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>
          <ellipse className={s.ring} cx={CX} cy={CY} rx={108} ry={90} />
          <g className={s.legend} aria-hidden="true">
            <path d="M8 16h22" markerEnd={`url(#${uid}-cold)`} className={s.edge} />
            <text x="36" y="19.5">waits for</text>
          </g>
          <text className={`${s.status} ${cycles.length ? s.statusHot : ""}`} x="332" y="19.5" textAnchor="end" aria-hidden="true">
            {!r ? "…" : cycles.length ? `${cycles.length} cycle${cycles.length > 1 ? "s" : ""}` : "no cycle"}
          </text>
          {edges.map((e) => {
            const from = at(e.blocked);
            const to = at(e.holder);
            const hot = cycleOf.has(e.blocked) && cycleOf.get(e.blocked) === cycleOf.get(e.holder);
            const d = arrow(from, to);
            return (
              <g key={`${e.blocked}>${e.holder}`} className={s.link}>
                <title>{`${e.blocked} waits for ${e.holder}: ${e.want} is under ${e.contested.join(", ")}`}</title>
                {hot && <path d={d} className={s.glow} filter={`url(#${uid}-glow)`} />}
                <path
                  d={d}
                  className={hot ? s.edgeHot : s.edge}
                  markerEnd={`url(#${uid}-${hot ? "hot" : "cold"})`}
                />
              </g>
            );
          })}
          {AGENTS.map((a, i) => {
            const want = wants[i] ?? null;
            const inCycle = cycleOf.has(a.name);
            const waiting = edges.some((e) => e.blocked === a.name);
            const tone = inCycle
              ? s.inCycle
              : stuck.has(a.name)
                ? s.stuck
                : waiting
                  ? s.waiting
                  : r && want
                    ? s.free
                    : "";
            return (
              <g
                key={a.name}
                className={`${s.node} ${tone}`}
                transform={`translate(${a.x - W / 2} ${a.y - H / 2})`}
                style={{ "--agent": a.colour } as CSSProperties}
                role="button"
                tabIndex={0}
                aria-label={`${a.name} holds ${a.lease} and wants ${want ?? "nothing"}${
                  inCycle ? ", stuck in a cycle" : stuck.has(a.name) ? ", stuck behind one" : waiting ? ", waiting its turn" : r && want ? ", free to take it" : ""
                }. Change what it wants.`}
                onClick={() => cycleWant(i)}
                onKeyDown={onKey(i)}
              >
                <rect className={s.halo} x="-3" y="-3" width={W + 6} height={H + 6} rx="15" />
                <rect className={s.card} width={W} height={H} rx="12" />
                <circle cx="12" cy="14.5" r="3.4" className={s.dot} />
                <text x="21" y="18.5" className={s.name}>
                  {a.name}
                </text>
                <path className={s.lock} d="M11 29.5h7v5.5h-7zM12.6 29.5v-1.6a1.9 1.9 0 0 1 3.8 0v1.6" />
                <text x="23" y="35" className={s.lease}>
                  {a.lease}
                </text>
                <text x="10" y="49" className={s.want}>
                  {want ? `→ ${short(want)}` : "wants nothing"}
                </text>
              </g>
            );
          })}
        </svg>
        <Say text={!r ? "" : advisories.length ? advisories[0]!.text : "No cycle: the queue drains."} />
        <div className={`${s.mail} ${advisories.length ? s.alarm : r ? s.calm : ""}`}>
          {!r && "Asking ATC…"}
          {r && advisories.length > 0 && (
            <>
              <p className={s.from}>
                AirTrafficControl{" "}
                <span>
                  to {advisories[0]!.to.length === 2 ? "both" : `all ${advisories[0]!.to.length}`} in the cycle
                  {advisories.length > 1 && `, and ${advisories.length - 1} more cycle${advisories.length > 2 ? "s" : ""}`}
                </span>
              </p>
              <p className={s.body}>{advisories[0]!.text}</p>
              <p className={s.note}>
                Advisory only: a live agent keeps its lease. In ATC&apos;s default shadow mode the advisory is recorded, not
                sent; in live mode every agent in the cycle gets it.
              </p>
            </>
          )}
          {r && advisories.length === 0 && (
            <>
              <p className={s.drains}>
                <b>No cycle: the queue drains.</b>
                {order.length < 2 && " Nobody waits on anybody; tap an agent to give it a file to want."}
              </p>
              {order.length > 1 && (
                <ol className={s.queue} aria-label="The order they finish in">
                  {order.map((name) => (
                    <li key={name} style={{ "--agent": AGENTS[at(name)]!.colour } as CSSProperties}>
                      <span>{name}</span>
                    </li>
                  ))}
                </ol>
              )}
              {free.length > 0 && (
                <p className={s.note}>
                  {list(free.map((a) => `${a.name}'s ${wants[at(a.name)]}`))} overlaps no lease, so nothing blocks it.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </LiveTile>
  );
}
