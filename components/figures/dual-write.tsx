"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Figure } from "@/components/home/figure";
import s from "./dual-write.module.css";

/*
 * One send_message, end to end, as the Rust server runs it:
 *  - the tool validates, writes SQLite and replies; archive IO never holds the reply
 *    (crates/mcp-agent-mail-tools/src/messaging.rs:48-60, "ack-fast");
 *  - the Markdown copies go to the write-behind queue as WriteOp::MessageBundle
 *    (crates/mcp-agent-mail-storage/src/lib.rs:154-176);
 *  - the commit coalescer folds a project's queued writes into one commit when 32 are waiting or
 *    the oldest has waited 1,000 ms (storage lib.rs:7280-7282, 8102-8158);
 *  - one message's paths are {iso}__{slug}__{id}.md under messages/YYYY/MM and each agent's
 *    outbox/inbox (storage lib.rs:13452-13489); its commit subject is
 *    "mail: {sender} -> {recipients} | {subject}" (storage lib.rs:14535);
 *  - reads use a query-only SQLite lane that waits for neither the queue nor Git (README.md:1838,
 *    1925).
 */

type StageId = "send" | "validate" | "sqlite" | "reader" | "queue" | "coalescer" | "git";
type Mode = "one" | "burst";
type Pt = [number, number];
type Key = [t: number, x: number, y: number, o: number];

interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

interface Layout {
  id: "wide" | "tall";
  vb: [number, number];
  box: Record<StageId, Box>;
  reply: Pt[];
  readOut: [Pt, Pt];
  readBack: [Pt, Pt];
  slot: (stage: "queue" | "coalescer", i: number) => Pt;
  commitAt: (j: number) => Pt;
  pillGap: number;
  clock: Pt;
}

const MSG_ID = 4182;
const SUBJECT = "WAL reopen plan";
const COMMIT_SUBJECT = `mail: GreenCastle -> BlueLake | ${SUBJECT}`;
/** Coalescer flush rule (storage lib.rs:7280-7282). */
const BATCH_EVENTS = 32;
const BATCH_S = 1;
const BURST = 24;
const BURST_AGENTS = ["var(--a-green)", "var(--a-red)", "var(--a-gold)", "var(--a-purple)", "var(--a-silver)"];

const WIDE: Layout = (() => {
  const w = 150;
  const h = 92;
  const xs = [95, 285, 475, 665];
  const r1 = 112;
  const r2 = 264;
  return {
    id: "wide",
    vb: [760, 380],
    box: {
      send: { cx: xs[0]!, cy: r1, w, h },
      validate: { cx: xs[1]!, cy: r1, w, h },
      sqlite: { cx: xs[2]!, cy: r1, w, h },
      reader: { cx: xs[3]!, cy: r1, w, h },
      queue: { cx: xs[2]!, cy: r2, w, h },
      coalescer: { cx: xs[1]!, cy: r2, w, h },
      git: { cx: xs[0]!, cy: r2, w, h },
    },
    reply: [
      [xs[2]!, r1 - h / 2],
      [xs[2]!, 38],
      [xs[0]!, 38],
      [xs[0]!, r1 - h / 2],
    ],
    readOut: [
      [xs[3]! - w / 2, r1 - 14],
      [xs[2]! + w / 2, r1 - 14],
    ],
    readBack: [
      [xs[2]! + w / 2, r1 + 14],
      [xs[3]! - w / 2, r1 + 14],
    ],
    slot: (stage, i) => {
      const b = stage === "queue" ? { cx: xs[2]!, cy: r2 } : { cx: xs[1]!, cy: r2 };
      return [b.cx - 60 + (i % 16) * 8, b.cy + 26 + Math.floor(i / 16) * 8];
    },
    commitAt: (j) => [150 + j * 250, 356],
    pillGap: 8,
    clock: [xs[1]! + 62, r2 - 9],
  };
})();

