"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LiveTile } from "./tile";
import { latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { ROBOT_PRESETS, withFormat } from "./toon-presets";
import { Say } from "./say";
import s from "./toon.module.css";

interface ToonReply {
  toon: string;
  json: string;
  compact: string;
  tokens: { json: number; compact: number; toon: number };
}

/** A pasted value larger than this is refused before it reaches the engine. */
const MAX_CHARS = 32 * 1024;
/** Lines drawn per pane; the rest are counted. */
const MAX_LINES = 220;
const pretty = (v: unknown) => JSON.stringify(v, null, 2);
const n = (x: number) => x.toLocaleString("en-US");
const lines = (x: number) => `${n(x)} line${x === 1 ? "" : "s"}`;

function scalar(v: string, key?: number): ReactNode {
  if (!v) return null;
  if (/^[[\]{}]+$/.test(v)) return <span key={key} className={s.p}>{v}</span>;
  if (v.startsWith('"')) return <span key={key} className={s.str}>{v}</span>;
  if (/^(-?\d[\d.eE+-]*|true|false|null)$/.test(v)) return <span key={key} className={s.num}>{v}</span>;
  return <span key={key} className={s.txt}>{v}</span>;
}

/** Splits a TOON row on the commas that sit outside quotes, keeping the commas. */
function cells(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"' && text[i - 1] !== "\\") quoted = !quoted;
    if (c === "," && !quoted) {
      out.push(scalar(cur, out.length), <span key={`c${i}`} className={s.p}>,</span>);
      cur = "";
    } else cur += c;
  }
  out.push(scalar(cur, out.length));
  return out;
}

const JSON_LINE = /^(\s*)(?:("(?:[^"\\]|\\.)*")(: ))?(.*?)(,?)$/;
function jsonLine(line: string): ReactNode {
  const [, ind, key, colon, val, comma] = JSON_LINE.exec(line) ?? ["", "", "", "", line, ""];
  return (
    <>
      {ind}
      {key && <span className={s.k}>{key}</span>}
      {colon && <span className={s.p}>{colon}</span>}
      {scalar(val ?? "")}
      {comma && <span className={s.p}>,</span>}
    </>
  );
}

const TOON_KEY = /^((?:"(?:[^"\\]|\\.)*"|[^\s:[{"][^:[{]*?)?)(\[[^\]]*\])?(\{[^}]*\})?:(?: (.*))?$/;
/** TOON lines with their roles: a tabular header opens rows at a deeper indent. */
function toonLines(text: string): { node: ReactNode; cls: string }[] {
  let rowIndent = -1;
  return text.split("\n").map((line) => {
    const ind = line.length - line.trimStart().length;
    if (rowIndent >= 0 && ind > rowIndent) return { node: <>{line.slice(0, ind)}{cells(line.slice(ind))}</>, cls: s.tr! };
    rowIndent = -1;
    const dash = line.slice(ind).startsWith("- ") ? 2 : 0;
    const rest = line.slice(ind + dash);
    const m = TOON_KEY.exec(rest);
    const lead = (
      <>
        {line.slice(0, ind)}
        {dash > 0 && <span className={s.p}>- </span>}
      </>
    );
    if (!m) return { node: <>{lead}{cells(rest)}</>, cls: "" };
    const [, key, len, fields, val] = m;
    if (fields) rowIndent = ind + dash;
    return {
      node: (
        <>
          {lead}
          {key && <span className={s.k}>{key}</span>}
          {len && <span className={s.len}>{len}</span>}
          {fields && <span className={s.fields}>{fields}</span>}
          <span className={s.p}>:</span>
          {val !== undefined && " "}
          {val !== undefined && (len ? cells(val) : scalar(val))}
        </>
      ),
      cls: fields ? s.th! : "",
    };
  });
}

function Lines({ lines, total }: { lines: { node: ReactNode; cls: string }[]; total: number }) {
  return (
    <>
      {lines.slice(0, MAX_LINES).map((l, i) => (
        <span key={i} className={`${s.line} ${l.cls}`}>
          {l.node}
        </span>
      ))}
      {total > MAX_LINES && <span className={`${s.line} ${s.more}`}>… {n(total - MAX_LINES)} more lines</span>}
    </>
  );
}

