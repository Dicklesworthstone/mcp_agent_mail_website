"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { LiveTile } from "./tile";
import { latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { AGENT, useBelief, type Action } from "./liveness-model";
import { Say } from "./say";
import s from "./decision-surface.module.css";

/** Steps per side of the belief grid: every posterior in whole percents. */
const N = 100;
type Point = [number, number, number, Action, number, number];
interface Surface {
  n: number;
  points: Point[];
  loss_table: { action: Action; loss: number[] }[];
  prior: number[];
}

const ACTIONS: Record<Action, { label: string; tone: string }> = {
  DeclareAlive: { label: "DeclareAlive", tone: "--ok" },
  Suspect: { label: "Suspect", tone: "--warn" },
  ReleaseReservations: { label: "Release", tone: "--refuse" },
};
const SHORT: Record<Action, string> = { DeclareAlive: "Alive", Suspect: "Suspect", ReleaseReservations: "Release" };
const STATES = ["Alive", "Flaky", "Dead"];
/** Beliefs to try, as whole percents (alive, flaky, dead). */
const PRESETS: { label: string; p: [number, number, number] }[] = [
  { label: "Prior", p: [95, 4, 1] },
  { label: "Flaky", p: [10, 80, 10] },
  { label: "50/50", p: [50, 0, 50] },
  { label: "80% dead", p: [5, 15, 80] },
  { label: "90% dead", p: [0, 10, 90] },
];

// The simplex, in viewBox units: Alive at the top, Flaky bottom left, Dead bottom right.
const W = 340;
const H = 252;
const SIDE = 232;
const TALL = (SIDE * Math.sqrt(3)) / 2;
const TOP = 28;
const CORNERS = [
  [W / 2, TOP],
  [W / 2 - SIDE / 2, TOP + TALL],
  [W / 2 + SIDE / 2, TOP + TALL],
] as const;
const at = (p: readonly number[]): [number, number] => [
  p[0]! * CORNERS[0][0] + p[1]! * CORNERS[1][0] + p[2]! * CORNERS[2][0],
  p[0]! * CORNERS[0][1] + p[1]! * CORNERS[1][1] + p[2]! * CORNERS[2][1],
];
const OUTLINE = `M${CORNERS.map((c) => c.join(" ")).join("L")}Z`;
/** Index of grid point (i alive, j flaky) in the engine's list, which runs i outer, j inner. */
const index = (n: number, i: number, j: number) => i * (n + 1) - (i * (i - 1)) / 2 + j;
const pct = (v: number) => `${Math.round(v * 100)}%`;

function hex(c: string): number[] {
  const v = c.trim().replace("#", "");
  return [0, 2, 4].map((o) => parseInt(v.slice(o, o + 2), 16));
}

export default function DecisionSurface() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const surface = useEngine<Surface>("atc.surface", { n: N }, near);
  const r = latest(surface);
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [probe, setProbe] = useState<[number, number, number]>([5, 15, 80]);
  const belief = useBelief();

  // Paint every grid cell in the colour of the action the engine chose there, brighter where the
  // runner-up costs more (a wide margin), dark along the boundaries where the two nearly tie.
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !r) return;
    const css = getComputedStyle(c);
    const bg = [4, 7, 12]; // the stage's #04070c
    const tone = Object.fromEntries(
      Object.entries(ACTIONS).map(([a, { tone }]) => [a, hex(css.getPropertyValue(tone) || "#ffffff")]),
    ) as Record<Action, number[]>;
    const k = c.width / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 0.5;
    ctx.lineJoin = "round";
    const n = r.n;
    const cell = (v: [number, number][]) => {
      const ps = v.map(([i, j]) => r.points[index(n, i, j)]!);
      const act = ps[0]![3] === ps[1]![3] || ps[0]![3] === ps[2]![3] ? ps[0]![3] : ps[1]![3];
      const ms = ps.filter((p) => p[3] === act).map((p) => p[5] - p[4]);
      const m = ms.reduce((a, b) => a + b, 0) / ms.length;
      const a = 0.1 + 0.84 * (m / (m + 2.5));
      const rgb = tone[act].map((t, o) => Math.round(bg[o]! + (t - bg[o]!) * a));
      ctx.fillStyle = ctx.strokeStyle = `rgb(${rgb.join(" ")})`;
      ctx.beginPath();
      v.forEach(([i, j], q) => {
        const [x, y] = at([i / n, j / n, (n - i - j) / n]);
        if (q) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; i + j < n; j++) {
        cell([
          [i, j],
          [i + 1, j],
          [i, j + 1],
        ]);
        if (i + j < n - 1)
          cell([
            [i + 1, j],
            [i, j + 1],
            [i + 1, j + 1],
          ]);
      }
  }, [r]);

  const n = r?.n ?? N;
  const point = r?.points[index(n, Math.round((probe[0] * n) / 100), Math.round((probe[1] * n) / 100))];
  const p = probe.map((v) => v / 100);
  const expected = r?.loss_table.map((row) => row.loss.reduce((sum, l, i) => sum + l * p[i]!, 0));
  const chosen = point?.[3];
  const margin = point ? point[5] - point[4] : null;
  // Where Release wins: the least belief in Dead it ever needs, and the middle of its corner.
  const releases = r?.points.filter((q) => q[3] === "ReleaseReservations") ?? [];
  const releaseFrom = releases.length ? Math.min(...releases.map((q) => q[2])) : null;
  const callout = releases.length ? at([0, 1, 2].map((i) => releases.reduce((sum, q) => sum + (q[i] as number), 0) / releases.length)) : null;

  const move = ([a, f, d]: number[]) => {
    const c = [a, f, d].map((v) => Math.max(0, Math.round(v!)));
    if (c[0]! + c[1]! + c[2]! === 100) setProbe(c as [number, number, number]);
  };
  const point2belief = (e: PointerEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || (e.type === "pointermove" && !e.currentTarget.hasPointerCapture(e.pointerId))) return;
    const x = ((e.clientX - box.left) / box.width) * W;
    const y = ((e.clientY - box.top) / box.height) * H;
    const alive = Math.min(Math.max((TOP + TALL - y) / TALL, 0), 1);
    const half = ((1 - alive) * SIDE) / 2;
    const dead = Math.min(Math.max((x - (W / 2 - half)) / (2 * half || 1), 0), 1) * (1 - alive);
    const a = Math.round(alive * 100);
    const d = Math.min(Math.round(dead * 100), 100 - a);
    move([a, 100 - a - d, d]);
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const [a, f, d] = probe;
    const take = f >= d ? [-step, 0] : [0, -step];
    const give = f <= d ? [step, 0] : [0, step];
    const next: Record<string, number[]> = {
      ArrowUp: [a + step, f + take[0]!, d + take[1]!],
      ArrowDown: [a - step, f + give[0]!, d + give[1]!],
      ArrowLeft: [a, f + step, d - step],
      ArrowRight: [a, f - step, d + step],
    };
    if (!next[e.key]) return;
    e.preventDefault();
    move(next[e.key]!);
  };

  // BlueLake's belief from the liveness card: the prior, then one point per review that decided.
  const path = belief?.reviews.filter((v, i) => i === 0 || v.action !== null) ?? [];
  const here = belief?.reviews.findLast((v) => v.t <= belief.now);
  const [px, py] = at(p);
  const prior = r?.prior;

  return (
    <LiveTile
      ref={ref}
      area="ATC"
      colour="var(--k-orange)"
      title="How sure must ATC be to release?"
      blurb="DecisionCore::choose_action prices DeclareAlive, Suspect and Release at every belief from alive to dead, and takes the cheapest. Drag the probe: freeing a live agent's files costs so much that Release wins only in the red corner."
      sources={["server/atc_engine.rs"]}
      ms={r?.ms ?? null}
      busy={surface.status === "loading"}
      error={surface.status === "error" ? surface.error : null}
      controls={
        <div className={s.presets} role="group" aria-label="Try a belief">
          {PRESETS.map((q) => (
            <button key={q.label} type="button" className={s.preset} aria-pressed={q.p.every((v, i) => v === probe[i])} onClick={() => setProbe(q.p)}>
              {q.label}
            </button>
          ))}
        </div>
      }
      stats={[
        { label: "Release from", value: releaseFrom === null ? "–" : `${pct(releaseFrom)} dead` },
        { label: "ATC's call", value: chosen ? SHORT[chosen] : "–", hot: true },
        { label: "Margin", value: margin === null ? "–" : margin.toFixed(2) },
      ]}
    >
      <div className={s.board}>
        <div
          className={s.plot}
          tabIndex={0}
          role="application"
          aria-label={`Belief probe at ${probe[0]}% alive, ${probe[1]}% flaky, ${probe[2]}% dead. Arrow keys move it: up and down trade alive for the rest, left and right trade dead for flaky. Hold Shift for steps of 5.`}
          onKeyDown={keys}
        >
          <canvas ref={canvas} width={W * 3} height={H * 3} aria-hidden="true" />
          <svg
            ref={svg}
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden="true"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              point2belief(e);
            }}
            onPointerMove={point2belief}
          >
            <path d={OUTLINE} className={s.edge} />
            {[0.25, 0.5, 0.75].map((v) =>
              [0, 1, 2].map((c) => {
                const a = [0, 0, 0];
                const b = [0, 0, 0];
                a[c] = b[c] = v;
                a[(c + 1) % 3] = 1 - v;
                b[(c + 2) % 3] = 1 - v;
                const [x1, y1] = at(a);
                const [x2, y2] = at(b);
                return <line key={`${v}${c}`} className={s.grid} x1={x1} y1={y1} x2={x2} y2={y2} />;
              }),
            )}
            {STATES.map((st, i) => {
              const [x, y] = CORNERS[i]!;
              return (
                <text key={st} className={s.corner} x={x + (i === 0 ? 0 : i === 1 ? -4 : 4)} y={i === 0 ? y - 9 : y + 17} textAnchor={i === 0 ? "middle" : i === 1 ? "start" : "end"}>
                  {st}
                </text>
              );
            })}
            {path.length > 1 && (
              <g className={s.path}>
                <polyline points={path.map((v) => at(v.posterior).join(",")).join(" ")} />
                {path.slice(1).map((v) => {
                  const [x, y] = at(v.posterior);
                  return <circle key={v.t} cx={x} cy={y} r={1.6} style={{ fill: `var(${ACTIONS[v.action!].tone})` }} />;
                })}
                {here &&
                  belief &&
                  (() => {
                    const [x, y] = at(here.posterior);
                    return (
                      <>
                        <circle className={s.here} cx={x} cy={y} r={4.2} />
                        <text x={x} y={y - 8} textAnchor="middle">
                          {Math.floor(belief.now / 60)}:{String(belief.now % 60).padStart(2, "0")}
                        </text>
                      </>
                    );
                  })()}
              </g>
            )}
            {callout && (
              <g className={s.callout}>
                <polyline points={`${callout[0]},${callout[1]} ${callout[0] + 14},${callout[1] - 22} ${callout[0] + 20},${callout[1] - 22}`} />
                <text x={callout[0] + 23} y={callout[1] - 18.5}>
                  Release
                </text>
              </g>
            )}
            {prior &&
              (() => {
                const [x, y] = at(prior);
                return (
                  <g className={s.prior}>
                    <circle cx={x} cy={y} r={3} />
                    <text x={x + 7} y={y + 3.5}>
                      prior
                    </text>
                  </g>
                );
              })()}
            <g className={s.probe} style={{ "--c": chosen ? `var(${ACTIONS[chosen].tone})` : "#fff" } as CSSProperties}>
              <circle cx={px} cy={py} r={7} />
              <circle cx={px} cy={py} r={1.6} />
            </g>
            <g className={s.legend}>
              {(Object.keys(ACTIONS) as Action[]).map((a, i) => {
                const count = r?.points.filter((q) => q[3] === a).length;
                return (
                  <g key={a} transform={`translate(4 ${12 + i * 15})`}>
                    <rect y={-8} width={8} height={8} rx={2} style={{ fill: `var(${ACTIONS[a].tone})` }} />
                    <text x={13}>{ACTIONS[a].label}</text>
                    {r && count !== undefined && (
                      <text x={13} dx={ACTIONS[a].label.length * 6.9 + 5} className={s.share}>
                        {((count / r.points.length) * 100).toFixed(count / r.points.length < 0.1 ? 1 : 0)}%
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
            {belief && (
              <g className={s.key} transform={`translate(${W - 4} 12)`}>
                <circle cx={-AGENT.length * 6.9 - 8} cy={-4} r={3.2} />
                <text textAnchor="end">{AGENT}</text>
                <text textAnchor="end" y={15} className={s.share}>
                  as it goes quiet
                </text>
              </g>
            )}
          </svg>
        </div>
        <table className={s.table}>
          <caption className="sr">Loss of each action in each state, and its expected loss at the probe</caption>
          <thead>
            <tr>
              <th scope="col">L(action, state)</th>
              {STATES.map((st, i) => (
                <th key={st} scope="col">
                  {st}
                  <small>{pct(p[i]!)}</small>
                </th>
              ))}
              <th scope="col" className={s.sum}>
                Expected
                <small>at probe</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {(r?.loss_table ?? (Object.keys(ACTIONS) as Action[]).map((action) => ({ action, loss: [] as number[] }))).map((row, i) => (
              <tr key={row.action} className={row.action === chosen ? s.best : undefined} style={{ "--c": `var(${ACTIONS[row.action].tone})` } as CSSProperties}>
                <th scope="row">{ACTIONS[row.action].label}</th>
                {STATES.map((st, j) => (
                  <td key={st}>{row.loss[j] ?? "–"}</td>
                ))}
                <td className={s.sum}>{expected?.[i]?.toFixed(2) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Say
          text={
            r && chosen && expected
              ? `At ${probe[0]}% alive, ${probe[1]}% flaky, ${probe[2]}% dead, ATC chooses ${ACTIONS[chosen].label}.`
              : ""
          }
        />
        <p className={s.verdict}>
          {r && chosen && expected
            ? `At ${probe[0]}% alive, ${probe[1]}% flaky, ${probe[2]}% dead, ATC chooses ${ACTIONS[chosen].label}: expected loss ${point![4].toFixed(2)}, next best ${point![5].toFixed(2)}.`
            : surface.status === "error"
              ? ""
              : "Pricing every belief…"}
        </p>
      </div>
    </LiveTile>
  );
}
