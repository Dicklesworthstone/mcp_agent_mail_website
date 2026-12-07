/**
 * The liveness card's agent and the reviews ATC runs on it, shared with the decision-surface card,
 * which draws the path BlueLake's belief takes across the decision surface as the liveness card plays.
 */
import { useSyncExternalStore } from "react";
import { call } from "@/lib/engine/client";

export type State = "Alive" | "Flaky" | "Dead";
export type Action = "DeclareAlive" | "Suspect" | "ReleaseReservations";
/** One review from `atc.liveness` (engine/src/atc.rs), times in seconds. */
export interface Review {
  t: number;
  avg: number;
  threshold: number;
  posterior: number[];
  losses: number[];
  action: Action | null;
  state: State;
}
export interface Watch {
  reviews: Review[];
  prior: number;
  k: number;
  ms: number;
}

export const AGENT = "BlueLake";
/** Seconds on the chart. */
export const END = 45 * 60;
/** Each program's agent works at its own pace: the gap between two activities, in seconds. */
export const PROGRAMS = [
  { id: "claude-code", label: "Claude Code", gap: [40, 75], seed: 0x1a7e },
  { id: "codex-cli", label: "Codex", gap: [80, 150], seed: 0x2c0d },
  { id: "unknown", label: "Unknown", gap: [45, 90], seed: 0x3f11 },
] as const;

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Each agent's activity (the tool calls ATC observes), seconds from the start; the card cuts it off. */
export const STREAMS = PROGRAMS.map(({ gap: [lo, hi], seed }) => {
  const rnd = mulberry32(seed);
  const out: number[] = [];
  for (let t = lo + rnd() * (hi - lo); t <= END; t += lo + rnd() * (hi - lo)) out.push(Math.round(t * 10) / 10);
  return out;
});

/** Index of the last activity at or before `t`, or -1. */
export function gapAt(act: number[], t: number) {
  let i = -1;
  while (i + 1 < act.length && act[i + 1]! <= t) i++;
  return i;
}

/**
 * The reviews ATC would run: one reading right after each activity, then, once the silence passes
 * the threshold, a recheck every probe_interval/4 (30 s) while Alive and every probe_interval/2
 * (60 s) once Flaky, as next_review_time_for_policy schedules them with the default 120 s interval.
 */
function plan(act: number[], thr: number[], flakyFrom: Map<number, number>): number[] {
  const out = [0];
  act.forEach((a, i) => {
    const next = act[i + 1] ?? END + 1;
    const flaky = flakyFrom.get(i) ?? Infinity;
    out.push(a + 0.25);
    for (let t = Math.floor(a + thr[i]!) + 1; t < next && t <= END; t += t >= flaky ? 60 : 30) out.push(t);
  });
  return out;
}

/** The first Suspect after each activity: from there on ATC rechecks at the Flaky pace. */
export function suspects(act: number[], reviews: Review[]) {
  const found = new Map<number, number>();
  for (const r of reviews) {
    const g = gapAt(act, r.t);
    if (r.action === "Suspect" && !found.has(g)) found.set(g, r.t);
  }
  return found;
}

/**
 * The engine first reads the threshold after each activity, then reviews on ATC's schedule; a
 * Suspect changes the schedule, so it runs again until the schedule stops moving (once, here).
 */
export async function watch(program: string, activity: number[], wanted: () => boolean = () => true): Promise<Watch | string | null> {
  let ms = 0;
  const ask = async (reviews: number[]) => {
    const r = await call("atc.liveness", { program, activity, reviews });
    ms += r.ms;
    return r;
  };
  const first = await ask(activity.map((a) => a + 0.25));
  // A newer input has taken over: stop here instead of queueing passes nobody will see.
  if (!wanted()) return null;
  if (!first.ok) return first.error ?? "The engine did not answer.";
  const thr = (first.reviews as Review[]).map((r) => r.threshold);
  let flaky = new Map<number, number>();
  for (let pass = 0; ; pass++) {
    const r = await ask(plan(activity, thr, flaky));
    if (!wanted()) return null;
    if (!r.ok) return r.error ?? "The engine did not answer.";
    const found = suspects(activity, r.reviews);
    const settled = found.size === flaky.size && [...found].every(([g, t]) => flaky.get(g) === t);
    if (settled || pass === 3) return { reviews: r.reviews, prior: r.prior, k: r.k, ms };
    flaky = found;
  }
}

/** What the liveness card shows: BlueLake's reviews, and the review at its "now". */
export interface Belief {
  program: string;
  reviews: Review[];
  now: number;
}
let belief: Belief | null = null;
const listeners = new Set<() => void>();
export function shareBelief(next: Belief) {
  belief = next;
  for (const fn of listeners) fn();
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useBelief = () =>
  useSyncExternalStore(
    subscribe,
    () => belief,
    () => null,
  );
