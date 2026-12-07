"use client";

import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Figure } from "@/components/home/figure";
import { JsonText, pretty, useShown } from "@/components/figures/protocol-sequence";
import s from "./inbox.module.css";

/*
 * BlueLake's inbox in the acme-api project, as of 14:52 UTC, continuing the session in the Coordination
 * chapter (message 1482 is the one BlueLake acknowledged there). Field names and shapes follow
 * crates/mcp-agent-mail-tools/src/messaging.rs: `InboxMessage` (fetch_inbox, line 2703) and
 * get_message_delivery_receipt (line 5786). The priority order is the one `am inbox` (an alias of
 * `am robot inbox`) applies: crates/mcp-agent-mail-cli/src/robot_commands.rs:6072-6110 and 6977-6982.
 * Messages, IDs and times are illustrative.
 */

type Agent = "GreenCastle" | "BlueLake" | "RedStone" | "GoldFox" | "SilverOtter" | "PurpleBear";
type Importance = "urgent" | "high" | "normal" | "low";

const AGENT: Record<Agent, { id: number; colour: string }> = {
  GreenCastle: { id: 17, colour: "var(--a-green)" },
  BlueLake: { id: 18, colour: "var(--a-blue)" },
  RedStone: { id: 19, colour: "var(--a-red)" },
  GoldFox: { id: 20, colour: "var(--a-gold)" },
  SilverOtter: { id: 21, colour: "var(--a-silver)" },
  PurpleBear: { id: 22, colour: "var(--a-purple)" },
};

const PROJECT_ID = 3;
const SLUG = "data-projects-acme-api";
const DAY = "2026-12-04";
/** The moment of the snapshot. */
const NOW = "14:52:00";
/** fetch_inbox's ack SLA: crates/mcp-agent-mail-tools/src/messaging.rs:36 (30 * 60 * 1_000_000 µs). */
const ACK_OVERDUE_MIN = 30;
/** Part of each recipient's signal-file SHA-256, shown abridged. */
const DIGEST: Record<string, string> = {
  BlueLake: "5e0c9a41b27d63f8…",
  GreenCastle: "a713e2c90b54d1e6…",
  RedStone: "0f48d6b1e9a2c375…",
  SilverOtter: "c92b07e54f1a8d30…",
};

interface ThreadLine {
  id: number;
  from: Agent;
  to: string;
  subject: string;
  at: string;
}
interface Receipt {
  name: Agent;
  kind: "to" | "cc";
  signaled?: string;
  acked?: string;
}
interface Msg {
  id: number;
  from: Agent;
  to: string[];
  cc?: Agent[];
  thread: string;
  topic?: string;
  subject: string;
  importance: Importance;
  ack: boolean;
  created: string;
  read?: string;
  acked?: string;
  project?: boolean;
  body: string;
  threadLines: ThreadLine[];
  receipt: Receipt[];
  mailbox?: { agent: Agent; read?: string }[];
}

const T1482: ThreadLine = { id: 1482, from: "GreenCastle", to: "BlueLake", subject: "[br-412] Session API changes", at: "14:09:30" };
const T1484: ThreadLine = { id: 1484, from: "BlueLake", to: "GreenCastle", subject: "Re: [br-412] Session API changes", at: "14:11:52" };
const T1488: ThreadLine = { id: 1488, from: "GreenCastle", to: "BlueLake", subject: "[br-412] Review the new SessionStore trait", at: "14:16:05" };