/** One row of the token meter: whole blocks of `unit` tokens, a partial last block, and ghosts up to `of`. */
function Meter({ label, tokens, of, unit, toon }: { label: string; tokens: number | null; of: number; unit: number; toon?: boolean }) {
  const cols = Math.max(1, Math.ceil(of / unit));
  const filled = tokens === null ? 0 : tokens / unit;
  return (
    <div className={`${s.meterRow} ${toon ? s.meterToon : ""}`}>
      <span className={s.meterLabel}>{label}</span>
      <svg className={s.blocks} viewBox={`0 0 ${cols * 10} 10`} preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: cols }, (_, i) => {
          const part = Math.min(1, Math.max(0, filled - i));
          return (
            <g key={i}>
              {part < 1 && <rect className={s.ghost} x={i * 10 + 0.5} y={0.5} width={7.5} height={9} />}
              {part > 0 && <rect className={s.cell} x={i * 10} y={0} width={8.5 * part} height={10} />}
            </g>
          );
        })}
      </svg>
      <span className={s.meterValue}>{tokens === null ? "–" : n(tokens)}</span>
    </div>
  );
}

const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

/** Scrolls a pane so the first line passing `test` sits at its top. */
function scrollTo(pane: HTMLPreElement | null, text: string, test: (line: string) => boolean) {
  const i = text.split("\n").findIndex(test);
  const line = pane?.children[i] as HTMLElement | undefined;
  if (pane && line) pane.scrollTop = Math.max(0, line.offsetTop - pane.offsetTop - 8);
}

