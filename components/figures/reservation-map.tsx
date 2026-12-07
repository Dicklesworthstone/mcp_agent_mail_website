"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { Figure } from "@/components/home/figure";
import s from "./reservation-map.module.css";

/*
 * Leases on the Agent Mail repository itself, and a claim the reader can try against them. The
 * answer comes from a line-for-line port of the server's overlap rule
 * (crates/mcp-agent-mail-core/src/pattern_overlap.rs, `CompiledPattern::overlaps`) and its grant
 * filter (crates/mcp-agent-mail-tools/src/reservations.rs:2645-2676): other agents' active leases
 * only; an exclusive claim meets every one of them, a shared claim only the exclusive ones.
 */

// <overlap> ---------------------------------------------------------------------------------------
// Port of pattern_overlap.rs at mcp_agent_mail_rust e9041874. Linux case rules (case-sensitive).

type Seg = { k: "lit"; v: string } | { k: "glob"; raw: string; re: RegExp } | { k: "rec" };

interface Compiled {
  norm: string;
  re: RegExp | null;
  isGlob: boolean;
  first: string | null;
  segs: Seg[];
  complete: boolean;
}

/** pattern_overlap.rs:105 `normalize_pattern`: trim, split on / or \, drop "" and ".", resolve "..". */
function normalizePattern(p: string): string {
  const parts: string[] = [];
  for (const c of p.trim().split(/[/\\]/)) {
    if (c === "" || c === ".") continue;
    if (c === "..") {
      parts.pop();
      continue;
    }
    parts.push(c);
  }
  return parts.join("/");
}

