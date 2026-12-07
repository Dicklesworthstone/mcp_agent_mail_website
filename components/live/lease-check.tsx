"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { LiveTile } from "./tile";
import { fresh, latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { Say } from "./say";
import s from "./lease-check.module.css";

/** A small repository, and the leases three agents already hold on it. */
const TREE = [
  "Cargo.toml",
  "src/lib.rs",
  "src/auth/mod.rs",
  "src/auth/session.rs",
  "src/auth/tokens.rs",
  "src/db/schema.rs",
  "src/db/queries.rs",
  "src/api/routes.rs",
  "docs/api.md",
  "docs/guide.md",
  "tests/auth.rs",
  "tests/db.rs",
];
const HELD = [
  { agent: "GreenCastle", pattern: "src/auth/**", exclusive: true, colour: "var(--a-green)" },
  { agent: "BlueLake", pattern: "src/db/*.rs", exclusive: true, colour: "var(--a-blue)" },
  { agent: "RedStone", pattern: "docs/guide.md", exclusive: false, colour: "var(--a-red)" },
];
const ME = { agent: "PurpleBear", colour: "var(--a-purple)" };
const PRESETS = ["src/auth/session.rs", "src/**", "src/api/*.rs", "docs/*.md", "tests/**", "*.toml"];

interface MatchReply {
  covers: number[][];
}
interface RequestReply {
  results: { path: string; conflicts: number[] }[];
}

export default function LeaseCheck() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const [pattern, setPattern] = useState("src/auth/session.rs");
  const [exclusive, setExclusive] = useState(true);
  const inputId = useId();
  const clean = pattern.trim();
  const ask = clean.length > 0 && clean.length <= 200;

  const matchReq = ask ? { patterns: [...HELD.map((h) => h.pattern), clean], paths: TREE } : null;
  const requestReq = ask ? { agent: ME.agent, exclusive, paths: [clean], held: HELD } : null;
  const match = useEngine<MatchReply>("claims.match", matchReq, near);
  const request = useEngine<RequestReply>("claims.request", requestReq, near);
  // The tree may lag an edit by a moment; the verdict speaks only for the claim on screen.
  const m = latest(match);
  const r = fresh(request, requestReq);
  const mine = new Set(m?.covers[HELD.length] ?? []);
  const holderOf = (i: number) => HELD.findIndex((_, h) => m?.covers[h]?.includes(i));
  const conflicts = r?.results[0]?.conflicts ?? [];
  const verdict = !ask ? null : r ? (conflicts.length ? "conflict" : "granted") : null;
  const error = match.status === "error" ? match.error : request.status === "error" ? request.error : null;
  const said =
    verdict === "conflict"
      ? `Conflict: ${conflicts.map((c) => `${HELD[c]!.agent} holds ${HELD[c]!.pattern}`).join("; ")}.`
      : verdict === "granted"
        ? `Granted: ${exclusive ? "exclusive" : "shared"} lease on ${mine.size} file${mine.size === 1 ? "" : "s"}.`
        : "";

  return (
    <LiveTile
      ref={ref}
      area="Leases"
      colour="var(--k-green)"
      title="Will this claim collide?"
      blurb="Claim a path or glob as PurpleBear. The reservation tool's own index checks it against the leases three agents already hold."
      sources={["core/pattern_overlap.rs", "tools/reservation_index.rs"]}
      ms={r && m ? r.ms + m.ms : null}
      busy={match.status === "loading" || request.status === "loading"}
      error={error}
      controls={
        <>
          <label className={s.field} htmlFor={inputId}>
            <span className="sr">Path or glob to claim</span>
            <input
              id={inputId}
              value={pattern}
              spellCheck={false}
              autoComplete="off"
              maxLength={200}
              onChange={(e) => setPattern(e.target.value)}
            />
          </label>
          <div className="seg" role="group" aria-label="Lease mode">
            <button type="button" aria-pressed={exclusive} onClick={() => setExclusive(true)}>
              Exclusive
            </button>
            <button type="button" aria-pressed={!exclusive} onClick={() => setExclusive(false)}>
              Shared
            </button>
          </div>
          <div className={s.presets} role="group" aria-label="Try a pattern">
            {PRESETS.map((p) => (
              <button key={p} type="button" className={s.preset} aria-pressed={p === clean} onClick={() => setPattern(p)}>
                {p}
              </button>
            ))}
          </div>
        </>
      }
      stats={[
        { label: "Files it covers", value: m ? mine.size : "–" },
        { label: "Conflicts", value: r ? conflicts.length : "–", hot: conflicts.length > 0 },
        {
          label: "Verdict",
          value: verdict === "conflict" ? "Refused" : verdict === "granted" ? "Granted" : "–",
          hot: verdict === "granted",
        },
      ]}
    >
      <div className={s.board}>
        <ul className={s.tree} aria-label="Repository files and who holds them">
          {TREE.map((path, i) => {
            const h = holderOf(i);
            const holder = h >= 0 ? HELD[h] : null;
            const claimed = mine.has(i);
            const clash = claimed && holder !== null && conflicts.includes(h);
            const depth = path.split("/").length - 1;
            const name = path.split("/").pop();
            return (
              <li
                key={path}
                className={`${s.row} ${claimed ? s.mine : ""} ${clash ? s.clash : ""}`}
                style={{ "--holder": holder?.colour ?? "transparent", "--depth": depth } as CSSProperties}
              >
                <span className={s.path}>
                  {depth > 0 && <span className={s.dir}>{path.slice(0, path.lastIndexOf("/") + 1)}</span>}
                  {name}
                </span>
                {holder && (
                  <span className={s.who}>
                    {holder.agent}
                    {!holder.exclusive && <em> shared</em>}
                  </span>
                )}
                <span className="sr">
                  {claimed ? (clash ? ", your claim conflicts here" : ", covered by your claim") : ""}
                </span>
              </li>
            );
          })}
        </ul>
        <Say text={said} />
        <div className={`${s.verdict} ${verdict ? s[verdict] : ""}`} data-verdict={verdict ?? undefined}>
          {verdict === "granted" && (
            <>
              <b>Granted.</b> {mine.size === 0 ? "No file here matches yet; the lease still stands." : `${exclusive ? "Exclusive" : "Shared"} lease on ${mine.size} file${mine.size === 1 ? "" : "s"}.`}
            </>
          )}
          {verdict === "conflict" && (
            <>
              <b>Conflict.</b>{" "}
              {conflicts.map((c) => `${HELD[c]!.agent} holds ${HELD[c]!.pattern}`).join("; ")}.
            </>
          )}
          {!verdict && (ask ? "Checking…" : "Type a path or glob.")}
        </div>
      </div>
    </LiveTile>
  );
}