export default function Toon() {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  const [preset, setPreset] = useState(0);
  // The reader's own JSON once they edit, until they pick a preset again.
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const areaId = useId();
  const errId = useId();
  const chosen = ROBOT_PRESETS[preset]!;
  const mine = draft !== null;

  const parsed = useMemo((): { value?: unknown; error?: string } => {
    if (draft === null) return { value: chosen.value };
    if (draft.length > MAX_CHARS) return { error: `Keep it under ${MAX_CHARS / 1024} KB.` };
    try {
      return { value: JSON.parse(draft) };
    } catch (e) {
      return { error: String((e as Error).message).split("\n")[0]!.replace(/ in JSON at position \d+/, "") };
    }
  }, [draft, chosen]);
  const ok = "value" in parsed;
  // The CLI labels each reply with its own format (serialize_envelope_with_format), so the JSON
  // side is encoded with `_meta.format: "json"` and the TOON side with "toon".
  const jv = ok ? withFormat(parsed.value, "json") : undefined;
  const tv = ok ? withFormat(parsed.value, "toon") : undefined;
  // A value with no _meta.format encodes the same both ways: one call answers for both panes.
  const one = ok && jv === tv;
  const a = useEngine<ToonReply>("robot.toon", ok ? { value: jv } : null, near);
  const b = useEngine<ToonReply>("robot.toon", ok && !one ? { value: tv } : null, near);
  const rj = latest(a);
  const rt = one ? rj : latest(b);
  const busy = a.status === "loading" || b.status === "loading";
  const error = a.status === "error" ? a.error : b.status === "error" ? b.error : null;

  const jsonText = rj?.json ?? pretty(withFormat(chosen.value, "json"));
  const toonText = rt?.toon ?? "";
  const jsonView = jsonText.split("\n").map((l) => ({ node: jsonLine(l), cls: "" }));
  const toonView = toonText ? toonLines(toonText) : [];
  const prettyCount = jsonView.length;
  const jsonCount = editing && draft !== null ? draft.split("\n").length : prettyCount;
  const toonCount = toonText ? toonText.split("\n").length : 0;

  const tj = rj?.tokens.json ?? null;
  const tt = rt?.tokens.toon ?? null;
  const top = Math.max(tj ?? 1, tt ?? 1);
  const unit = STEPS.find((u) => top / u <= 48) ?? 20000;
  const saved = tj !== null && tt !== null ? Math.round((1 - tt / tj) * 100) : null;
  const stale = !ok || busy;

  // Both panes open on the reply's main data, where TOON's table replaces JSON's repeated keys.
  const jsonPane = useRef<HTMLPreElement>(null);
  const toonPane = useRef<HTMLPreElement>(null);
  const anchor = mine ? null : chosen.anchor;
  useEffect(() => {
    if (!anchor) return;
    scrollTo(jsonPane.current, jsonText, (l) => l.startsWith(`  "${anchor}":`));
    scrollTo(toonPane.current, toonText, (l) => l.startsWith(`${anchor}[`) || l.startsWith(`${anchor}:`));
  }, [anchor, jsonText, toonText]);

  const pick = (i: number) => {
    setPreset(i);
    setDraft(null);
    setEditing(false);
  };
  /** Editing starts from the reply on screen; finishing keeps valid JSON and drops broken JSON. */
  const toggleEdit = () => {
    if (!editing) setDraft(draft ?? pretty(chosen.value));
    else if (!ok) setDraft(null);
    setEditing(!editing);
  };

  return (
    <LiveTile
      ref={ref}
      area="Robot mode"
      colour="var(--k-orange)"
      title="Same answer, fewer tokens"
      blurb="At a terminal, or with --format toon, am robot encodes each reply with tru's json_to_toon, the call running here. Pick a reply or edit its JSON; tru's own estimate counts the tokens."
      sources={["tru · json_to_toon", "cli/robot_commands.rs"]}
      ms={rj && rt ? (one ? rj.ms : rj.ms + rt.ms) : null}
      busy={busy}
      error={error}
      controls={
        <div className={s.presets} role="group" aria-label="am robot reply">
          {ROBOT_PRESETS.map((p, i) => (
            <button key={p.id} type="button" className={s.preset} aria-pressed={!mine && i === preset} onClick={() => pick(i)}>
              {p.label}
            </button>
          ))}
        </div>
      }
      stats={[
        { label: "JSON tokens", value: tj === null ? "–" : n(tj) },
        { label: "TOON tokens", value: tt === null ? "–" : n(tt), hot: true },
        {
          label: saved !== null && saved < 0 ? "Extra" : "Saved",
          value: saved === null ? "–" : `${Math.abs(saved)}%`,
          hot: saved !== null && saved > 0,
        },
      ]}
    >
      <div className={s.board}>
        <p className={s.cmd}>
          <span aria-hidden="true">❯</span> {mine ? "your JSON → toon::json_to_toon" : chosen.cmd}
          <em>{mine ? "edited" : "--format json | toon"}</em>
        </p>
        <div className={s.panes}>
          <section className={s.pane} aria-label="The reply as JSON">
            <header>
              <b>JSON</b>
              <span>{lines(jsonCount)}</span>
              <button
                type="button"
                className={s.edit}
                aria-label={editing ? "Stop editing the JSON" : "Edit the JSON"}
                onClick={toggleEdit}
              >
                {editing ? "done" : "edit"}
              </button>
            </header>
            {editing ? (
              <>
                <label htmlFor={areaId} className="sr">
                  Reply as JSON, editable
                </label>
                <textarea
                  id={areaId}
                  className={s.code}
                  value={draft ?? ""}
                  wrap="off"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={!ok}
                  aria-describedby={!ok ? errId : undefined}
                  onChange={(e) => setDraft(e.target.value)}
                />
                {!ok && (
                  <p id={errId} className={s.parse}>
                    {parsed.error}
                  </p>
                )}
              </>
            ) : (
              <pre ref={jsonPane} className={s.code} tabIndex={0}>
                <Lines lines={jsonView} total={jsonView.length} />
              </pre>
            )}
          </section>
          <section className={`${s.pane} ${s.toonPane} ${stale ? s.stale : ""}`} aria-label="The same reply as TOON">
            <header>
              <b>TOON</b>
              <span>{toonCount ? lines(toonCount) : "…"}</span>
            </header>
            <pre ref={toonPane} className={s.code} tabIndex={0}>
              {toonView.length ? (
                <Lines lines={toonView} total={toonView.length} />
              ) : (
                <span className={s.skeleton} aria-hidden="true">
                  {[62, 80, 48, 90, 70, 36, 84].map((w, i) => (
                    <i key={i} style={{ "--w": `${w}%` } as CSSProperties} />
                  ))}
                </span>
              )}
            </pre>
          </section>
        </div>
        <div className={s.meter}>
          <Meter label="JSON" tokens={tj} of={top} unit={unit} />
          <Meter label="TOON" tokens={tt} of={top} unit={unit} toon />
          <Say
            text={
              !ok
                ? "Fix the JSON to encode it."
                : saved === null
                  ? ""
                  : `TOON: ${saved >= 0 ? `${saved}% fewer` : `${-saved}% more`} tokens than JSON.`
            }
          />
          <p className={s.verdict}>
            {!ok ? (
              "Fix the JSON to encode it."
            ) : saved === null ? (
              "Encoding…"
            ) : (
              <>
                <b>{saved >= 0 ? `${saved}% fewer tokens` : `${-saved}% more tokens`}</b>
                {editing ? " than pretty JSON" : ` · ${lines(toonCount)}, not ${n(prettyCount)}`}
                <span className={s.unit}>
                  <i aria-hidden="true" /> {n(unit)} token{unit === 1 ? "" : "s"}
                </span>
              </>
            )}
          </p>
        </div>
      </div>
    </LiveTile>
  );
}
