"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { Figure } from "@/components/home/figure";
import s from "./reservation-map.module.css";

import { AGENTS, GLOBS, LEASES, ROWS, type AgentName, type Lease, type OverlapTable } from "./reservation-map-data";

/*
 * Leases on the Agent Mail repository itself, and a claim the reader can try against them. Which
 * patterns overlap is the server's own rule (crates/mcp-agent-mail-core/src/pattern_overlap.rs),
 * compiled to WebAssembly and asked while the page is prerendered (reservation-map-overlaps.ts);
 * this file applies the tool's grant filter (crates/mcp-agent-mail-tools/src/reservations.rs:
 * 2645-2676) to those answers: other agents' active leases only; an exclusive claim meets every
 * one of them, a shared claim only the exclusive ones.
 */

/** pattern_overlap.rs:334 `is_directory_prefix`: used here only to shade folders in the tree. */
function isDirectoryPrefix(prefix: string, full: string): boolean {
  if (prefix === "") return true;
  return full.startsWith(prefix) && full[prefix.length] === "/";
}

const agentOf = (n: AgentName) => AGENTS.find((a) => a.name === n)!;

/** The clock the figure starts from; leases and grants are stamped against it. */
const START = Date.UTC(2026, 11, 7, 14, 5, 0);
/** Simulated seconds per real second, so the rings visibly drain. */
const SPEED = 30;
/** renew_file_reservations' default extension (reservations.rs:3405). */
const RENEW_S = 1800;
/** A holder renews once its lease has this many seconds left. */
const RENEW_AT_S = 90;

const CLAIM_TTL = 3600;
const CLAIM_REASON = "br-gh368";

/** Whether two of the scene's patterns overlap, by the engine's answer (pattern_overlap.rs). */
function meets(t: OverlapTable, pattern: string, other: string): boolean {
  return t.meets[pattern]?.includes(other) ?? false;
}

/** Whether a tree row sits under a pattern: files by the overlap rule, folders when the pattern takes the whole folder. */
function covers(t: OverlapTable, pattern: string, row: { path: string; dir: boolean }): boolean {
  if (!row.dir) return meets(t, pattern, row.path);
  const c = t.info[pattern]!;
  if (c.norm === "**" || c.norm === row.path || c.norm === row.path + "/**") return true;
  if (!c.glob) return isDirectoryPrefix(c.norm, row.path);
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

function witness(t: OverlapTable, a: string, b: string): string | undefined {
  return ROWS.find((r) => !r.dir && covers(t, a, r) && covers(t, b, r))?.path;
}

/** What the server answers for one claim: reservations.rs:2645-2722 over the standing leases. */
function decide(t: OverlapTable, agent: AgentName, path: string, exclusive: boolean, expires: number[], now: number): Answer {
  const reqGlob = t.info[path]!.glob;
  const holders: Holder[] = [];
  const own: Lease[] = [];
  const sharedPassed: Lease[] = [];
  LEASES.forEach((lease, index) => {
    if (expires[index]! <= now) return;
    if (!meets(t, lease.pattern, path)) return;
    if (lease.agent === agent) return void own.push(lease);
    if (!exclusive && !lease.exclusive) return void sharedPassed.push(lease);
    const heldGlob = t.info[lease.pattern]!.glob;
    let why: string;
    if (heldGlob && !reqGlob) why = `The path falls inside ${lease.agent}'s glob.`;
    else if (!heldGlob && reqGlob) why = `Your glob covers ${lease.agent}'s file.`;
    else {
      const w = witness(t, lease.pattern, path);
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

/** `table` is the engine's overlap answers for this scene (reservationOverlaps, at build time). */
export default function ReservationMap({ table }: { table: OverlapTable }) {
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

  const answer = useMemo(
    () => decide(table, agent, glob, exclusive, clock.expires, clock.now),
    [table, agent, glob, exclusive, clock],
  );
  const granted = answer.holders.length === 0;
  const claimant = agentOf(agent);
  const conflictIdx = new Set(answer.holders.map((h) => h.index));

  const rows = ROWS.map((row) => {
    const leaseIdx = LEASES.findIndex((l) => covers(table, l.pattern, row));
    const claimed = covers(table, glob, row);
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
          Paths from the mcp_agent_mail_rust tree at e9041874; each reason is a Beads issue open in that repository.
          Which patterns overlap is decided by the server&apos;s own pattern_overlap.rs, compiled to WebAssembly.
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