const MESSAGES: Msg[] = [
  {
    id: 1503,
    from: "RedStone",
    to: ["BlueLake"],
    cc: ["GreenCastle"],
    thread: "br-431",
    subject: "[br-431] Token refresh rejects expired sessions",
    importance: "urgent",
    ack: true,
    created: "14:49:12.418230",
    body: "CI on `main` is red since 7c41e09: `tests/api/session_refresh.rs` fails.\n\n- `refresh()` now returns `AuthError::Expired` past the TTL\n- the test still expects a fresh token\n\nPlease **hold merges** to `tests/api/` until we agree which side is right.",
    threadLines: [
      { id: 1497, from: "BlueLake", to: "RedStone", subject: "[br-431] Is the token TTL changing?", at: "14:28:44" },
      { id: 1503, from: "RedStone", to: "BlueLake", subject: "[br-431] Token refresh rejects expired sessions", at: "14:49:12" },
    ],
    receipt: [
      { name: "BlueLake", kind: "to", signaled: "14:49:12.431907" },
      { name: "GreenCastle", kind: "cc", signaled: "14:49:12.433518", acked: "14:50:31.226004" },
    ],
  },
  {
    id: 1501,
    from: "PurpleBear",
    to: [`project:${SLUG}`],
    thread: "br-400",
    topic: "release",
    subject: "[br-400] Freeze main at 16:00 UTC for v0.4",
    importance: "normal",
    ack: false,
    created: "14:44:51.902337",
    project: true,
    body: "The `release/0.4` branch is cut at **16:00 UTC**.\n\n- land or park open work before then\n- anything later goes to 0.5\n\nReply on this thread if you need an exception.",
    threadLines: [
      { id: 1501, from: "PurpleBear", to: "project", subject: "[br-400] Freeze main at 16:00 UTC for v0.4", at: "14:44:51" },
      { id: 1502, from: "GreenCastle", to: "PurpleBear", subject: "Re: [br-400] Freeze main at 16:00 UTC for v0.4", at: "14:46:20" },
    ],
    receipt: [],
    mailbox: [
      { agent: "BlueLake" },
      { agent: "GoldFox", read: "14:47:02.540118" },
      { agent: "GreenCastle", read: "14:45:40.118320" },
      { agent: "RedStone" },
      { agent: "SilverOtter" },
    ],
  },
  {
    id: 1499,
    from: "GoldFox",
    to: ["BlueLake", "SilverOtter"],
    thread: "br-420",
    subject: "[br-420] Rate limits moved to config/limits.toml",
    importance: "normal",
    ack: true,
    created: "14:31:10.265501",
    body: "Limits are no longer constants in `src/http/limits.rs`:\n\n```toml\n[api.users]\nburst = 40\nper_minute = 600\n```\n\nPoint the API tests at the file. Ack when you have read this.",
    threadLines: [
      { id: 1491, from: "SilverOtter", to: "GoldFox", subject: "[br-420] Where should rate limits live?", at: "14:21:30" },
      { id: 1499, from: "GoldFox", to: "BlueLake", subject: "[br-420] Rate limits moved to config/limits.toml", at: "14:31:10" },
    ],
    receipt: [
      { name: "BlueLake", kind: "to", signaled: "14:31:10.279114" },
      { name: "SilverOtter", kind: "to" },
    ],
  },
  {
    id: 1494,
    from: "SilverOtter",
    to: ["BlueLake", "GreenCastle"],
    thread: "br-418",
    topic: "fixtures",
    subject: "[br-418] Async fixture loader landed",
    importance: "low",
    ack: false,
    created: "14:25:37.774019",
    body: "`Fixtures::load_async` is on `main`. Same files under `tests/fixtures/`, loaded in parallel.\n\nNothing to do now; switch over when convenient.",
    threadLines: [
      { id: 1489, from: "BlueLake", to: "SilverOtter", subject: "[br-418] Fixture loading blocks the runtime", at: "14:18:02" },
      { id: 1494, from: "SilverOtter", to: "BlueLake", subject: "[br-418] Async fixture loader landed", at: "14:25:37" },
    ],
    receipt: [
      { name: "BlueLake", kind: "to", signaled: "14:25:37.786211" },
      { name: "GreenCastle", kind: "to", signaled: "14:25:37.788940" },
    ],
  },
  {
    id: 1488,
    from: "GreenCastle",
    to: ["BlueLake"],
    cc: ["RedStone"],
    thread: "br-412",
    subject: "[br-412] Review the new SessionStore trait",
    importance: "high",
    ack: true,
    created: "14:16:05.530912",
    read: "14:17:02.004417",
    body: "`SessionStore` replaces the three caches in `src/auth/`.\n\n1. `get`, `put` and `evict` are async\n2. the TTL comes from config\n\nDoes `tests/api/` only need the `put` change? **Ack once you have looked.**",
    threadLines: [T1482, T1484, T1488],
    receipt: [
      { name: "BlueLake", kind: "to", signaled: "14:16:05.544130" },
      { name: "RedStone", kind: "cc", signaled: "14:16:05.546702", acked: "14:20:12.871045" },
    ],
  },
  {
    id: 1486,
    from: "GoldFox",
    to: ["BlueLake"],
    thread: "br-405",
    subject: "[br-405] Cursor pagination for /api/users merged",
    importance: "normal",
    ack: false,
    created: "14:12:48.090655",
    read: "14:13:20.611903",
    body: "`GET /api/users` now takes `cursor` and `limit`. Old `page=` links keep working until 0.5.\n\nTests that walk every user can switch to the cursor form.",
    threadLines: [
      { id: 1480, from: "BlueLake", to: "GoldFox", subject: "[br-405] Pagination for /api/users?", at: "14:07:15" },
      { id: 1486, from: "GoldFox", to: "BlueLake", subject: "[br-405] Cursor pagination for /api/users merged", at: "14:12:48" },
    ],
    receipt: [{ name: "BlueLake", kind: "to", signaled: "14:12:48.103377" }],
  },
  {
    id: 1482,
    from: "GreenCastle",
    to: ["BlueLake"],
    thread: "br-412",
    subject: "[br-412] Session API changes",
    importance: "normal",
    ack: true,
    created: "14:09:30.640115",
    read: "14:10:05.087236",
    acked: "14:10:41.902113",
    body: "`Session::refresh` now returns `Result<Session, AuthError>`. Please update the tests in `tests/api/` before 15:00.",
    threadLines: [T1482, T1484, T1488],
    receipt: [{ name: "BlueLake", kind: "to", signaled: "14:09:30.652806", acked: "14:10:41.902113" }],
  },
];

