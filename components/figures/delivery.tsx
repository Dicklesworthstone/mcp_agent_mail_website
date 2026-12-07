"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Figure } from "@/components/home/figure";
import { JsonText, pretty, useShown } from "@/components/figures/protocol-sequence";
import s from "./delivery.module.css";

/*
 * Three short stories about delivery, with the field names and error codes the Rust server uses:
 * - idempotency keys: crates/mcp-agent-mail-tools/src/idempotency.rs (IDEMPOTENCY_DOC, line 82;
 *   the conflict error, line 161) and send_message's Idempotency section in messaging.rs;
 * - durable inbox events: fetch_inbox_events in messaging.rs:5644 and the cursor errors in
 *   crates/mcp-agent-mail-db/src/queries.rs:12987-12996;
 * - receipts: get_message_delivery_receipt in messaging.rs:5786.
 * It continues the acme-api session of the Coordination chapter. IDs, keys and times are illustrative.
 */

const PROJECT = "/data/projects/acme-api";
const DAY = "2026-12-04T";
/** How long a key is remembered by default: AM_IDEMPOTENCY_RETENTION_SECS, idempotency.rs:82. */
const KEY_RETENTION_H = 24;
/** The deadline a timed-out call missed: idempotency.rs:82 ("the 30s JSON-RPC deadline"). */
const DEADLINE_S = 30;

type Io = { json: unknown; abridged?: boolean } | { text: string };
interface Step {
  short: string;
  title: string;
  text: ReactNode;
  tool: string;
  request: Io;
  reply: Io;
  chip: [string, string];
}

const c = (x: string) => <code className="c">{x}</code>;

/* ================================================================================================
   A. A timeout, then a retry with the same idempotency key
   ================================================================================================ */

const KEY = "bl-br412-green-01";
const SEND = {
  project_key: PROJECT,
  sender_name: "BlueLake",
  to: ["GreenCastle"],
  subject: "[br-412] SessionStore tests are green",
  body_md: "Every test in `tests/api/session_*` passes against `SessionStore`.",
  thread_id: "br-412",
  idempotency_key: KEY,
};
const FP = "9c1f04d2b87e3a65…";
const FP2 = "4e7a2b19c05d8f31…";

const A: Step[] = [
  {
    short: "Timeout",
    title: "The send lands; the reply does not.",
    text: (
      <>
        BlueLake sends with an {c("idempotency_key")}. The server commits message 1506 and its archive copy, but the
        reply misses the call&apos;s {DEADLINE_S}-second deadline. Did it send?
      </>
    ),
    tool: "send_message",
    request: { json: SEND },
    reply: { text: `No reply within ${DEADLINE_S} s.\nThe server had already committed message 1506.` },
    chip: ["warn", "timed out"],
  },
  {
    short: "Retry",
    title: "Retry with the same key.",
    text: (
      <>
        Same arguments, same key. The server finds the key, matches the payload&apos;s fingerprint and replays the
        original result: the same ID with {c("idempotent_replay: true")}. Still one message, one archive write.
      </>
    ),
    tool: "send_message",
    request: { json: SEND },
    reply: {
      abridged: true,
      json: {
        deliveries: [
          {
            project: PROJECT,
            payload: {
              id: 1506,
              thread_id: "br-412",
              subject: "[br-412] SessionStore tests are green",
              created_ts: `${DAY}14:58:03.881407Z`,
              from: "BlueLake",
              to: ["GreenCastle"],
            },
          },
        ],
        count: 1,
        idempotent_replay: true,
      },
    },
    chip: ["ok", "replayed"],
  },
  {
    short: "Conflict",
    title: "Same key, different body.",
    text: (
      <>
        Reusing the key for a changed payload is refused with {c("IDEMPOTENCY_KEY_CONFLICT")}; the original message
        stands. Keys are scoped to the project and the tool, and remembered for {KEY_RETENTION_H} hours by default.
      </>
    ),
    tool: "send_message",
    request: {
      json: { ...SEND, body_md: "Every API test passes against `SessionStore`, refresh included." },
    },
    reply: {
      abridged: true,
      json: {
        error: {
          type: "IDEMPOTENCY_KEY_CONFLICT",
          message: `idempotency_key '${KEY}' for tool 'send_message' was already used with a different payload. The original request stands; do not retry a changed payload under the same key. Use a fresh idempotency_key for a genuinely new request.`,
          recoverable: false,
          data: {
            tool: "send_message",
            idempotency_key: KEY,
            original_fingerprint: FP,
            attempted_fingerprint: FP2,
          },
        },
      },
    },
    chip: ["bad", "refused"],
  },
];