const TALL: Layout = (() => {
  const w = 190;
  const h = 70;
  const cx = 121;
  const ys = { send: 48, validate: 136, sqlite: 224, queue: 330, coalescer: 418, git: 506 };
  const rx = 280;
  const rw = 84;
  return {
    id: "tall",
    vb: [330, 628],
    box: {
      send: { cx, cy: ys.send, w, h },
      validate: { cx, cy: ys.validate, w, h },
      sqlite: { cx, cy: ys.sqlite, w, h },
      reader: { cx: rx, cy: ys.sqlite, w: rw, h },
      queue: { cx, cy: ys.queue, w, h },
      coalescer: { cx, cy: ys.coalescer, w, h },
      git: { cx, cy: ys.git, w, h },
    },
    reply: [
      [cx - w / 2, ys.sqlite],
      [12, ys.sqlite],
      [12, ys.send],
      [cx - w / 2, ys.send],
    ],
    readOut: [
      [rx - rw / 2, ys.sqlite - 12],
      [cx + w / 2, ys.sqlite - 12],
    ],
    readBack: [
      [cx + w / 2, ys.sqlite + 12],
      [rx - rw / 2, ys.sqlite + 12],
    ],
    slot: (stage, i) => {
      const y = stage === "queue" ? ys.queue : ys.coalescer;
      return [cx - 72 + (i % 16) * 9.6, y + 18 + Math.floor(i / 16) * 8];
    },
    commitAt: (j) => [66, 580 + j * 30],
    pillGap: 9,
    clock: [cx + w / 2 - 16, ys.coalescer - 18],
  };
})();

const L = (b: Box): Pt => [b.cx - b.w / 2, b.cy];
const R = (b: Box): Pt => [b.cx + b.w / 2, b.cy];
const T = (b: Box): Pt => [b.cx, b.cy - b.h / 2];
const B = (b: Box): Pt => [b.cx, b.cy + b.h / 2];

/** Exit and entry points for a hop between two boxes, horizontal or vertical as they sit. */
function hop(a: Box, b: Box): [Pt, Pt] {
  if (Math.abs(a.cy - b.cy) < 4) return a.cx < b.cx ? [R(a), L(b)] : [L(a), R(b)];
  return a.cy < b.cy ? [B(a), T(b)] : [T(a), B(b)];
}

interface Plan {
  dots: { keys: Key[]; colour: string; r: number }[];
  acks: Key[][];
  read: Key[];
  arrivals: Record<StageId, number[]>;
  windows: [number, number][];
  commits: { t: number; n: number; colours: string[] }[];
  written: number;
  committed: number;
  replyLabel: [number, number];
  readLabel: [number, number];
  period: number;
}

/** Walk one message through the boxes, from `t0`; returns the keys and the time it reaches the coalescer. */
function walk(lay: Layout, t0: number, keys: Key[], arrivals: Record<StageId, number[]>, queueSlot: number, fast: boolean) {
  const bx = lay.box;
  const leg = fast ? 0.42 : 0.55;
  const inside = fast ? 0.1 : 0.25;
  const [s0, v0] = hop(bx.send, bx.validate);
  keys.push([t0, ...s0, 0], [t0 + 0.1, ...s0, 1], [t0 + leg, ...v0, 1], [t0 + leg + 0.01, ...v0, 0]);
  let t = t0 + leg;
  arrivals.validate.push(t);
  t += inside;
  const [v1, q0] = hop(bx.validate, bx.sqlite);
  keys.push([t, ...v1, 0], [t + 0.01, ...v1, 1], [t + leg, ...q0, 1], [t + leg + 0.01, ...q0, 0]);
  t += leg;
  arrivals.sqlite.push(t);
  const stored = t;
  t += inside + 0.1;
  const [q1, w0] = hop(bx.sqlite, bx.queue);
  const slot = lay.slot("queue", queueSlot);
  keys.push([t, ...q1, 0], [t + 0.01, ...q1, 1], [t + leg * 0.8, ...w0, 1], [t + leg * 0.8 + 0.15, ...slot, 1]);
  t += leg * 0.8 + 0.15;
  arrivals.queue.push(t);
  const queued = t;
  t += fast ? 0.3 : 0.4;
  const [w1, c0] = hop(bx.queue, bx.coalescer);
  keys.push([t, ...slot, 1], [t + 0.12, ...slot, 0], [t + 0.13, ...w1, 0], [t + 0.14, ...w1, 1], [t + 0.14 + leg * 0.8, ...c0, 1]);
  t += 0.14 + leg * 0.8;
  return { stored, queued, atCoalescer: t, entry: c0 };
}