/** pattern_overlap.rs:320 `has_glob_meta`. */
function hasGlobMeta(x: string): boolean {
  return /[*?[{]/.test(x);
}

const SPECIAL = /[.+^$()|\\/]/;

/** One path component of a glob, as globset reads it with `literal_separator(true)`. */
function componentSource(c: string): string | null {
  let out = "";
  for (let i = 0; i < c.length; i++) {
    const ch = c[i]!;
    if (ch === "*") {
      out += "[^/]*";
    } else if (ch === "?") {
      out += "[^/]";
    } else if (ch === "[") {
      const close = c.indexOf("]", i + 2);
      if (close < 0) return null;
      let body = c.slice(i + 1, close);
      if (body.startsWith("!")) body = "^" + body.slice(1);
      out += "[" + body.replace(/\\/g, "\\\\") + "]";
      i = close;
    } else if (ch === "{") {
      const close = c.indexOf("}", i);
      if (close < 0) return null;
      const alts = c.slice(i + 1, close).split(",").map(componentSource);
      if (alts.some((a) => a === null)) return null;
      out += "(?:" + alts.join("|") + ")";
      i = close;
    } else if (ch === "]" || ch === "}") {
      return null;
    } else {
      out += SPECIAL.test(ch) ? "\\" + ch : ch;
    }
  }
  return out;
}

/** A whole glob as a matcher: `**` as a full component crosses directories, `*` and `?` never do. */
function globMatcher(glob: string): RegExp | null {
  const comps = glob.split("/");
  const n = comps.length;
  if (n === 1 && comps[0] === "**") return /^.*$/;
  let src = "";
  for (let i = 0; i < n; i++) {
    const c = comps[i]!;
    if (c === "**") {
      if (i === 0) src += "(?:.*/)?";
      else if (i === n - 1) src += "/.*";
      else src += "/(?:.*/)?";
      continue;
    }
    const piece = componentSource(c);
    if (piece === null) return null;
    const afterLeadingRecursive = i > 0 && comps[i - 1] === "**";
    src += (i === 0 || afterLeadingRecursive ? "" : "/") + piece;
  }
  try {
    return new RegExp("^" + src + "$");
  } catch {
    return null;
  }
}

/** pattern_overlap.rs:404 `CompiledPattern::new`. */
function compilePattern(raw: string): Compiled {
  const norm = normalizePattern(raw);
  const isGlob = hasGlobMeta(norm);
  const firstSeg = norm.split("/")[0]!;
  const first = firstSeg === "" || hasGlobMeta(firstSeg) ? null : firstSeg;
  let complete = true;
  const segs: Seg[] = norm.split("/").map((c): Seg => {
    if (c === "**") return { k: "rec" };
    if (hasGlobMeta(c)) {
      const re = globMatcher(c);
      if (re) return { k: "glob", raw: c, re };
      complete = false;
      return { k: "lit", v: c };
    }
    return { k: "lit", v: c };
  });
  return { norm, re: isGlob ? globMatcher(norm) : null, isGlob, first, segs, complete };
}

/** pattern_overlap.rs:334 `is_directory_prefix`. */
function isDirectoryPrefix(prefix: string, full: string): boolean {
  if (prefix === "") return true;
  return full.startsWith(prefix) && full[prefix.length] === "/";
}

/** pattern_overlap.rs:232 `sequence_patterns_overlap`: one suffix row of the intersection DP. */
function sequenceOverlap<T>(left: T[], right: T[], isRepeat: (t: T) => boolean, compatible: (a: T, b: T) => boolean): boolean {
  let l0 = 0;
  let r0 = 0;
  let l1 = left.length;
  let r1 = right.length;
  while (l0 < l1 && r0 < r1) {
    const a = left[l0]!;
    const b = right[r0]!;
    if (isRepeat(a) || isRepeat(b)) break;
    if (!compatible(a, b)) return false;
    l0++;
    r0++;
  }
  while (l0 < l1 && r0 < r1) {
    const a = left[l1 - 1]!;
    const b = right[r1 - 1]!;
    if (isRepeat(a) || isRepeat(b)) break;
    if (!compatible(a, b)) return false;
    l1--;
    r1--;
  }
  const L = left.slice(l0, l1);
  const R = right.slice(r0, r1);
  if (L.length === 0) return R.every(isRepeat);
  if (R.length === 0) return L.every(isRepeat);
  if (L.every(isRepeat) || R.every(isRepeat)) return true;
  const [rows, cols] = L.length >= R.length ? [L, R] : [R, L];
  const end = cols.length;
  const row: boolean[] = new Array<boolean>(end + 1).fill(false);
  row[end] = true;
  for (let j = end - 1; j >= 0; j--) row[j] = isRepeat(cols[j]!) && row[j + 1]!;
  for (let i = rows.length - 1; i >= 0; i--) {
    const a = rows[i]!;
    const repeats = isRepeat(a);
    let diagonal: boolean = row[end]!;
    row[end] = repeats && diagonal;
    for (let j = end - 1; j >= 0; j--) {
      const b = cols[j]!;
      const below = row[j]!;
      row[j] = repeats || isRepeat(b) ? below || row[j + 1]! : diagonal && compatible(a, b);
      diagonal = below;
    }
  }
  return row[0]!;
}

type Tok = { k: "ch"; c: string } | { k: "any1" } | { k: "anyN" };

/** pattern_overlap.rs:207 `parse_simple_glob_tokens`: classes and alternation are not "simple". */
function simpleTokens(seg: string): Tok[] | null {
  const out: Tok[] = [];
  for (const ch of seg) {
    if (ch === "*") {
      if (out[out.length - 1]?.k !== "anyN") out.push({ k: "anyN" });
    } else if (ch === "?") out.push({ k: "any1" });
    else if (ch === "[" || ch === "]" || ch === "{" || ch === "}") return null;
    else out.push({ k: "ch", c: ch });
  }
  return out;
}

/** pattern_overlap.rs:312: two one-segment globs share a name; anything not simple counts as overlap. */
function simpleGlobsOverlap(a: string, b: string): boolean {
  const ta = simpleTokens(a);
  const tb = simpleTokens(b);
  if (!ta || !tb) return true;
  return sequenceOverlap(
    ta,
    tb,
    (t) => t.k === "anyN",
    (x, y) => (x.k === "ch" && y.k === "ch" ? x.c === y.c : true),
  );
}

/** pattern_overlap.rs:166 `PatternSegment::overlaps`. */
function segmentsOverlap(x: Seg, y: Seg): boolean {
  if (x.k === "lit" && y.k === "lit") return x.v === y.v;
  if (x.k === "glob" && y.k === "lit") return x.re.test(y.v);
  if (x.k === "lit" && y.k === "glob") return y.re.test(x.v);
  if (x.k === "glob" && y.k === "glob") return simpleGlobsOverlap(x.raw, y.raw);
  return true;
}

/** pattern_overlap.rs:566 `CompiledPattern::overlaps` (conservative for undecomposable globs). */
function patternsOverlap(a: Compiled, b: Compiled): boolean {
  if (a.norm === b.norm) return true;
  if (!a.isGlob && isDirectoryPrefix(a.norm, b.norm)) return true;
  if (!b.isGlob && isDirectoryPrefix(b.norm, a.norm)) return true;
  if (a.re && (!b.isGlob || b.re) && a.re.test(b.norm)) return true;
  if (b.re && (!a.isGlob || a.re) && b.re.test(a.norm)) return true;
  if ((a.isGlob && !a.re) || (b.isGlob && !b.re)) return false;
  if (a.first !== null && b.first !== null && a.first !== b.first) return false;
  if (!a.complete || !b.complete) return true;
  return sequenceOverlap(a.segs, b.segs, (g) => g.k === "rec", segmentsOverlap);
}
// </overlap> --------------------------------------------------------------------------------------

type AgentName = "PurpleBear" | "GreenCastle" | "BlueLake" | "RedStone" | "GoldFox";

const AGENTS: { name: AgentName; colour: string; id: number }[] = [
  { name: "PurpleBear", colour: "var(--a-purple)", id: 5 },
  { name: "GreenCastle", colour: "var(--a-green)", id: 1 },
  { name: "BlueLake", colour: "var(--a-blue)", id: 2 },
  { name: "RedStone", colour: "var(--a-red)", id: 3 },
  { name: "GoldFox", colour: "var(--a-gold)", id: 4 },
];
const agentOf = (n: AgentName) => AGENTS.find((a) => a.name === n)!;

interface Lease {
  id: number;
  agent: AgentName;
  pattern: string;
  exclusive: boolean;
  /** A Beads issue in mcp_agent_mail_rust/.beads/issues.jsonl, open or in progress on 2026-12-07. */
  reason: string;
  ttl: number;
  /** Seconds left when the figure starts. */
  left: number;
}

/** The clock the figure starts from; leases and grants are stamped against it. */
const START = Date.UTC(2026, 11, 7, 14, 5, 0);
/** Simulated seconds per real second, so the rings visibly drain. */
const SPEED = 30;
/** renew_file_reservations' default extension (reservations.rs:3405). */
const RENEW_S = 1800;
/** A holder renews once its lease has this many seconds left. */
const RENEW_AT_S = 90;

const LEASES: Lease[] = [
  { id: 4102, agent: "GreenCastle", pattern: "crates/mcp-agent-mail-db/src/**", exclusive: true, reason: "br-mmnyj", ttl: 3600, left: 38 * 60 },
  { id: 4107, agent: "BlueLake", pattern: "crates/mcp-agent-mail-tools/src/messaging.rs", exclusive: true, reason: "br-amhym", ttl: 1800, left: 9 * 60 },
  { id: 4111, agent: "RedStone", pattern: "docs/**", exclusive: false, reason: "br-kp1in", ttl: 7200, left: 85 * 60 },
  { id: 4115, agent: "GoldFox", pattern: "crates/mcp-agent-mail-storage/src/**", exclusive: true, reason: "br-8j6cb", ttl: 3600, left: 22 * 60 },
];

/** Paths from `git ls-tree -r --name-only HEAD` in mcp_agent_mail_rust, trimmed to the ones in play. */
const ROWS: { path: string; label: string; depth: number; dir: boolean }[] = (
  [
    ["crates", "crates/", 0, true],
    ["crates/mcp-agent-mail-core/src", "mcp-agent-mail-core/src/", 1, true],
    ["crates/mcp-agent-mail-core/src/config.rs", "config.rs", 2],
    ["crates/mcp-agent-mail-core/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-core/src/pattern_overlap.rs", "pattern_overlap.rs", 2],
    ["crates/mcp-agent-mail-db/src", "mcp-agent-mail-db/src/", 1, true],
    ["crates/mcp-agent-mail-db/src/coalesce.rs", "coalesce.rs", 2],
    ["crates/mcp-agent-mail-db/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-db/src/queries.rs", "queries.rs", 2],
    ["crates/mcp-agent-mail-db/src/schema.rs", "schema.rs", 2],
    ["crates/mcp-agent-mail-guard/src", "mcp-agent-mail-guard/src/", 1, true],
    ["crates/mcp-agent-mail-guard/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-storage/src", "mcp-agent-mail-storage/src/", 1, true],
    ["crates/mcp-agent-mail-storage/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-storage/src/recovery.rs", "recovery.rs", 2],
    ["crates/mcp-agent-mail-tools/src", "mcp-agent-mail-tools/src/", 1, true],
    ["crates/mcp-agent-mail-tools/src/build_slots.rs", "build_slots.rs", 2],
    ["crates/mcp-agent-mail-tools/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-tools/src/messaging.rs", "messaging.rs", 2],
    ["crates/mcp-agent-mail-tools/src/reservations.rs", "reservations.rs", 2],
    ["docs", "docs/", 0, true],
    ["docs/DEVELOPER_GUIDE.md", "DEVELOPER_GUIDE.md", 1],
    ["docs/OPERATOR_RUNBOOK.md", "OPERATOR_RUNBOOK.md", 1],
    ["docs/RECOVERY_RUNBOOK.md", "RECOVERY_RUNBOOK.md", 1],
    ["tests/e2e", "tests/e2e/", 0, true],
    ["tests/e2e/test_crash_restart.sh", "test_crash_restart.sh", 1],
    ["tests/e2e/test_guard.sh", "test_guard.sh", 1],
    ["tests/e2e/test_tools_reservations.sh", "test_tools_reservations.sh", 1],
    ["AGENTS.md", "AGENTS.md", 0],
    ["Cargo.toml", "Cargo.toml", 0],
    ["README.md", "README.md", 0],
  ] as [string, string, number, boolean?][]
).map(([path, label, depth, dir]) => ({ path, label, depth, dir: Boolean(dir) }));

/** The claims on offer: each one shows a different side of the rule. */
const GLOBS = [
  "crates/mcp-agent-mail-db/src/queries.rs",
  "crates/mcp-agent-mail-tools/src/**",
  "docs/OPERATOR_RUNBOOK.md",
  "crates/**/src/lib.rs",
  "crates/mcp-agent-mail-core/src/lib.rs",
  "tests/e2e/*.sh",
];
const CLAIM_TTL = 3600;
const CLAIM_REASON = "br-gh368";

const compiled = new Map<string, Compiled>();
function cp(p: string): Compiled {
  let c = compiled.get(p);
  if (!c) {
    c = compilePattern(p);
    compiled.set(p, c);
  }
  return c;
}

/** Whether a tree row sits under a pattern: files by the overlap rule, folders when the pattern takes the whole folder. */
function covers(pattern: string, row: { path: string; dir: boolean }): boolean {
  if (!row.dir) return patternsOverlap(cp(pattern), cp(row.path));
  const c = cp(pattern);
  if (c.norm === "**" || c.norm === row.path || c.norm === row.path + "/**") return true;
  if (!c.isGlob) return isDirectoryPrefix(c.norm, row.path);
  return c.norm.endsWith("/**") && isDirectoryPrefix(c.norm.slice(0, -3), row.path);
}

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.(\d{3})Z$/, ".$1000Z");
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const mins = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;

interface Clock {
  now: number;
  expires: number[];
  renewals: number[];
}

const initialClock = (): Clock => ({
  now: START,
  expires: LEASES.map((l) => START + l.left * 1000),
  renewals: LEASES.map(() => 0),
});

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

/** True while the figure is on screen, the tab is visible and the reader allows motion. */
function useRunning(ref: RefObject<HTMLElement | null>): boolean {
  const reduce = useSyncExternalStore(subscribeReduce, () => window.matchMedia(reduceQuery).matches, () => true);
  const shown = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible", () => false);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(Boolean(e?.isIntersecting)), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return onScreen && shown && !reduce;
}

function Ring({ frac, colour }: { frac: number; colour: string }) {
  const pct = Math.max(0, Math.min(1, frac)) * 100;
  return (
    <svg className={s.ring} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" className={s.ringTrack} />
      <circle
        cx="8"
        cy="8"
        r="6"
        className={s.ringFill}
        style={{ stroke: colour, strokeDashoffset: 100 - pct }}
        pathLength={100}
        strokeDasharray="100"
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

type Holder = { lease: Lease; index: number; why: string };

interface Answer {
  holders: Holder[];
  own: Lease[];
  sharedPassed: Lease[];
}

function witness(a: string, b: string): string | undefined {
  return ROWS.find((r) => !r.dir && covers(a, r) && covers(b, r))?.path;
}

/** What the server answers for one claim: reservations.rs:2645-2722 over the standing leases. */
function decide(agent: AgentName, path: string, exclusive: boolean, expires: number[], now: number): Answer {
  const req = cp(path);
  const holders: Holder[] = [];
  const own: Lease[] = [];
  const sharedPassed: Lease[] = [];
  LEASES.forEach((lease, index) => {
    if (expires[index]! <= now) return;
    const held = cp(lease.pattern);
    if (!patternsOverlap(held, req)) return;
    if (lease.agent === agent) return void own.push(lease);
    if (!exclusive && !lease.exclusive) return void sharedPassed.push(lease);
    let why: string;
    if (held.isGlob && !req.isGlob) why = `The path falls inside ${lease.agent}'s glob.`;
    else if (!held.isGlob && req.isGlob) why = `Your glob covers ${lease.agent}'s file.`;
    else {
      const w = witness(lease.pattern, path);
      why = w ? `Both patterns match ${w}.` : "The two patterns share paths.";
    }
    holders.push({ lease, index, why });
  });
  holders.sort((x, y) => agentOf(x.lease.agent).id - agentOf(y.lease.agent).id || x.lease.pattern.localeCompare(y.lease.pattern));
  return { holders, own, sharedPassed };
}

function Str({ v }: { v: string }) {
  return <span className="s">&quot;{v}&quot;</span>;
}
function Key({ k }: { k: string }) {
  return <span className="k">&quot;{k}&quot;</span>;
}

export default function ReservationMap() {
  const rootRef = useRef<HTMLDivElement>(null);
  const running = useRunning(rootRef);
  const [clock, setClock] = useState<Clock>(initialClock);
  const [agent, setAgent] = useState<AgentName>("PurpleBear");
  const [glob, setGlob] = useState(GLOBS[0]!);
  const [exclusive, setExclusive] = useState(true);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setClock((c) => {
        const now = c.now + SPEED * 1000;
        const expires = c.expires.slice();
        const renewals = c.renewals.slice();
        expires.forEach((e, i) => {
          if (e - now <= RENEW_AT_S * 1000) {
            expires[i] = Math.max(now, e) + RENEW_S * 1000;
            renewals[i] = renewals[i]! + 1;
          }
        });
        return { now, expires, renewals };
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running]);

  const answer = useMemo(() => decide(agent, glob, exclusive, clock.expires, clock.now), [agent, glob, exclusive, clock]);
  const granted = answer.holders.length === 0;
  const claimant = agentOf(agent);
  const conflictIdx = new Set(answer.holders.map((h) => h.index));

  const rows = ROWS.map((row) => {
    const leaseIdx = LEASES.findIndex((l) => covers(l.pattern, row));
    const claimed = covers(glob, row);
    const clash = claimed && leaseIdx >= 0 && conflictIdx.has(leaseIdx);
    return { row, leaseIdx, claimed, clash };
  });
  const anchors = new Map<number, number>();
  rows.forEach((r, i) => {
    if (r.leaseIdx >= 0 && !anchors.has(r.leaseIdx)) anchors.set(r.leaseIdx, i);
  });

  const grantExpiry = clock.now + CLAIM_TTL * 1000;

  return (
    <Figure
      title="Leases on this repository"
      tag="file_reservation_paths"
      live
      foot={
        <>
          Paths from the mcp_agent_mail_rust tree at e9041874; each reason is a Beads issue open in that repository. The
          answer is the server&apos;s overlap rule from pattern_overlap.rs, ported line for line.
        </>
      }
    >
      <div ref={rootRef} className={s.root}>
        <div className={s.grid}>
          <div className={s.treeBox}>
          <p className={s.treeHead}>
            <span>mcp_agent_mail_rust</span>
            <span className="num">
              {LEASES.length} leases · {LEASES.filter((l) => l.exclusive).length} exclusive
            </span>
          </p>
          <ul className={s.tree} aria-label="Files of mcp_agent_mail_rust and the leases on them">
            {rows.map(({ row, leaseIdx, claimed, clash }, i) => {
              const lease = leaseIdx >= 0 ? LEASES[leaseIdx]! : null;
              const isAnchor = lease !== null && anchors.get(leaseIdx) === i;
              const left = lease ? (clock.expires[leaseIdx]! - clock.now) / 1000 : 0;
              const colour = lease ? agentOf(lease.agent).colour : undefined;
              return (
                <li
                  key={row.path}
                  className={[
                    s.row,
                    row.dir ? s.dir : "",
                    lease ? (lease.exclusive ? s.held : s.heldShared) : "",
                    claimed ? s.claimed : "",
                    clash ? s.clash : "",
                  ].join(" ")}
                  style={
                    {
                      "--holder": colour,
                      "--claimant": claimant.colour,
                      "--depth": row.depth,
                    } as CSSProperties
                  }
                >
                  <span className={s.mark} aria-hidden="true" />
                  <span className={s.path}>
                    {row.label}
                    {claimed && <span className="sr"> (in your claim{clash ? ", conflicts" : ""})</span>}
                  </span>
                  {isAnchor && lease && (
                    <span className={`${s.lease}${conflictIdx.has(leaseIdx) ? ` ${s.leaseHit}` : ""}`}>
                      <b style={{ color: colour }}>{lease.agent}</b>
                      <span className="sr">{lease.exclusive ? "exclusive" : "shared"}</span>
                      <span className={s.ttl}>
                        <Ring frac={left / lease.ttl} colour={colour!} />
                        <span className="num">{mins(left)}</span>
                        <span className="sr"> left</span>
                      </span>
                      <span className={s.reason}>{lease.reason}</span>
                      {clock.renewals[leaseIdx]! > 0 && (
                        <span key={clock.renewals[leaseIdx]} className={s.renewed} aria-hidden="true">
                          renewed +30 min
                        </span>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <ul className={s.legend} aria-hidden="true">
            <li>
              <i className={s.kExcl} /> exclusive
            </li>
            <li>
              <i className={s.kShared} /> shared
            </li>
            <li>
              <i className={s.kClaim} style={{ "--claimant": claimant.colour } as CSSProperties} /> your claim
            </li>
            <li>
              <Ring frac={0.62} colour="var(--soft)" /> time left; holders renew
            </li>
          </ul>
          </div>

          <div className={s.side}>
            <div className={s.ctl}>
              <p className={s.label} id="rm-agent">
                Claim as
              </p>
              <div className={`seg ${s.agents}`} role="group" aria-labelledby="rm-agent">
                {AGENTS.map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    aria-pressed={agent === a.name}
                    onClick={() => setAgent(a.name)}
                    style={{ "--dot": a.colour } as CSSProperties}
                  >
                    <i className={s.dot} aria-hidden="true" />
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.ctl}>
              <p className={s.label} id="rm-mode">
                Mode
              </p>
              <div className="seg" role="group" aria-labelledby="rm-mode">
                <button type="button" aria-pressed={exclusive} onClick={() => setExclusive(true)}>
                  Exclusive
                </button>
                <button type="button" aria-pressed={!exclusive} onClick={() => setExclusive(false)}>
                  Shared
                </button>
              </div>
            </div>
            <div className={s.ctl}>
              <p className={s.label} id="rm-glob">
                Path or glob
              </p>
              <div className={s.globs} role="group" aria-labelledby="rm-glob">
                {GLOBS.map((g) => (
                  <button key={g} type="button" aria-pressed={glob === g} onClick={() => setGlob(g)}>
                    <code>{g}</code>
                  </button>
                ))}
              </div>
            </div>

            {/* The verdict's clock and times change every few seconds; only the answer is announced. */}
            <p className="sr" aria-live="polite">
              {granted
                ? `Granted: ${agent} holds ${glob} ${exclusive ? "exclusively" : "shared"}.`
                : `Conflict: ${answer.holders.map((h) => `${h.lease.agent} holds ${h.lease.pattern}`).join("; ")}.`}
            </p>
            <div className={`${s.verdict} ${granted ? s.ok : s.bad}`}>
              <p className={s.vhead}>
                <span className={`chip ${granted ? "ok" : "bad"}`}>{granted ? "granted" : "conflict"}</span>
                <span className={s.clock}>
                  server clock <span className="num">{hhmm(clock.now)}</span> UTC
                </span>
              </p>
              {granted ? (
                <p>
                  <b style={{ color: claimant.colour }}>{agent}</b> now holds <code>{glob}</code>{" "}
                  {exclusive ? "exclusively" : "shared"} until <span className="num">{hhmm(grantExpiry)}</span> UTC.
                  {answer.own.length > 0 && <> Its own lease on <code>{answer.own[0]!.pattern}</code> never blocks it.</>}
                  {answer.sharedPassed.length > 0 && (
                    <>
                      {" "}
                      {answer.sharedPassed[0]!.agent}&apos;s shared lease on <code>{answer.sharedPassed[0]!.pattern}</code> lets
                      other shared claims in.
                    </>
                  )}
                  {answer.own.length === 0 && answer.sharedPassed.length === 0 && <> Nobody else holds any of it.</>}
                </p>
              ) : (
                <>
                  <ul className={s.holders}>
                    {answer.holders.map((h) => {
                      const left = (clock.expires[h.index]! - clock.now) / 1000;
                      return (
                        <li key={h.lease.id}>
                          <b style={{ color: agentOf(h.lease.agent).colour }}>{h.lease.agent}</b> holds{" "}
                          <code>{h.lease.pattern}</code> {h.lease.exclusive ? "exclusively" : "shared"} until{" "}
                          <span className="num">{hhmm(clock.expires[h.index]!)}</span> UTC, {mins(left)} from now.
                        </li>
                      );
                    })}
                  </ul>
                  <p className={s.why}>
                    {answer.holders.length > 1 ? "Your glob reaches into each of these leases." : answer.holders[0]!.why}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        <div className={`well ${s.reply}`}>
          <div className="well-head">
            <span>
              file_reservation_paths(agent_name=&quot;{agent}&quot;, exclusive={String(exclusive)}, ttl_seconds={CLAIM_TTL})
            </span>
            <span>reply</span>
          </div>
          <pre tabIndex={0} aria-label="The server's reply">
            {"{\n  "}
            <Key k="granted" />
            {": ["}
            {granted ? (
              <>
                {"\n    { "}
                <Key k="id" />
                {": "}
                <span className="n">4120</span>
                {", "}
                <Key k="path_pattern" />
                {": "}
                <Str v={glob} />
                {", "}
                <Key k="exclusive" />
                {": "}
                <span className="n">{String(exclusive)}</span>
                {", "}
                <Key k="reason" />
                {": "}
                <Str v={CLAIM_REASON} />
                {", "}
                <Key k="expires_ts" />
                {": "}
                <Str v={iso(grantExpiry)} />
                {" }\n  "}
              </>
            ) : null}
            {"],\n  "}
            <Key k="conflicts" />
            {": ["}
            {!granted && (
              <>
                {"\n    { "}
                <Key k="path" />
                {": "}
                <Str v={glob} />
                {", "}
                <Key k="holders" />
                {": ["}
                {answer.holders.map((h, i) => (
                  <span key={h.lease.id}>
                    {"\n      { "}
                    <Key k="agent" />
                    {": "}
                    <Str v={h.lease.agent} />
                    {", "}
                    <Key k="path_pattern" />
                    {": "}
                    <Str v={h.lease.pattern} />
                    {", "}
                    <Key k="exclusive" />
                    {": "}
                    <span className="n">{String(h.lease.exclusive)}</span>
                    {", "}
                    <Key k="expires_ts" />
                    {": "}
                    <Str v={iso(clock.expires[h.index]!)} />
                    {i < answer.holders.length - 1 ? " }," : " }"}
                  </span>
                ))}
                {"\n    ] }\n  "}
              </>
            )}
            {"]\n}"}
          </pre>
        </div>
      </div>
    </Figure>
  );
}
