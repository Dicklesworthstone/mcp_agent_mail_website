"use client";

import { Fragment, useId, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from "react";
import { LiveTile } from "./tile";
import { fresh, useEngine, useNear } from "@/lib/engine/use-engine";
import { SAMPLES } from "./scrubber-samples";
import { Say } from "./say";
import s from "./scrubber.module.css";

interface ScrubReply {
  text: string;
  redactions: number;
}

/** SECRET_PATTERNS in crates/mcp-agent-mail-share/src/scrub.rs: GitHub (2), Slack, Anthropic, Stripe,
 * OpenAI sk-, bearer, URL credentials, $…SECRET/TOKEN/KEY/PASSWORD env refs, JWT, AWS, Azure, GCP
 * private_key_id, Google API, npm, PEM private keys, GitLab, and secret assignments. */
const PATTERNS = 18;
const MARK = "[REDACTED]";
/** The engine takes at most 64 KiB per request; a message here stays well under it. */
const MAX_BODY = 6000;

type Piece = { keep: string } | { cut: string };

/**
 * Lines the scrubbed text up against the original to find what each [REDACTED] replaced: the text
 * between placeholders survives verbatim, so the gaps between those runs are the cut spans. Null
 * when the two do not line up (a reply for an older edit).
 */
function redline(original: string, scrubbed: string): Piece[] | null {
  const runs = scrubbed.split(MARK);
  if (runs.length === 1) return original === scrubbed ? [{ keep: original }] : null;
  const out: Piece[] = [];
  let pos = 0;
  for (let i = 0; i < runs.length; i++) {
    const lit = runs[i]!;
    const last = i === runs.length - 1;
    const at = i === 0 ? 0 : last ? original.length - lit.length : original.indexOf(lit, pos + 1);
    if (i === 0 ? !original.startsWith(lit) : at <= pos || (last && !original.endsWith(lit))) return null;
    if (i > 0) {
      const cut = original.slice(pos, at);
      out.push(cut === MARK ? { keep: cut } : { cut });
    }
    if (lit) out.push({ keep: lit });
    pos = at + lit.length;
  }
  return out;
}

/** A long secret shows its two ends around an ellipsis; the full text is in the title. */
const clip = (t: string) => {
  const flat = t.replace(/\s+/g, " ");
  return flat.length > 14 ? `${flat.slice(0, 7)}…${flat.slice(-4)}` : flat;
};
const count = (t: string) => t.split(MARK).length - 1;

/** The exported text: each cut span struck through, then the pill the export carries in its place. */
function Exported({ original, reply }: { original: string; reply?: ScrubReply }): ReactNode {
  if (!reply) return original;
  const pieces = redline(original, reply.text);
  if (!pieces)
    return reply.text.split(MARK).map((t, i) => (
      <Fragment key={i}>
        {i > 0 && <ins className={s.pill}>{MARK}</ins>}
        {t}
      </Fragment>
    ));
  return pieces.map((p, i) =>
    "keep" in p ? (
      <Fragment key={i}>{p.keep}</Fragment>
    ) : (
      <span key={i} className={s.cut}>
        <del title={p.cut}>{clip(p.cut)}</del>
        <ins className={s.pill}>{MARK}</ins>
      </span>
    ),
  );
}

/**
 * A textarea over a copy of its text in which the spans the scrubber would cut are marked. The copy
 * sets the height, up to `lines`, and the textarea stretches over it.
 */
function Marked({ label, value, reply, onChange, lines, single, max }: { label: string; value: string; reply?: ScrubReply; onChange(v: string): void; lines: number; single?: boolean; max: number }) {
  const id = useId();
  const back = useRef<HTMLDivElement>(null);
  const pieces = reply ? redline(value, reply.text) : null;
  const sync = (e: UIEvent<HTMLTextAreaElement>) => {
    if (back.current) back.current.scrollTop = e.currentTarget.scrollTop;
  };
  return (
    <div className={`${s.editor} ${single ? s.single : ""}`} style={{ "--lines": lines } as CSSProperties}>
      <div ref={back} className={s.backdrop} aria-hidden="true">
        {pieces
          ? pieces.map((p, i) => ("keep" in p ? <Fragment key={i}>{p.keep}</Fragment> : <mark key={i}>{p.cut}</mark>))
          : value}
        {/* A textarea shows a line after a final newline; so does the copy. */}
        {value.endsWith("\n") && "​"}
      </div>
      <label htmlFor={id} className="sr">
        {label}
      </label>
      <textarea
        id={id}
        className={s.input}
        value={value}
        rows={1}
        maxLength={max}
        spellCheck={false}
        autoComplete="off"
        onScroll={sync}
        onChange={(e) => onChange(single ? e.target.value.replace(/\n/g, " ") : e.target.value)}
      />
    </div>
  );
}

export default function Scrubber() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const [pick, setPick] = useState(0);
  const [subject, setSubject] = useState(SAMPLES[0]!.subject);
  const [body, setBody] = useState(SAMPLES[0]!.body);
  const [editing, setEditing] = useState(false);
  const sample = SAMPLES[pick]!;

  const subj = useEngine<ScrubReply>("share.scrub", { text: subject }, near);
  const bod = useEngine<ScrubReply>("share.scrub", { text: body }, near);
  // Only replies for the text on screen: an older reply would redline the wrong words.
  const rs = fresh(subj, { text: subject });
  const rb = fresh(bod, { text: body });
  const ready = !!rs && !!rb;
  const redactions = ready ? rs.redactions + rb.redactions : null;
  const total = subject.length + body.length;
  // What survives of the original: the scrubbed text less the placeholders the scrubber added.
  const kept = ready
    ? rs.text.length + rb.text.length - MARK.length * (count(rs.text) + count(rb.text) - count(subject) - count(body))
    : null;
  const busy = subj.status === "loading" || bod.status === "loading";
  const error = subj.status === "error" ? subj.error : bod.status === "error" ? bod.error : null;
  const edited = subject !== sample.subject || body !== sample.body;

  const choose = (i: number) => {
    setPick(i);
    setSubject(SAMPLES[i]!.subject);
    setBody(SAMPLES[i]!.body);
  };

  return (
    <LiveTile
      ref={ref}
      area="Share"
      colour="var(--k-rose)"
      title="Would this secret leave the machine?"
      blurb="Before a mailbox is shared with the standard preset, every subject and body passes the export scrubber, running here as written. Pick a message or edit it; each secret becomes [REDACTED]."
      sources={["share/scrub.rs"]}
      ms={rs && rb ? rs.ms + rb.ms : null}
      busy={busy}
      error={error}
      controls={
        <div className={s.presets} role="group" aria-label="Message">
          {SAMPLES.map((m, i) => (
            <button key={m.id} type="button" className={s.preset} aria-pressed={i === pick && !edited} onClick={() => choose(i)}>
              {m.label}
            </button>
          ))}
          <button type="button" className={`${s.preset} ${s.edit}`} onClick={() => setEditing(!editing)}>
            {editing ? "Done" : "Edit message"}
          </button>
        </div>
      }
      stats={[
        { label: "Redactions", value: redactions ?? "–", hot: !!redactions },
        { label: "Chars kept", value: kept === null ? "–" : `${kept}/${total}` },
        { label: "Patterns", value: PATTERNS },
      ]}
    >
      <div className={s.board}>
        <div className={s.card} style={{ "--from": sample.from.colour } as CSSProperties}>
          <header className={s.route}>
            <i aria-hidden="true" />
            <b>{sample.from.agent}</b>
            <span aria-hidden="true">→</span>
            <span className="sr">to</span>
            {sample.to}
            <em>{sample.thread}</em>
          </header>
          {editing ? (
            <>
              <Marked label="Subject" value={subject} reply={rs} onChange={setSubject} lines={3} single max={200} />
              <Marked label="Body" value={body} reply={rb} onChange={setBody} lines={14} max={MAX_BODY} />
            </>
          ) : (
            <>
              <h4 className={s.subject}>
                <Exported original={subject} reply={rs} />
              </h4>
              <p className={s.body}>
                <Exported original={body} reply={rb} />
              </p>
            </>
          )}
          <Say
            text={redactions === null ? "" : redactions === 0 ? "Nothing to redact." : `${redactions} secret${redactions === 1 ? "" : "s"} redacted.`}
          />
          <footer className={s.foot}>
            <span>{editing ? "Marked: what the scrubber cuts" : "share export · standard preset"}</span>
            <b className={redactions ? s.hit : s.clean}>
              {redactions === null
                ? "Scrubbing…"
                : redactions === 0
                  ? "Nothing to redact"
                  : `${redactions} redacted${rs!.redactions ? `, ${rs!.redactions} in the subject` : ""}`}
            </b>
          </footer>
        </div>
      </div>
    </LiveTile>
  );
}