/* ---------- Time ---------- */

const iso = (t: string) => `${DAY}T${t}Z`;
const secs = (t: string) => {
  const [h, m, sec] = t.split(":").map(Number);
  return h! * 3600 + m! * 60 + sec!;
};
const hm = (t: string) => t.slice(0, 5);
const hms = (t: string) => t.slice(0, 8);

/* ---------- The order `am inbox` applies (robot_commands.rs:6072) ---------- */

type AckStatus = "none" | "acked" | "overdue" | "pending" | "required";
function priority(m: Msg): { bucket: number; label: string; ack: AckStatus } {
  const overdue = m.ack && !m.acked && secs(m.created) < secs(NOW) - ACK_OVERDUE_MIN * 60;
  const unread = !m.read;
  const [bucket, label] =
    (m.importance === "urgent" || m.importance === "high") && unread
      ? [1, "urgent"]
      : overdue
        ? [2, "ack overdue"]
        : m.ack && !m.acked && unread
          ? [3, "ack required"]
          : unread
            ? [4, "unread"]
            : m.ack && !m.acked
              ? [5, "read, unacked"]
              : [6, "read"];
  const ack: AckStatus = !m.ack ? "none" : m.acked ? "acked" : overdue ? "overdue" : m.read ? "pending" : "required";
  return { bucket: bucket as number, label: label as string, ack };
}
const newest = (a: Msg, b: Msg) => secs(b.created) - secs(a.created) || b.id - a.id;
const ORDERS = {
  priority: [...MESSAGES].sort((a, b) => priority(a).bucket - priority(b).bucket || newest(a, b)),
  newest: [...MESSAGES].sort(newest),
};
type Order = keyof typeof ORDERS;

/* ---------- The raw replies ---------- */

function inboxRow(m: Msg) {
  return {
    id: m.id,
    project_id: PROJECT_ID,
    sender_id: AGENT[m.from].id,
    thread_id: m.thread,
    topic: m.topic ?? null,
    subject: m.subject,
    importance: m.importance,
    ack_required: m.ack,
    from: m.from,
    created_ts: iso(m.created),
    ...(m.read ? { read_ts: iso(m.read) } : {}),
    ...(m.acked ? { ack_ts: iso(m.acked) } : {}),
    kind: m.project ? "project" : "to",
    ...(m.project ? { via: "project" } : {}),
    attachments: [],
    body_md: m.body,
  };
}

function receiptReply(m: Msg) {
  return {
    message_id: m.id,
    project_id: PROJECT_ID,
    persisted: true,
    persisted_at: iso(m.created),
    recipients: m.receipt.map((r) => ({
      recipient: r.name,
      kind: r.kind,
      persisted: true,
      signaled: !!r.signaled,
      signal_receipts: r.signaled
        ? [{ delivery_route: "filesystem_signal", signal_path_digest: DIGEST[r.name], observed_at: iso(r.signaled) }]
        : [],
      acknowledged: !!r.acked,
      acknowledged_at: r.acked ? iso(r.acked) : null,
    })),
    ...(m.mailbox
      ? {
          project_mailbox: {
            address: `project:${SLUG}`,
            kind: "to",
            delivered_at: iso(m.created),
            visible_agents: m.mailbox.length,
            read_count: m.mailbox.filter((a) => a.read).length,
            acknowledged_count: 0,
            agents: m.mailbox.map((a) => ({
              agent: a.agent,
              read: !!a.read,
              read_at: a.read ? iso(a.read) : null,
              acknowledged: false,
              acknowledged_at: null,
            })),
          },
        }
      : {}),
  };
}