const ATTEMPTS = [
  { at: "14:58:03", req: "send_message", reply: "no reply", tone: "lost" },
  { at: "14:58:41", req: "same call, same key", reply: "replay · id 1506", tone: "ok" },
  { at: "14:59:02", req: "same key, new body", reply: "IDEMPOTENCY_KEY_CONFLICT", tone: "bad" },
] as const;

function Retry({ step }: { step: number }) {
  return (
    <div className={s.retry}>
      <div className={s.duo}>
        <span className={s.duoHead} style={{ "--c": "var(--a-blue)" } as CSSProperties}>
          <i aria-hidden="true" />
          BlueLake
        </span>
        <span className={s.duoHead} style={{ "--c": "#e9eef6" } as CSSProperties}>
          <i aria-hidden="true" />
          Agent Mail
        </span>
        {ATTEMPTS.map((a, i) => {
          const n = i + 1;
          const when = n === step ? "now" : n < step ? "past" : "next";
          return (
            <div key={n} className={s.attempt} data-when={when} data-tone={a.tone}>
              <span className={`${s.aAt} num`}>
                <b>try {n}</b> {a.at}
              </span>
              <span className={s.aLane}>
                <span className={s.aReqLabel}>
                  {a.req}
                  <span className={s.key}> · {KEY}</span>
                </span>
                <span className={s.aReq} />
                <span className={s.aRep} />
                <span className={s.aRepLabel}>
                  {a.tone === "lost" ? "⏱" : a.tone === "ok" ? "✓" : "✕"} {a.reply}
                </span>
                {n === 1 && <span className={s.commit}>commit 1506 ✓</span>}
              </span>
            </div>
          );
        })}
      </div>

      <div className={s.ledger}>
        <p className="micro">On the server after this step</p>
        <div className={s.tables}>
          <div className={s.table}>
            <p className={s.tHead}>
              <span>messages</span>
              <span className={`${s.count} num`} data-pulse={step === 2 || undefined}>
                1 row
              </span>
            </p>
            <p className={s.tRow}>
              <span className="num">1506</span>
              <span className={s.tSub}>[br-412] SessionStore tests are green</span>
            </p>
            <p className={s.tNote} data-on={step >= 2 || undefined}>
              {step === 2 ? "replayed, not written again" : "unchanged"}
            </p>
          </div>
          <div className={s.table}>
            <p className={s.tHead}>
              <span>idempotency_keys</span>
              <span className={`${s.count} num`}>1 row</span>
            </p>
            <p className={s.tRow}>
              <span className={s.mono}>send_message</span>
              <span className={s.mono}>{KEY}</span>
              <span className={`${s.mono} ${s.dim}`}>{FP.slice(0, 8)}…</span>
              <span className="num">→ 1506</span>
            </p>
            <p className={`${s.tNote} ${s.bad}`} data-on={step === 3 || undefined}>
              ✕ {FP2.slice(0, 8)}… differs: refused
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================================================================================
   B. A monitor reads fetch_inbox_events, crashes, restarts from its saved cursor
   ================================================================================================ */

/** BlueLake's deliveries by cursor; the cursors between them are other agents' deliveries. */
const EVENTS: { cursor: number; id: number; kind: string }[] = [
  { cursor: 42, id: 1494, kind: "to" },
  { cursor: 44, id: 1499, kind: "to" },
  { cursor: 46, id: 1501, kind: "project" },
  { cursor: 47, id: 1503, kind: "to" },
  { cursor: 49, id: 1507, kind: "to" },
  { cursor: 50, id: 1509, kind: "to" },
];
const ev = (...cursors: number[]) =>
  EVENTS.filter((e) => cursors.includes(e.cursor)).map((e) => ({ cursor: e.cursor, message_id: e.id, kind: e.kind }));

/** The track: two zones, cursors 41 to 50, and one zone past the tail. Widths in fr. */
const SLOTS: { key: string; w: number; zone?: "pruned" | "kept" | "ahead"; cursor?: number }[] = [
  { key: "pruned", w: 1.7, zone: "pruned" },
  { key: "kept", w: 1.7, zone: "kept" },
  ...Array.from({ length: 10 }, (_, i) => ({ key: String(41 + i), w: 1, cursor: 41 + i })),
  { key: "ahead", w: 1.7, zone: "ahead" },
];
const TOTAL = SLOTS.reduce((a, x) => a + x.w, 0);
const centre = (key: string) => {
  let left = 0;
  for (const x of SLOTS) {
    if (x.key === key) return ((left + x.w / 2) / TOTAL) * 100;
    left += x.w;
  }
  return 0;
};

/** Per step: the saved cursor, each event's state, the monitor's state, and a refused position. */
const B_STATE: {
  saved: number;
  state: Record<number, "done" | "lost" | "waiting" | "future">;
  monitor: "running" | "crashed" | "restarted" | "parked";
  bad?: { slot: string; label: string };
}[] = [
  { saved: 46, monitor: "running", state: { 42: "done", 44: "done", 46: "done", 47: "waiting", 49: "future", 50: "future" } },
  {
    saved: 46,
    monitor: "crashed",
    state: { 42: "done", 44: "done", 46: "done", 47: "lost", 49: "lost", 50: "future" },
    bad: { slot: "47", label: "crashed here" },
  },
  { saved: 50, monitor: "restarted", state: { 42: "done", 44: "done", 46: "done", 47: "done", 49: "done", 50: "done" } },
  {
    saved: 50,
    monitor: "running",
    state: { 42: "done", 44: "done", 46: "done", 47: "done", 49: "done", 50: "done" },
    bad: { slot: "ahead", label: "after 1503" },
  },
  {
    saved: 8,
    monitor: "parked",
    state: { 42: "waiting", 44: "waiting", 46: "waiting", 47: "waiting", 49: "waiting", 50: "waiting" },
    bad: { slot: "pruned", label: "after 8" },
  },
];
const flagSlot = (saved: number) => (saved < 12 ? "pruned" : saved < 41 ? "kept" : String(saved));

const PAGE = (after: number, limit: number) => ({ project_key: PROJECT, agent_name: "BlueLake", after, limit });

const B: Step[] = [
  {
    short: "Read",
    title: "Read a page, then save the cursor.",
    text: (
      <>
        The monitor resumes after its saved cursor, 41. It processes the three events it gets and only then saves{" "}
        {c("next_cursor")}, 46. {c("has_more")} says another page is waiting.
      </>
    ),
    tool: "fetch_inbox_events",
    request: { json: PAGE(41, 3) },
    reply: {
      abridged: true,
      json: { events: ev(42, 44, 46), next_cursor: 46, has_more: true, oldest_available_cursor: 12, tail_cursor: 47 },
    },
    chip: ["ok", "3 events"],
  },
  {
    short: "Crash",
    title: "A crash before the work is done.",
    text: (
      <>
        The next page brings 47 and 49, and the monitor dies before processing them. Nothing was saved, so its cursor
        is still 46.
      </>
    ),
    tool: "fetch_inbox_events",
    request: { json: PAGE(46, 3) },
    reply: {
      abridged: true,
      json: { events: ev(47, 49), next_cursor: 49, has_more: false, oldest_available_cursor: 12, tail_cursor: 49 },
    },
    chip: ["warn", "not processed"],
  },
  {
    short: "Restart",
    title: "Restart from the saved cursor.",
    text: (
      <>
        It reads after 46 again: 47, 49 and the newer 50. Each delivery is processed once, with no gap and no
        duplicate. The numbers skip because cursors count the whole project&apos;s deliveries: 43, 45 and 48 went to
        other agents.
      </>
    ),
    tool: "fetch_inbox_events",
    request: { json: PAGE(46, 100) },
    reply: {
      abridged: true,
      json: { events: ev(47, 49, 50), next_cursor: 50, has_more: false, oldest_available_cursor: 12, tail_cursor: 50 },
    },
    chip: ["ok", "caught up"],
  },
  {
    short: "ID ≠ cursor",
    title: "A message ID is never a cursor.",
    text: (
      <>
        Passing message 1503 as {c("after")} names a position past the durable tail. The read fails with{" "}
        {c("CURSOR_AHEAD")} rather than returning an empty page that looks like silence.
      </>
    ),
    tool: "fetch_inbox_events",
    request: { json: PAGE(1503, 100) },
    reply: {
      json: {
        error: {
          type: "CURSOR_AHEAD",
          message: "cursor_ahead after=1503 tail_cursor=50",
          recoverable: true,
          data: { after: 1503, tail_cursor: 50 },
        },
      },
    },
    chip: ["bad", "CURSOR_AHEAD"],
  },
  {
    short: "Expired",
    title: "History ran out under a stopped monitor.",
    text: (
      <>
        A monitor that stopped at cursor 8 comes back after retention pruned through 11. Its read fails with{" "}
        {c("CURSOR_EXPIRED")} and names {c("oldest_available_cursor")}; once it has handled the loss it resumes after
        11, or from the present with {c("position_now")}.
      </>
    ),
    tool: "fetch_inbox_events",
    request: { json: PAGE(8, 100) },
    reply: {
      json: {
        error: {
          type: "CURSOR_EXPIRED",
          message: "cursor_expired after=8 oldest_available_cursor=12",
          recoverable: false,
          data: { after: 8, oldest_available_cursor: 12 },
        },
      },
    },
    chip: ["bad", "CURSOR_EXPIRED"],
  },
];

const MONITOR_LABEL = {
  running: "monitor running",
  crashed: "monitor crashed",
  restarted: "monitor restarted",
  parked: "a monitor stopped at 8, days ago",
};

function Monitor({ step }: { step: number }) {
  const st = B_STATE[step - 1]!;
  const processed = EVENTS.filter((e) => st.state[e.cursor] === "done");
  return (
    <div className={s.monitor}>
      <div className={s.mHead}>
        <span className={s.mState} data-state={st.monitor}>
          <i aria-hidden="true" />
          {MONITOR_LABEL[st.monitor]}
        </span>
        <span className={`${s.saved} num`}>
          saved cursor <b>{st.saved}</b>
        </span>
      </div>

      <div
        className={s.cursorTrack}
        style={{ gridTemplateColumns: SLOTS.map((x) => `${x.w}fr`).join(" ") } as CSSProperties}
        role="img"
        aria-label={`Cursors 41 to 50. Processed: ${processed.map((e) => e.cursor).join(", ") || "none"}. Saved cursor ${st.saved}.`}
      >
        {SLOTS.map((x) => {
          if (x.zone) {
            return (
              <span key={x.key} className={s.zone} data-zone={x.zone}>
                <span className={s.zTop}>
                  {x.zone === "pruned" ? "≤ 11" : x.zone === "kept" ? "12–40" : "> 50"}
                </span>
                <span className={s.zBar} aria-hidden="true" />
                <span className={s.zBottom}>{x.zone === "pruned" ? "pruned" : x.zone === "kept" ? "retained" : "not issued"}</span>
              </span>
            );
          }
          const e = EVENTS.find((y) => y.cursor === x.cursor);
          const state = e ? st.state[e.cursor] : x.cursor === 41 ? (st.monitor === "parked" ? "waiting" : "done") : "other";
          return (
            <span key={x.key} className={s.slot} data-state={state} data-mine={!!e || x.cursor === 41 || undefined}>
              <span className={`${s.cur} num`}>{x.cursor}</span>
              <i className={s.node} aria-hidden="true" />
              <span className={`${s.msgId} num`}>{e ? e.id : x.cursor === 41 ? "" : "other"}</span>
            </span>
          );
        })}
        <span className={s.flag} style={{ "--x": `${centre(flagSlot(st.saved))}%` } as CSSProperties} aria-hidden="true">
          <span>
            <i />
            saved
          </span>
        </span>
        {B_STATE.map((b, i) =>
          b.bad ? (
            <span
              key={i}
              className={s.badMark}
              data-on={i + 1 === step || undefined}
              data-edge={b.bad.slot === "ahead" ? "right" : "left"}
              style={{ "--x": `${centre(b.bad.slot)}%` } as CSSProperties}
              aria-hidden="true"
            >
              <span>
                <b>✕</b> {b.bad.label}
              </span>
            </span>
          ) : null,
        )}
      </div>

      <div className={s.keyRow} aria-hidden="true">
        <span>
          <i data-k="done" /> processed
        </span>
        <span>
          <i data-k="lost" /> fetched, not processed
        </span>
        <span>
          <i data-k="waiting" /> delivered, not read yet
        </span>
        <span>
          <i data-k="other" /> another agent&apos;s delivery
        </span>
      </div>

      <div className={s.tally}>
        <span className="micro">Processed</span>
        <span className={s.tallyList}>
          {EVENTS.map((e) => (
            <span key={e.cursor} className={`${s.tallyChip} num`} data-on={st.state[e.cursor] === "done" || undefined}>
              {e.cursor}
              <small>×1</small>
            </span>
          ))}
        </span>
        <span className={s.tallyVerdict} data-on={step >= 3 || undefined} data-tone={step === 5 ? "warn" : undefined}>
          {step === 5 ? "a loss is reported, never skipped" : "no gap · no duplicate"}
        </span>
      </div>
    </div>
  );
}

/* ================================================================================================
   C. One receipt, three recipients, three different states
   ================================================================================================ */

type Rcpt = { name: string; kind: "to" | "cc"; colour: string; signal?: string; ack?: string; digest: string };
const RCPTS: Rcpt[] = [
  { name: "BlueLake", kind: "to", colour: "var(--a-blue)", signal: "15:05:02.117906", ack: "15:06:40.553120", digest: "5e0c9a41b27d63f8…" },
  { name: "RedStone", kind: "to", colour: "var(--a-red)", signal: "15:05:02.121374", digest: "0f48d6b1e9a2c375…" },
  { name: "GoldFox", kind: "cc", colour: "var(--a-gold)", digest: "d41e8a07c3b95f26…" },
];
const SENT = "15:05:02.104331";

function receipt(step: number) {
  return {
    message_id: 1510,
    project_id: 3,
    persisted: true,
    persisted_at: `${DAY}${SENT}Z`,
    recipients: RCPTS.map((r) => {
      const signaled = step >= 2 && !!r.signal;
      const acked = step >= 3 && !!r.ack;
      return {
        recipient: r.name,
        kind: r.kind,
        persisted: true,
        signaled,
        signal_receipts: signaled
          ? [{ delivery_route: "filesystem_signal", signal_path_digest: r.digest, observed_at: `${DAY}${r.signal}Z` }]
          : [],
        acknowledged: acked,
        acknowledged_at: acked ? `${DAY}${r.ack}Z` : null,
      };
    }),
  };
}

const RECEIPT_REQ = { project_key: PROJECT, message_id: 1510 };
const C: Step[] = [
  {
    short: "Persisted",
    title: "Persisted for every recipient.",
    text: (
      <>
        GreenCastle mails BlueLake and RedStone, with GoldFox on cc, and asks for acks. Once the message commits, the
        receipt lists each public recipient as persisted.
      </>
    ),
    tool: "get_message_delivery_receipt",
    request: { json: RECEIPT_REQ },
    reply: { json: receipt(1) },
    chip: ["ok", "3 persisted"],
  },
  {
    short: "Signaled",
    title: "Signaled, where a signal was written.",
    text: (
      <>
        BlueLake and RedStone each have a signal receipt bound to message 1510. GoldFox&apos;s signal was debounced, so
        it is persisted but not signaled, and the receipt does not pretend otherwise.
      </>
    ),
    tool: "get_message_delivery_receipt",
    request: { json: RECEIPT_REQ },
    reply: { json: receipt(2), abridged: true },
    chip: ["ok", "2 signaled"],
  },
  {
    short: "Acknowledged",
    title: "Acknowledged by one of three.",
    text: (
      <>
        BlueLake calls {c("acknowledge_message")}; RedStone and GoldFox have not yet. Blind copies never appear: this
        lookup lists only {c("to")} and {c("cc")} recipients.
      </>
    ),
    tool: "get_message_delivery_receipt",
    request: { json: RECEIPT_REQ },
    reply: { json: receipt(3), abridged: true },
    chip: ["ok", "1 acknowledged"],
  },
];

function ReceiptMatrix({ step }: { step: number }) {
  const cols = ["persisted", "signaled", "acknowledged"] as const;
  return (
    <div className={s.receipt}>
      <div className={s.mx} role="table" aria-label="Delivery receipt for message 1510">
        <div className={s.mxRow} role="row">
          <span role="columnheader" className={s.mxCorner}>
            <span className="num">1510</span> · [br-412] SessionStore lands at 15:30
          </span>
          {cols.map((k) => (
            <span key={k} role="columnheader" className={s.mxHead}>
              {k}
            </span>
          ))}
        </div>
        {RCPTS.map((r) => {
          const cells: [boolean, string][] = [
            [true, SENT],
            [step >= 2 && !!r.signal, step >= 2 ? (r.signal ?? "debounced") : "not yet"],
            [step >= 3 && !!r.ack, step >= 3 && r.ack ? r.ack : "waiting"],
          ];
          return (
            <div key={r.name} className={s.mxRow} role="row">
              <span role="rowheader" className={s.mxWho} style={{ "--c": r.colour } as CSSProperties}>
                <i aria-hidden="true" />
                {r.name}
                <span className={s.kind}>{r.kind}</span>
              </span>
              {cells.map(([on, label], i) => (
                <span key={i} role="cell" className={s.cell} data-on={on || undefined}>
                  <i aria-hidden="true" />
                  <span className="num">{on ? label.slice(0, 12) : label}</span>
                  <span className="sr">{on ? "yes" : "no"}</span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <dl className={s.defs}>
        <div>
          <dt>persisted</dt>
          <dd>the message is committed for this recipient</dd>
        </div>
        <div>
          <dt>signaled</dt>
          <dd>a signal receipt for this message was appended after its signal write succeeded</dd>
        </div>
        <div>
          <dt>acknowledged</dt>
          <dd>the recipient called acknowledge_message</dd>
        </div>
      </dl>
    </div>
  );
}

/* ================================================================================================
   The figure
   ================================================================================================ */

const STORIES = [
  { id: "a", label: "Retry a send", short: "Retry", steps: A, Visual: Retry },
  { id: "b", label: "Resume a monitor", short: "Restart", steps: B, Visual: Monitor },
  { id: "c", label: "Read a receipt", short: "Receipt", steps: C, Visual: ReceiptMatrix },
] as const;
type StoryId = (typeof STORIES)[number]["id"];
const FIRST_STEPS = STORIES.map((x) => `${x.id}-1`);

function Well({ st }: { st: Step }) {
  return (
    <div className={`well ${s.well}`}>
      <div className="well-head">
        <span>REQUEST</span>
        <span className={s.tool}>{st.tool}</span>
      </div>
      <pre>{"json" in st.request ? <JsonText text={pretty(st.request.json, 60)} /> : st.request.text}</pre>
      <div className={`well-head ${s.mid}`}>
        <span>
          {"json" in st.reply && (st.reply.json as { error?: unknown }).error ? "ERROR" : "REPLY"}
          {"json" in st.reply && st.reply.abridged ? " · ABRIDGED" : ""}
        </span>
        <span className={`chip ${st.chip[0]}`}>{st.chip[1]}</span>
      </div>
      <pre>
        {"json" in st.reply ? <JsonText text={pretty(st.reply.json, 60)} /> : <span className="m">{st.reply.text}</span>}
      </pre>
    </div>
  );
}

/** Idempotent retries, durable inbox event cursors, and per-recipient delivery receipts. */
export default function DeliveryFigure() {
  const [story, setStory] = useState<StoryId>("a");
  const [steps, setSteps] = useState<Record<StoryId, number>>({ a: 1, b: 1, c: 1 });
  const go = (id: StoryId, n: number) => setSteps((x) => ({ ...x, [id]: n }));
  // A step's request and reply are built the first time the step is shown; each story's first step
  // is there from the start, so switching stories only fades whole stories, as before. The wells sit
  // absolutely in a box of fixed height, so the figure's size never depends on which of them exist.
  const shown = useShown(`${story}-${steps[story]}`, FIRST_STEPS);

  return (
    <Figure
      title="A timeout, a retry and a restart"
      tag="Delivery guarantees"
      foot={
        <>
          Fields and error codes from <code className="c">send_message</code>,{" "}
          <code className="c">fetch_inbox_events</code> and <code className="c">get_message_delivery_receipt</code> in{" "}
          <code className="c">crates/mcp-agent-mail-tools/src/messaging.rs</code> and{" "}
          <code className="c">idempotency.rs</code>. Replies abridged where marked; IDs, keys and times are
          illustrative.
        </>
      }
    >
      <div className={s.root}>
        <div className="seg" role="group" aria-label="Story">
          {STORIES.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={story === x.id}
              data-story={x.id}
              onClick={() => setStory(x.id)}
            >
              <span className={`${s.segNum} num`}>{i + 1}</span>
              <span className={s.long}>{x.label}</span>
              <span className={s.short}>{x.short}</span>
            </button>
          ))}
        </div>

        <div className={s.stories}>
          {STORIES.map((x) => {
            const n = steps[x.id];
            const on = story === x.id;
            const Visual = x.Visual;
            return (
              <section
                key={x.id}
                className={s.story}
                data-on={on || undefined}
                aria-hidden={!on}
                inert={!on}
                aria-label={x.label}
              >
                <div className={s.stepper}>
                  <button
                    type="button"
                    className={s.arrowBtn}
                    onClick={() => go(x.id, n - 1)}
                    disabled={n === 1}
                    aria-label="Previous step"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <ol className={s.pills}>
                    {x.steps.map((st, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          aria-pressed={n === i + 1}
                          data-past={i + 1 < n || undefined}
                          data-story-step={`${x.id}-${i + 1}`}
                          onClick={() => go(x.id, i + 1)}
                        >
                          <span className="num">{i + 1}</span>
                          <span className={s.pillLabel}>{st.short}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                  <button
                    type="button"
                    className={s.arrowBtn}
                    onClick={() => go(x.id, n + 1)}
                    disabled={n === x.steps.length}
                    aria-label="Next step"
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>

                <div className={s.captions} aria-live="polite">
                  {x.steps.map((st, i) => (
                    <p key={i} data-on={i + 1 === n || undefined} aria-hidden={i + 1 !== n}>
                      <b>{st.title}</b> {st.text}
                    </p>
                  ))}
                </div>

                <div className={s.stage}>
                  <div className={s.visual}>
                    <Visual step={n} />
                  </div>
                  <div className={s.wells}>
                    {x.steps.map((st, i) =>
                      shown.has(`${x.id}-${i + 1}`) ? (
                        <div
                          key={i}
                          className={s.wellSlot}
                          data-on={i + 1 === n || undefined}
                          data-late={i > 0 || undefined}
                          aria-hidden={i + 1 !== n}
                          inert={i + 1 !== n}
                        >
                          <Well st={st} />
                        </div>
                      ) : null,
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </Figure>
  );
}