function plan(lay: Layout, mode: Mode): Plan {
  const arrivals: Record<StageId, number[]> = { send: [], validate: [], sqlite: [], reader: [], queue: [], coalescer: [], git: [] };
  const bx = lay.box;
  const dots: Plan["dots"] = [];
  const acks: Key[][] = [];
  const n = mode === "one" ? 1 : BURST;
  const fast = mode === "burst";
  const pending: { i: number; keys: Key[]; at: number; entry: Pt }[] = [];
  let firstQueued = Infinity;
  for (let i = 0; i < n; i++) {
    const t0 = 0.2 + i * 0.075;
    const keys: Key[] = [];
    const w = walk(lay, t0, keys, arrivals, i % 16, fast);
    firstQueued = Math.min(firstQueued, w.queued);
    // The reply: back along the arc as soon as SQLite has the row.
    const ack: Key[] = [];
    const seg = (fast ? 0.7 : 0.9) / (lay.reply.length - 1);
    lay.reply.forEach((p, k) => {
      const tt = w.stored + 0.1 + k * seg;
      if (k === 0) ack.push([tt, ...p, 0], [tt + 0.05, ...p, 1]);
      else ack.push([tt, ...p, 1]);
    });
    const last = ack[ack.length - 1]!;
    ack.push([last[0] + 0.15, last[1], last[2], 0]);
    acks.push(ack);
    pending.push({ i, keys, at: w.atCoalescer, entry: w.entry });
    dots.push({ keys, colour: mode === "one" ? "var(--a-green)" : BURST_AGENTS[i % BURST_AGENTS.length]!, r: mode === "one" ? 5 : 3.2 });
  }
  // The coalescer: a window opens with the oldest waiting write and closes after BATCH_S, or at BATCH_EVENTS.
  const windows: [number, number][] = [];
  const commits: Plan["commits"] = [];
  let k = 0;
  while (k < pending.length) {
    const open = pending[k]!.at;
    let close = open + BATCH_S;
    if (pending.length - k >= BATCH_EVENTS && pending[k + BATCH_EVENTS - 1]!.at < close) close = pending[k + BATCH_EVENTS - 1]!.at;
    const batch = pending.filter((p, idx) => idx >= k && p.at <= close);
    windows.push([open, close]);
    arrivals.coalescer.push(open);
    const j = commits.length;
    const [c1, g0] = hop(bx.coalescer, bx.git);
    const leg = fast ? 0.42 : 0.55;
    batch.forEach((p, m) => {
      const slot = lay.slot("coalescer", m);
      const [cx, cy] = lay.commitAt(j);
      const end: Pt = mode === "one" ? [cx, cy] : [cx + 18 + m * lay.pillGap, cy];
      p.keys.push(
        [Math.min(p.at + 0.1, close), ...slot, 1],
        [close, ...slot, 1],
        [close + 0.12, ...slot, 0],
        [close + 0.13, ...c1, 0],
        [close + 0.14, ...c1, 1],
        [close + 0.14 + leg, ...g0, 1],
        [close + 0.14 + leg + 0.01, ...g0, 0],
        [close + 0.14 + leg + 0.3, ...B(bx.git), 0],
        [close + 0.14 + leg + 0.31, ...B(bx.git), 1],
        [close + 0.14 + leg + 0.7, ...end, 1],
      );
    });
    const landed = close + 0.14 + leg + 0.7;
    arrivals.git.push(close + 0.14 + leg);
    commits.push({ t: landed, n: batch.length, colours: batch.map((p) => dots[p.i]!.colour) });
    k += batch.length;
  }
  const period = mode === "one" ? 7.6 : 9.2;
  dots.forEach((d) => d.keys.push([period - 0.6, ...d.keys[d.keys.length - 1]!.slice(1, 3) as Pt, 1], [period - 0.25, ...d.keys[d.keys.length - 1]!.slice(1, 3) as Pt, 0]));
  // A reader asks for its inbox while the write is still on its way to Git.
  const rt = (mode === "one" ? arrivals.queue[0]! : arrivals.queue[8]!) + 0.05;
  const read: Key[] = [
    [rt, ...lay.readOut[0], 0],
    [rt + 0.05, ...lay.readOut[0], 1],
    [rt + 0.45, ...lay.readOut[1], 1],
    [rt + 0.5, ...lay.readOut[1], 0],
    [rt + 0.6, ...lay.readBack[0], 0],
    [rt + 0.65, ...lay.readBack[0], 1],
    [rt + 1.05, ...lay.readBack[1], 1],
    [rt + 1.15, ...lay.readBack[1], 0],
  ];
  arrivals.sqlite.push(rt + 0.45);
  arrivals.reader.push(rt + 1.05);
  return {
    dots,
    acks,
    read,
    arrivals,
    windows,
    commits,
    written: firstQueued + 0.15,
    committed: commits[0]!.t,
    replyLabel: [acks[0]![0]![0], period - 0.4],
    readLabel: [rt + 1.05, period - 0.4],
    period,
  };
}