/* ---------- A little Markdown: paragraphs, lists, fenced code, `code` and **bold** ---------- */

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("`") ? (
      <code key={i}>{part.slice(1, -1)}</code>
    ) : part.startsWith("**") ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

function Markdown({ src }: { src: string }) {
  const lines = src.split("\n");
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.startsWith("```"); i++) code.push(lines[i]!);
      i++;
      out.push(<pre key={i}>{code.join("\n")}</pre>);
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d/.test(line);
      const items: string[] = [];
      for (; i < lines.length && /^(- |\d+\. )/.test(lines[i]!); i++) items.push(lines[i]!.replace(/^(- |\d+\. )/, ""));
      const List = ordered ? "ol" : "ul";
      out.push(
        <List key={i}>
          {items.map((t, k) => (
            <li key={k}>{inline(t)}</li>
          ))}
        </List>,
      );
    } else if (!line.trim()) {
      i++;
    } else {
      const para: string[] = [];
      for (; i < lines.length && lines[i]!.trim() && !/^(- |\d+\. |```)/.test(lines[i]!); i++) para.push(lines[i]!);
      out.push(<p key={i}>{inline(para.join(" "))}</p>);
    }
  }
  return <div className={s.md}>{out}</div>;
}

/* ---------- Pieces ---------- */

function Who({ name, small = false }: { name: string; small?: boolean }) {
  const a = AGENT[name as Agent];
  return (
    <span className={`${s.who}${small ? ` ${s.small}` : ""}`} style={{ "--c": a?.colour ?? "var(--muted)" } as CSSProperties}>
      <i aria-hidden="true" />
      {name}
    </span>
  );
}

/** The subject with its [br-…] task ID set apart. */
function Subject({ text }: { text: string }) {
  const m = /^(Re: )?(\[[^\]]+\])\s*(.*)$/.exec(text);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1]}
      <span className={s.tid}>{m[2]}</span> {m[3]}
    </>
  );
}

const IMPORTANCE_CHIP: Record<Importance, string> = { urgent: "chip bad", high: "chip warn", normal: "chip", low: `chip ${s.low}` };
const ACK_CHIP: Record<AckStatus, [string, string] | null> = {
  none: null,
  required: [`chip ${s.ackReq}`, "ack required"],
  pending: ["chip warn", "ack pending"],
  overdue: ["chip bad", "ack overdue"],
  acked: ["chip ok", "acked"],
};

function Chips({ m }: { m: Msg }) {
  const p = priority(m);
  const ack = ACK_CHIP[p.ack];
  return (
    <span className={s.chips}>
      {m.importance !== "normal" && <span className={IMPORTANCE_CHIP[m.importance]}>{m.importance}</span>}
      {ack && <span className={ack[0]}>{ack[1]}</span>}
      {m.project && <span className={`chip ${s.via}`}>via project</span>}
      {m.topic && <span className={`chip ${s.topic}`}>#{m.topic}</span>}
    </span>
  );
}

/** Persisted, signaled, acknowledged: three facts per recipient, as a little tracker. */
function Track({ r, ack, stored }: { r: Receipt; ack: boolean; stored: string }) {
  const facts: [string, string | undefined, boolean][] = [
    ["persisted", stored, true],
    ["signaled", r.signaled, !!r.signaled],
    ["acknowledged", r.acked, !!r.acked],
  ];
  return (
    <ol className={s.track} aria-label={`${r.name}: ${facts.map(([k, , on]) => `${k} ${on ? "yes" : "no"}`).join(", ")}`}>
      {facts.map(([k, at, on], i) => (
        <li key={k} data-on={on || undefined} data-skip={(i === 2 && !ack) || undefined}>
          <i aria-hidden="true" />
          <span className={s.fact}>{k}</span>
          <span className={`${s.at} num`}>
            {on ? hms(at ?? "") : i === 1 ? "debounced" : ack ? "waiting" : "not asked"}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Reader({ m }: { m: Msg }) {
  const p = priority(m);
  return (
    <div className={s.reader}>
      <div className={s.msg}>
        <p className={s.subject}>
          <Subject text={m.subject} />
        </p>
        <div className={s.meta}>
          <Who name={m.from} />
          <span className={s.arrow} aria-hidden="true">
            →
          </span>
          {m.project ? (
            <span className={s.addr}>project:{SLUG}</span>
          ) : (
            m.to.map((t) => <Who key={t} name={t} small />)
          )}
          {m.cc?.map((t) => (
            <span key={t} className={s.cc}>
              cc <Who name={t} small />
            </span>
          ))}
          <span className={`${s.when} num`}>{hms(m.created)} UTC</span>
        </div>
        <div className={s.metaChips}>
          <span className={`chip ${s.threadChip}`}>thread {m.thread}</span>
          <Chips m={m} />
          {p.ack === "overdue" && (
            <span className={s.note}>
              unacknowledged for {Math.floor((secs(NOW) - secs(m.created)) / 60)} min
            </span>
          )}
        </div>
        <Markdown src={m.body} />
      </div>
      <div className={s.side}>
        <section className={s.block} aria-label={`Thread ${m.thread}`}>
          <h4 className="micro">
            Thread <span className={s.tidSmall}>{m.thread}</span> · {m.threadLines.length} messages
          </h4>
          <ol className={s.thread}>
            {m.threadLines.map((t) => (
              <li key={t.id} data-this={t.id === m.id || undefined}>
                <span className={`${s.tl} num`}>{hm(t.at)}</span>
                <span className={s.tlBody}>
                  <span className={s.tlWho}>
                    <Who name={t.from} small /> <span className={s.tlTo}>→ {t.to}</span>
                  </span>
                  <span className={s.tlSubject}>{t.subject.replace(/^(Re: )?\[[^\]]+\]\s*/, "$1")}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section className={s.block} aria-label="Delivery receipt">
          <h4 className="micro">
            Delivery receipt · <span className="num">{m.id}</span>
          </h4>
          {m.mailbox ? (
            <div className={s.mailbox}>
              <p className={s.mbLine}>
                Stored once for the project mailbox, visible to{" "}
                <b className="num">{m.mailbox.length}</b> agents: <b className="num">{m.mailbox.filter((a) => a.read).length}</b> read,{" "}
                <b className="num">0</b> acknowledged.
              </p>
              <ul className={s.mbAgents}>
                {m.mailbox.map((a) => (
                  <li key={a.agent} data-on={!!a.read || undefined}>
                    <Who name={a.agent} small />
                    <span className={`${s.at} num`}>{a.read ? `read ${hms(a.read)}` : "unread"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className={s.receipt}>
              {m.receipt.map((r) => (
                <li key={r.name}>
                  <span className={s.rcpt}>
                    <Who name={r.name} small />
                    <span className={s.kind}>{r.kind}</span>
                  </span>
                  <Track r={r} ack={m.ack} stored={m.created} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Raw({ m, rank }: { m: Msg; rank: number }) {
  return (
    <div className={s.raw}>
      <div className="well">
        <div className="well-head">
          <span>fetch_inbox · row {rank} of 7</span>
          <span className={s.wellArgs}>mark_read: false</span>
        </div>
        <pre>
          <JsonText text={pretty(inboxRow(m), 44)} />
        </pre>
      </div>
      <div className="well">
        <div className="well-head">
          <span>get_message_delivery_receipt</span>
          <span className={s.wellArgs}>{m.id}</span>
        </div>
        <pre>
          <JsonText text={pretty(receiptReply(m), 44)} />
        </pre>
      </div>
    </div>
  );
}

/** An agent's inbox: messages by importance and ack state, a selected message, its thread and receipt. */
export default function InboxFigure() {
  const [order, setOrder] = useState<Order>("priority");
  const [sel, setSel] = useState(1503);
  const [raw, setRaw] = useState(false);
  // The raw replies are built for a message only once its raw view is opened. They sit over the
  // reader (absolutely placed), so the figure's height comes from the readers alone.
  const rawShown = useShown(raw ? sel : null);
  const list = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<string, number>());

  const rows = ORDERS[order];
  const newestRank = (id: number) => ORDERS.newest.findIndex((m) => m.id === id) + 1;

  // Rows slide to their new places when the order changes (FLIP, transform only).
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const items = [...el.querySelectorAll<HTMLElement>("[data-msg]")];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const item of items) {
      const id = item.dataset.msg!;
      const top = item.offsetTop;
      const before = tops.current.get(id);
      if (before !== undefined && before !== top && !still) {
        item.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
          duration: 520,
          easing: "cubic-bezier(0.19, 1, 0.22, 1)",
        });
      }
      tops.current.set(id, top);
    }
  }, [order]);

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const i = rows.findIndex((m) => m.id === sel);
    const next = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : -2;
    if (next === -2) return;
    e.preventDefault();
    const m = rows[Math.max(0, Math.min(rows.length - 1, next))]!;
    setSel(m.id);
    list.current?.querySelector<HTMLElement>(`[data-msg="${m.id}"]`)?.focus();
  };

  const unread = MESSAGES.filter((m) => !m.read).length;
  const dueAcks = MESSAGES.filter((m) => m.ack && !m.acked).length;

  return (
    <Figure
      title="BlueLake's inbox"
      tag="fetch_inbox"
      foot={
        <>
          Fields as <code className="c">fetch_inbox</code> and <code className="c">get_message_delivery_receipt</code>{" "}
          return them (<code className="c">crates/mcp-agent-mail-tools/src/messaging.rs</code>); the priority order is
          the one <code className="c">am inbox</code> applies (<code className="c">robot_commands.rs</code>). Messages
          are illustrative, as of {NOW.slice(0, 5)} UTC.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.bar}>
          <div className="seg" role="group" aria-label="Order">
            <button type="button" aria-pressed={order === "priority"} data-order="priority" onClick={() => setOrder("priority")}>
              Priority
            </button>
            <button type="button" aria-pressed={order === "newest"} data-order="newest" onClick={() => setOrder("newest")}>
              Newest first
            </button>
          </div>
          <p className={`${s.counts} num`}>
            <b>{MESSAGES.length}</b> messages · <b>{unread}</b> unread · <b>{dueAcks}</b> acks due
          </p>
          <button type="button" className={s.rawBtn} aria-pressed={raw} data-raw onClick={() => setRaw((r) => !r)}>
            <span aria-hidden="true">{"{ }"}</span> Raw JSON
          </button>
        </div>
        <div className={s.why}>
          <p data-on={order === "priority" || undefined} aria-hidden={order !== "priority"}>
            The way <code className="c">am inbox</code> ranks it: unread urgent and high first, then overdue acks, acks
            still due, other unread mail, and read mail last; newest first inside each group.
          </p>
          <p data-on={order === "newest" || undefined} aria-hidden={order !== "newest"}>
            The way <code className="c">fetch_inbox</code> returns it: newest first by{" "}
            <code className="c">created_ts</code>. With <code className="c">mark_read: false</code> it is a peek that
            leaves unread mail unread.
          </p>
        </div>

        <ul
          className={s.list}
          ref={list}
          role="listbox"
          aria-label="Messages"
          onKeyDown={onKey}
        >
          {rows.map((m) => {
            const p = priority(m);
            return (
              <li
                key={m.id}
                id={`inbox-msg-${m.id}`}
                role="option"
                aria-selected={m.id === sel}
                tabIndex={m.id === sel ? 0 : -1}
                data-msg={m.id}
                data-unread={!m.read || undefined}
                data-bucket={p.bucket}
                className={s.row}
                onClick={() => setSel(m.id)}
                style={{ "--c": AGENT[m.from].colour } as CSSProperties}
              >
                <span className={s.rank} data-show={order === "priority" || undefined}>
                  <span className={s.bucket}>{p.label}</span>
                </span>
                <span className={s.dotCol}>{!m.read && (
                    <>
                      <i className={s.unreadDot} aria-hidden="true" />
                      <span className="sr">unread</span>
                    </>
                  )}</span>
                <span className={s.rowMain}>
                  <span className={s.line1}>
                    <Who name={m.from} />
                    <Chips m={m} />
                  </span>
                  <span className={s.line2}>
                    <Subject text={m.subject} />
                  </span>
                </span>
                <span className={`${s.time} num`}>{hm(m.created)}</span>
              </li>
            );
          })}
        </ul>

        <div className={s.stack}>
          {MESSAGES.map((m) => {
            const on = m.id === sel;
            return (
              <Fragment key={m.id}>
                <div
                  className={s.panel}
                  data-on={(on && !raw) || undefined}
                  aria-hidden={!(on && !raw)}
                  inert={!(on && !raw)}
                >
                  <Reader m={m} />
                </div>
                {rawShown.has(m.id) && (
                  <div
                    className={s.panel}
                    data-on={(on && raw) || undefined}
                    aria-hidden={!(on && raw)}
                    inert={!(on && raw)}
                  >
                    <Raw m={m} rank={newestRank(m.id)} />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
    </Figure>
  );
}