function at(keys: Key[], t: number): [number, number, number] {
  if (t <= keys[0]![0]) return [keys[0]![1], keys[0]![2], keys[0]![3]];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (t >= a[0] && t < b[0]) {
      const f = b[0] === a[0] ? 1 : (t - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
    }
  }
  const z = keys[keys.length - 1]!;
  return [z[1], z[2], z[3]];
}

const glowAt = (times: number[], t: number) => {
  let g = 0;
  for (const a of times) if (t >= a) g = Math.max(g, 1 - (t - a) / 0.6);
  return Math.max(0, g);
};
const between = (span: [number, number], t: number) => (t >= span[0] && t <= span[1] ? 1 : 0);

/** The frame shown before motion starts, and for readers who ask for less motion. */
const STILL: Record<Mode, number> = { one: 6.2, burst: 7.9 };

const PLANS: Record<Mode, Record<Layout["id"], Plan>> = {
  one: { wide: plan(WIDE, "one"), tall: plan(TALL, "one") },
  burst: { wide: plan(WIDE, "burst"), tall: plan(TALL, "burst") },
};

const reduceQuery = "(prefers-reduced-motion: reduce)";
function subscribeReduce(cb: () => void) {
  const mq = window.matchMedia(reduceQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function subscribeVisibility(cb: () => void) {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
}

const STAGE_TEXT: Record<StageId, { title: string; mono: string; note: string; colour?: string }> = {
  send: { title: "GreenCastle", mono: "send_message", note: "to BlueLake", colour: "var(--a-green)" },
  validate: { title: "Validate", mono: "project · names", note: "policy and limits" },
  sqlite: { title: "SQLite", mono: "live state · WAL", note: "replies from here" },
  reader: { title: "BlueLake", mono: "fetch_inbox", note: "query-only lane", colour: "var(--a-blue)" },
  queue: { title: "Write-behind queue", mono: "MessageBundle", note: "" },
  coalescer: { title: "Commit coalescer", mono: "32 writes or 1 s", note: "" },
  git: { title: "Git archive", mono: "repo per project", note: "diffable Markdown" },
};
const BURST_SEND = { title: "Five agents", mono: "send_message", note: "a burst of sends" };

function Arrow({ from, to }: { from: Pt; to: Pt }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const ax = x2 - Math.cos(ang) * 1;
  const ay = y2 - Math.sin(ang) * 1;
  // sin and cos may differ in the last bit between the server's engine and the browser's; rounded
  // coordinates keep the hydrated attributes identical to the server's.
  const r = (v: number) => v.toFixed(2);
  const p = (da: number) => `${r(ax - Math.cos(ang + da) * 7)},${r(ay - Math.sin(ang + da) * 7)}`;
  return (
    <g className={s.arrow}>
      <line x1={x1} y1={y1} x2={r(ax - Math.cos(ang) * 4)} y2={r(ay - Math.sin(ang) * 4)} />
      <polygon points={`${r(ax)},${r(ay)} ${p(0.45)} ${p(-0.45)}`} />
    </g>
  );
}

function Pipeline({ lay, mode }: { lay: Layout; mode: Mode }) {
  const p = PLANS[mode][lay.id];
  const t = STILL[mode];
  const bx = lay.box;
  const wide = lay.id === "wide";
  const hops: [StageId, StageId][] = [
    ["send", "validate"],
    ["validate", "sqlite"],
    ["sqlite", "queue"],
    ["queue", "coalescer"],
    ["coalescer", "git"],
  ];
  const hand = p.windows.find(([a, b]) => t >= a && t <= b);
  return (
    <svg
      className={`${s.svg} ${wide ? s.wide : s.tall}`}
      viewBox={`0 0 ${lay.vb[0]} ${lay.vb[1]}`}
      data-layout={lay.id}
      role="img"
      aria-labelledby={`dw-${lay.id}-title dw-${lay.id}-desc`}
    >
      <title id={`dw-${lay.id}-title`}>The path of one send_message through Agent Mail</title>
      <desc id={`dw-${lay.id}-desc`}>
        send_message is validated and written to SQLite, and the reply goes back to the sender at that point. The
        Markdown copies then pass through the write-behind queue to the commit coalescer, which folds every write queued
        for the project in a one-second window, or 32 writes, into one Git commit in the per-project archive. A reader
        calling fetch_inbox is answered from SQLite and never waits for the queue or Git.
      </desc>

      {/* The reply's path back to the sender. */}
      <polyline className={s.replyPath} points={lay.reply.map((q) => q.join(",")).join(" ")} />
      {wide ? (
        <text className={s.pathLabel} x={(lay.reply[1]![0] + lay.reply[2]![0]) / 2} y={lay.reply[1]![1] - 8} textAnchor="middle">
          reply to the sender, before any Git work
        </text>
      ) : (
        <text className={s.pathLabel} transform={`translate(${lay.reply[1]![0] - 4} ${(lay.reply[1]![1] + lay.reply[2]![1]) / 2}) rotate(-90)`} textAnchor="middle">
          reply, before any Git work
        </text>
      )}

      {hops.map(([a, b]) => {
        const [f, to] = hop(bx[a], bx[b]);
        return <Arrow key={a + b} from={f} to={to} />;
      })}
      <Arrow from={lay.readOut[0]} to={lay.readOut[1]} />
      <Arrow from={lay.readBack[0]} to={lay.readBack[1]} />

      {(Object.keys(bx) as StageId[]).map((id) => {
        const b = bx[id];
        const txt = id === "send" && mode === "burst" ? BURST_SEND : STAGE_TEXT[id];
        const small = !wide && id === "reader";
        const x0 = b.cx - b.w / 2;
        const y0 = b.cy - b.h / 2;
        const top = wide ? y0 + 24 : y0 + 22;
        const pad = small ? 8 : 12;
        const async = id === "queue" || id === "coalescer" || id === "git";
        return (
          <g key={id} className={async ? s.async : undefined}>
            <rect x={x0} y={y0} width={b.w} height={b.h} rx={10} className={s.box} />
            <rect
              x={x0}
              y={y0}
              width={b.w}
              height={b.h}
              rx={10}
              className={s.glow}
              data-glow={id}
              opacity={glowAt(p.arrivals[id], t)}
            />
            <text x={x0 + pad} y={top} className={s.title} style={"colour" in txt && typeof txt.colour === "string" ? { fill: txt.colour } : undefined}>
              {txt.title}
            </text>
            <text x={x0 + pad} y={top + 17} className={s.mono}>
              {txt.mono}
            </text>
            {wide && txt.note && (
              <text x={x0 + pad} y={top + 33} className={s.note}>
                {txt.note}
              </text>
            )}
            {(id === "queue" || id === "coalescer") && (
              <g className={s.slots} aria-hidden="true">
                {Array.from({ length: id === "queue" ? 16 : 32 }, (_, i) => {
                  const [x, y] = lay.slot(id, i);
                  return <circle key={i} cx={x} cy={y} r={1.6} />;
                })}
              </g>
            )}
          </g>
        );
      })}

      {/* The coalescer's window: the hand sweeps once per second while writes wait. */}
      <g transform={`translate(${lay.clock[0]} ${lay.clock[1]})`}>
        <circle r={9} className={s.clockFace} />
        <line
          y2={-7}
          className={s.clockHand}
          data-hand
          transform={`rotate(${hand ? ((t - hand[0]) / (hand[1] - hand[0])) * 360 : 0})`}
          opacity={hand ? 1 : 0.35}
        />
      </g>

      {/* The archive's commits. */}
      <text className={s.logLabel} x={wide ? 20 : 12} y={wide ? lay.commitAt(0)[1] + 4 : lay.commitAt(0)[1] - 22}>
        git log
      </text>
      <text
        data-waiting
        x={lay.commitAt(0)[0] - 7}
        y={lay.commitAt(0)[1] + 4}
        className={s.waiting}
        opacity={t >= p.windows[0]![1] ? 0 : 1}
      >
        waiting for the coalescer…
      </text>
      {p.commits.map((c, j) => {
        const [x, y] = lay.commitAt(j);
        const on = t >= c.t ? 1 : 0;
        return (
          <g key={j} data-commit={j} opacity={on} className={s.commit}>
            {mode === "one" ? (
              <>
                <circle cx={x} cy={y} r={7} className={s.commitRing} />
                <text x={x + 16} y={y + 4} className={s.commitText}>
                  <tspan className={s.hash}>3e9a1c4</tspan> {wide ? COMMIT_SUBJECT : "mail: GreenCastle -> BlueLake"}
                  {!wide && (
                    <tspan x={x + 16} dy={16}>
                      | {SUBJECT}
                    </tspan>
                  )}
                </text>
              </>
            ) : (
              <>
                <rect x={x + 6} y={y - 9} width={(c.n - 1) * lay.pillGap + 24} height={18} rx={9} className={s.pill} />
                <text x={x - 2} y={y + 4} className={s.hash} textAnchor="end">
                  {["a41f9c2", "c07e3d8"][j] ?? ""}
                </text>
              </>
            )}
          </g>
        );
      })}

      <g>
        <text
          data-label="read"
          x={wide ? bx.reader.cx : bx.reader.cx}
          y={wide ? bx.reader.cy + bx.reader.h / 2 + 18 : bx.reader.cy + bx.reader.h / 2 + 16}
          textAnchor="middle"
          className={s.readLabel}
          opacity={between(p.readLabel, t)}
        >
          {mode === "burst"
            ? wide
              ? "already in the inbox"
              : "already in"
            : wide
              ? `#${MSG_ID} already in the inbox`
              : `#${MSG_ID} is in`}
        </text>
        {wide && (
          <text x={bx.reader.cx - bx.reader.w / 2} y={bx.queue.cy - 26} className={s.aside}>
            {["Reads take a query-only", "lane into SQLite. They", "never wait for the queue,", "the coalescer or Git."].map((line, i) => (
              <tspan key={line} x={bx.reader.cx - bx.reader.w / 2} dy={i === 0 ? 0 : 17}>
                {line}
              </tspan>
            ))}
          </text>
        )}
      </g>

      {p.acks.map((keys, i) => {
        const [x, y, o] = at(keys, t);
        return <circle key={`a${i}`} data-ack={i} r={mode === "one" ? 3.5 : 2.4} className={s.ack} transform={`translate(${x} ${y})`} opacity={o} />;
      })}
      {(() => {
        const [x, y, o] = at(p.read, t);
        return <circle data-read r={4} className={s.read} transform={`translate(${x} ${y})`} opacity={o} />;
      })()}
      {p.dots.map((d, i) => {
        const [x, y, o] = at(d.keys, t);
        return (
          <circle
            key={`d${i}`}
            data-dot={i}
            r={d.r}
            className={s.dot}
            style={{ fill: d.colour } as CSSProperties}
            transform={`translate(${x} ${y})`}
            opacity={o}
          />
        );
      })}
    </svg>
  );
}

const ARCHIVE = [
  { path: "projects/data-projects-mcp-agent-mail-rust/", note: "", kind: "root" },
  { path: ".git/", note: "the commits", kind: "git" },
  { path: `messages/2026/12/2026-12-07T14-05-09Z__wal-reopen-plan__${MSG_ID}.md`, note: "canonical copy", kind: "msg" },
  { path: `agents/GreenCastle/outbox/2026/12/…__${MSG_ID}.md`, note: "sender's copy", kind: "msg" },
  { path: `agents/BlueLake/inbox/2026/12/…__${MSG_ID}.md`, note: "recipient's copy", kind: "msg" },
  { path: "file_reservations/id-<id>-g<generation>.json", note: "lease records", kind: "other" },
  { path: "build_slots/<slot>/<agent>--<hash>.json", note: "build-slot leases", kind: "other" },
] as const;

function rowState(p: Plan, t: number): "idle" | "written" | "committed" {
  if (t >= p.committed) return "committed";
  if (t >= p.written) return "written";
  return "idle";
}

export default function DualWrite() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("one");
  const reduce = useSyncExternalStore(subscribeReduce, () => window.matchMedia(reduceQuery).matches, () => true);
  const shown = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible", () => false);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(Boolean(e?.isIntersecting)), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const running = onScreen && shown && !reduce;

  // Motion: move the marks directly, once a frame, while the figure is in view.
  useEffect(() => {
    const root = rootRef.current;
    if (!running || !root) return;
    const svgs = [...root.querySelectorAll<SVGSVGElement>("svg[data-layout]")];
    const rows = [...root.querySelectorAll<HTMLElement>("[data-row]")];
    const waiting = [...root.querySelectorAll<SVGElement>("[data-waiting]")];
    const parts = svgs.map((svg) => ({
      plan: PLANS[mode][svg.dataset.layout as Layout["id"]],
      dots: [...svg.querySelectorAll<SVGElement>("[data-dot]")],
      acks: [...svg.querySelectorAll<SVGElement>("[data-ack]")],
      read: svg.querySelector<SVGElement>("[data-read]"),
      glows: [...svg.querySelectorAll<SVGElement>("[data-glow]")],
      commits: [...svg.querySelectorAll<SVGElement>("[data-commit]")],
      hand: svg.querySelector<SVGElement>("[data-hand]"),
      readLabel: svg.querySelector<SVGElement>('[data-label="read"]'),
    }));
    const period = parts[0]?.plan.period ?? 8;
    let raf = 0;
    let last = performance.now();
    let t = 0;
    const place = (el: Element, x: number, y: number, o: number) => {
      el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      el.setAttribute("opacity", o.toFixed(2));
    };
    const frame = (now: number) => {
      t = (t + Math.min(0.1, (now - last) / 1000)) % period;
      last = now;
      for (const part of parts) {
        const p = part.plan;
        part.dots.forEach((el, i) => {
          const [x, y, o] = at(p.dots[i]!.keys, t);
          place(el, x, y, o);
        });
        part.acks.forEach((el, i) => {
          const [x, y, o] = at(p.acks[i]!, t);
          place(el, x, y, o);
        });
        if (part.read) {
          const [x, y, o] = at(p.read, t);
          place(part.read, x, y, o);
        }
        part.glows.forEach((el) => el.setAttribute("opacity", glowAt(p.arrivals[el.dataset.glow as StageId], t).toFixed(2)));
        part.commits.forEach((el, j) => el.setAttribute("opacity", t >= p.commits[j]!.t ? "1" : "0"));
        if (part.hand) {
          const w = p.windows.find(([a, b]) => t >= a && t <= b);
          part.hand.setAttribute("transform", `rotate(${w ? (((t - w[0]) / (w[1] - w[0])) * 360).toFixed(1) : 0})`);
          part.hand.setAttribute("opacity", w ? "1" : "0.35");
        }
        part.readLabel?.setAttribute("opacity", String(between(p.readLabel, t)));
      }
      const st = parts[0] ? rowState(parts[0].plan, t) : "committed";
      for (const r of rows) {
        if (r.dataset.row === "msg") r.dataset.state = st;
        else if (r.dataset.row === "git") r.dataset.state = st === "committed" ? st : "idle";
      }
      for (const el of waiting) el.setAttribute("opacity", parts[0] && t >= parts[0].plan.windows[0]![1] ? "0" : "1");
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, mode]);

  const still = rowState(PLANS[mode].wide, STILL[mode]);

  return (
    <Figure
      title="The path of one message"
      tag="SQLite + Git"
      live
      foot={
        <>
          Stages, flush rule (32 writes or 1,000 ms) and file names from crates/mcp-agent-mail-storage/src/lib.rs and
          crates/mcp-agent-mail-tools/src/messaging.rs at e9041874. Timing is slowed down to be watched.
        </>
      }
    >
      <div ref={rootRef} className={s.root}>
        <div className={s.bar}>
          <div className="seg" role="group" aria-label="What to send">
            <button type="button" aria-pressed={mode === "one"} onClick={() => setMode("one")}>
              One message
            </button>
            <button type="button" aria-pressed={mode === "burst"} onClick={() => setMode("burst")}>
              A burst of {BURST}
            </button>
          </div>
          <p className={s.lede}>
            {mode === "one"
              ? "The sender has its answer the moment SQLite commits; the Markdown copies follow on their own."
              : "Every sender gets its reply at database speed while the coalescer folds the queued writes into a few commits."}
          </p>
        </div>

        <div className={s.stageWrap}>
          <Pipeline key={`wide-${mode}`} lay={WIDE} mode={mode} />
          <Pipeline key={`tall-${mode}`} lay={TALL} mode={mode} />
        </div>

        <div className={s.archive}>
          <p className={s.archHead}>
            <span>Per-project archive</span>
            <span className={s.legend}>
              <i className={s.kWritten} /> on disk <i className={s.kCommitted} /> committed
            </span>
          </p>
          <ul>
            {ARCHIVE.map((r, i) => (
              <li
                key={r.path}
                data-row={r.kind}
                data-state={r.kind === "msg" ? still : r.kind === "git" && still === "committed" ? still : "idle"}
                className={s.arow}
                style={{ "--depth": i === 0 ? 0 : 1 } as CSSProperties}
              >
                <span className={s.state} aria-hidden="true" />
                <code>
                  {r.path.split(/(<[^>]+>)/).map((part, k) =>
                    part.startsWith("<") ? (
                      <span key={k} className={s.ph}>
                        {part}
                      </span>
                    ) : (
                      part
                    ),
                  )}
                </code>
                {r.note && <span className={s.anote}>{r.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Figure>
  );
}
