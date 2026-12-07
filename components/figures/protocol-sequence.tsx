"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Figure } from "@/components/home/figure";
import s from "./protocol-sequence.module.css";

/* ------------------------------------------------------------------------------------------------
   Compact JSON for the code wells, shared with the Mail chapter's figures.
   ------------------------------------------------------------------------------------------------ */

function flat(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(flat).join(", ")}]`;
  if (x && typeof x === "object") {
    const e = Object.entries(x);
    return e.length ? `{ ${e.map(([k, y]) => `${JSON.stringify(k)}: ${flat(y)}`).join(", ")} }` : "{}";
  }
  return JSON.stringify(x);
}

/** JSON that keeps short objects and arrays on one line and breaks the rest, Prettier-style. */
export function pretty(value: unknown, width = 46): string {
  const go = (x: unknown, indent: number, lead: number): string => {
    const one = flat(x);
    if (x === null || typeof x !== "object" || indent + lead + one.length <= width) return one;
    const pad = " ".repeat(indent + 2);
    const end = " ".repeat(indent);
    if (Array.isArray(x)) {
      return x.length ? `[\n${x.map((y) => pad + go(y, indent + 2, 0)).join(",\n")}\n${end}]` : "[]";
    }
    const lines = Object.entries(x).map(([k, y]) => {
      const key = `${JSON.stringify(k)}: `;
      return pad + key + go(y, indent + 2, key.length);
    });
    return `{\n${lines.join(",\n")}\n${end}}`;
  };
  return go(value, 0, 0);
}

/** Highlights JSON text with the design system's `.well pre` token classes. */
export function JsonText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?|-?\d+(?:\.\d+)?|\b(?:true|false|null)\b/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<span className="p" key={i++}>{text.slice(last, at)}</span>);
    if (m[1]) {
      // A value without spaces (a timestamp, a path) wraps as a whole, never mid-token.
      const cls = m[2] ? "k" : /\s/.test(m[1]) ? "s" : "s nw";
      out.push(
        <span className={cls} key={i++}>
          {m[1]}
        </span>,
      );
      if (m[2]) out.push(<span className="p" key={i++}>{m[2]}</span>);
    } else {
      out.push(
        <span className="n" key={i++}>
          {m[0]}
        </span>,
      );
    }
    last = at + m[0].length;
  }
  if (last < text.length) out.push(<span className="p" key={i++}>{text.slice(last)}</span>);
  return <>{out}</>;
}

/**
 * The states a figure has shown so far, the current one included (`null` is no state), plus any it
 * names as present from the start. Figures that stack one panel per state, cross-fading between
 * them, build only these panels: the page starts with the panels on screen, and each panel stays
 * once shown so its fade back still plays. State is adjusted during render, as React documents for
 * state that follows a changing value.
 */
export function useShown<K>(current: K | null, initial: readonly K[] = []): ReadonlySet<K> {
  const [shown, setShown] = useState<ReadonlySet<K>>(() => new Set(current === null ? initial : [...initial, current]));
  if (current !== null && !shown.has(current)) setShown(new Set(shown).add(current));
  return shown;
}

/** Shell text: the prompt line in cyan, `ERROR:` lines in red, the rest as printed. */
function ShellText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && "\n"}
          {line.startsWith("$ ") ? (
            <>
              <span className="p">$ </span>
              <span className="k">{line.slice(2)}</span>
            </>
          ) : line.startsWith("ERROR:") || line.startsWith("  src/") ? (
            <span className="e">{line}</span>
          ) : (
            <span className="m">{line}</span>
          )}
        </Fragment>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
   The session. Argument names, reply fields, the conflict shape and the guard's words follow
   mcp_agent_mail_rust: crates/mcp-agent-mail-tools/src/{macros,identity,reservations,messaging}.rs
   and crates/mcp-agent-mail-guard/src/lib.rs:2207-2221. IDs and times are illustrative.
   ------------------------------------------------------------------------------------------------ */

type LaneId = "gc" | "bl" | "am" | "rs" | "git";

const LANES: { id: LaneId; name: [string, string?]; sub: string; colour: string }[] = [
  { id: "gc", name: ["Green", "Castle"], sub: "claude-code", colour: "var(--a-green)" },
  { id: "bl", name: ["Blue", "Lake"], sub: "codex-cli", colour: "var(--a-blue)" },
  { id: "am", name: ["Agent ", "Mail"], sub: "MCP server", colour: "#e9eef6" },
  { id: "rs", name: ["Red", "Stone"], sub: "gemini-cli", colour: "var(--a-red)" },
  { id: "git", name: ["Git"], sub: "pre-commit hook", colour: "var(--muted)" },
];
const col = (id: LaneId) => LANES.findIndex((l) => l.id === id) + 2;
const colour = (id: LaneId) => LANES.find((l) => l.id === id)!.colour;

const PROJECT = "/data/projects/acme-api";
const DAY = "2026-12-04T";
/** GreenCastle's lease on src/auth/** (step 1 to step 9) and BlueLake's on tests/api/** (from step 4). */
const LEASES = [
  { lane: "gc" as const, from: 1, to: 9, path: "src/auth/**" },
  { lane: "bl" as const, from: 4, to: 10, path: "tests/api/**" },
];
const BODY =
  "`Session::refresh` now returns `Result<Session, AuthError>`. Please update the tests in `tests/api/` before 15:00.";
/** RedStone's commit; the hook reads the committer's name from AGENT_NAME (guard/src/lib.rs:2188). */
const COMMIT = '$ git status --short\nM  src/auth/token.rs\n$ AGENT_NAME=RedStone git commit -m "Shorten token TTL"';

type Io = { kind: "json"; value: unknown; abridged?: boolean } | { kind: "shell"; text: string };

interface Step {
  from: LaneId;
  to: LaneId;
  at: string;
  call: string;
  callHint?: string;
  reply: string;
  replyHint?: string;
  ok: boolean;
  chip: string;
  mail?: "request" | "reply";
  title: string;
  text: ReactNode;
  request: Io;
  response: Io;
}

const STEPS: Step[] = [
  {
    from: "gc",
    to: "am",
    at: "14:02:11",
    call: "macro_start_session",
    callHint: "src/auth/**",
    reply: "GreenCastle",
    replyHint: " · src/auth/** until 15:02 · inbox empty",
    ok: true,
    chip: "granted",
    title: "GreenCastle starts a session.",
    text: (
      <>
        One <code className="c">macro_start_session</code> call ensures the project, registers the agent (the server
        picks its name), reserves <code className="c">src/auth/**</code> for an hour and reads the inbox: empty.
      </>
    ),
    request: {
      kind: "json",
      value: {
        human_key: PROJECT,
        program: "claude-code",
        model: "opus-4.6",
        task_description: "Session API refactor",
        file_reservation_paths: ["src/auth/**"],
        file_reservation_reason: "br-412",
        inbox_limit: 10,
      },
    },
    response: {
      kind: "json",
      abridged: true,
      value: {
        project: { id: 3, slug: "data-projects-acme-api" },
        agent: { id: 17, name: "GreenCastle" },
        file_reservations: {
          granted: [
            {
              id: 88,
              path_pattern: "src/auth/**",
              exclusive: true,
              reason: "br-412",
              expires_ts: `${DAY}15:02:11.311092Z`,
            },
          ],
          conflicts: [],
        },
        inbox: [],
      },
    },
  },
  {
    from: "bl",
    to: "am",
    at: "14:03:40",
    call: "register_agent",
    callHint: "codex-cli",
    reply: "BlueLake",
    replyHint: " · a second name in the project",
    ok: true,
    chip: "registered",
    title: "BlueLake joins.",
    text: (
      <>
        <code className="c">register_agent</code> adds a second identity to the same project. Names are cheap and
        memorable, and nobody hands them out by hand.
      </>
    ),
    request: {
      kind: "json",
      value: { project_key: PROJECT, program: "codex-cli", model: "gpt-5", task_description: "API integration tests" },
    },
    response: {
      kind: "json",
      abridged: true,
      value: {
        id: 18,
        name: "BlueLake",
        program: "codex-cli",
        model: "gpt-5",
        task_description: "API integration tests",
        inception_ts: `${DAY}14:03:40.118734Z`,
        project_id: 3,
      },
    },
  },
  {
    from: "bl",
    to: "am",
    at: "14:04:02",
    call: "file_reservation_paths",
    callHint: "src/auth/session.rs",
    reply: "held by GreenCastle",
    replyHint: " until 15:02",
    ok: false,
    chip: "conflict",
    title: "BlueLake bounces off a lease.",
    text: (
      <>
        It asks for <code className="c">src/auth/session.rs</code>. Nothing is granted: the reply names the holder, the
        pattern it holds and the moment that lease runs out.
      </>
    ),
    request: {
      kind: "json",
      value: {
        project_key: PROJECT,
        agent_name: "BlueLake",
        paths: ["src/auth/session.rs"],
        ttl_seconds: 3600,
        exclusive: true,
        reason: "br-415",
      },
    },
    response: {
      kind: "json",
      value: {
        granted: [],
        conflicts: [
          {
            path: "src/auth/session.rs",
            holders: [
              {
                agent: "GreenCastle",
                path_pattern: "src/auth/**",
                exclusive: true,
                expires_ts: `${DAY}15:02:11.311092Z`,
              },
            ],
          },
        ],
      },
    },
  },
  {
    from: "bl",
    to: "am",
    at: "14:04:09",
    call: "file_reservation_paths",
    callHint: "tests/api/**",
    reply: "tests/api/**",
    replyHint: " until 15:04",
    ok: true,
    chip: "granted",
    title: "BlueLake works around it.",
    text: (
      <>
        It reserves <code className="c">tests/api/**</code> instead and starts at once. No waiting on GreenCastle, no
        overlapping edits.
      </>
    ),
    request: {
      kind: "json",
      value: {
        project_key: PROJECT,
        agent_name: "BlueLake",
        paths: ["tests/api/**"],
        ttl_seconds: 3600,
        exclusive: true,
        reason: "br-415",
      },
    },
    response: {
      kind: "json",
      value: {
        granted: [
          {
            id: 89,
            path_pattern: "tests/api/**",
            exclusive: true,
            reason: "br-415",
            expires_ts: `${DAY}15:04:09.552310Z`,
          },
        ],
        conflicts: [],
      },
    },
  },
  {
    from: "gc",
    to: "am",
    at: "14:09:30",
    call: "send_message",
    callHint: "to BlueLake · br-412",
    reply: "message 1482",
    replyHint: " · ack required",
    ok: true,
    chip: "stored",
    mail: "request",
    title: "GreenCastle hands over by mail.",
    text: (
      <>
        A message on thread <code className="c">br-412</code>, the Beads issue ID, tells BlueLake what changed and asks
        for an acknowledgement.
      </>
    ),
    request: {
      kind: "json",
      value: {
        project_key: PROJECT,
        sender_name: "GreenCastle",
        to: ["BlueLake"],
        subject: "[br-412] Session API changes",
        body_md: BODY,
        thread_id: "br-412",
        importance: "normal",
        ack_required: true,
      },
    },
    response: {
      kind: "json",
      abridged: true,
      value: {
        deliveries: [
          {
            project: PROJECT,
            payload: {
              id: 1482,
              thread_id: "br-412",
              subject: "[br-412] Session API changes",
              ack_required: true,
              created_ts: `${DAY}14:09:30.640115Z`,
              to: ["BlueLake"],
            },
          },
        ],
        count: 1,
      },
    },
  },
  {
    from: "bl",
    to: "am",
    at: "14:10:05",
    call: "fetch_inbox",
    callHint: "include_bodies",
    reply: "1 message",
    replyHint: " · br-412, now read",
    ok: true,
    chip: "1 message",
    mail: "reply",
    title: "BlueLake checks its inbox.",
    text: (
      <>
        <code className="c">fetch_inbox</code> returns the message with its Markdown body and marks it read. The body
        never streams into BlueLake&apos;s context before it asks.
      </>
    ),
    request: {
      kind: "json",
      value: { project_key: PROJECT, agent_name: "BlueLake", limit: 20, include_bodies: true },
    },
    response: {
      kind: "json",
      value: [
        {
          id: 1482,
          project_id: 3,
          sender_id: 17,
          thread_id: "br-412",
          topic: null,
          subject: "[br-412] Session API changes",
          importance: "normal",
          ack_required: true,
          from: "GreenCastle",
          created_ts: `${DAY}14:09:30.640115Z`,
          read_ts: `${DAY}14:10:05.087236Z`,
          kind: "to",
          attachments: [],
          body_md: BODY,
        },
      ],
    },
  },
  {
    from: "bl",
    to: "am",
    at: "14:10:41",
    call: "acknowledge_message",
    callHint: "1482",
    reply: "acknowledged",
    replyHint: " at 14:10:41",
    ok: true,
    chip: "acknowledged",
    title: "BlueLake acknowledges.",
    text: (
      <>
        <code className="c">acknowledge_message</code> records the ack, so GreenCastle knows the change was read, not
        just delivered.
      </>
    ),
    request: {
      kind: "json",
      value: { project_key: PROJECT, agent_name: "BlueLake", message_id: 1482 },
    },
    response: {
      kind: "json",
      value: {
        message_id: 1482,
        acknowledged: true,
        acknowledged_at: `${DAY}14:10:41.902113Z`,
        read_at: `${DAY}14:10:05.087236Z`,
      },
    },
  },
  {
    from: "rs",
    to: "git",
    at: "14:21:18",
    call: "git commit",
    callHint: "src/auth/token.rs",
    reply: "refused",
    replyHint: " · GreenCastle's lease",
    ok: false,
    chip: "exit 1",
    title: "The guard stops a collision.",
    text: (
      <>
        RedStone never asked for a lease and commits a change to <code className="c">src/auth/token.rs</code>. The
        pre-commit hook finds GreenCastle&apos;s lease and refuses the commit.
      </>
    ),
    request: { kind: "shell", text: COMMIT },
    response: {
      kind: "shell",
      text: [
        "ERROR: mcp-agent-mail: file reservation conflict detected!",
        "  src/auth/token.rs conflicts with reservation 'src/auth/**' held by GreenCastle",
        "",
        "Set AGENT_MAIL_GUARD_MODE=warn to allow commit anyway, or AGENT_MAIL_BYPASS=1 to skip this guard.",
      ].join("\n"),
    },
  },
  {
    from: "gc",
    to: "am",
    at: "14:37:52",
    call: "release_file_reservations",
    callHint: "src/auth/**",
    reply: "released 1 lease",
    replyHint: " · id 88",
    ok: true,
    chip: "released",
    title: "GreenCastle is done.",
    text: (
      <>
        <code className="c">release_file_reservations</code> frees <code className="c">src/auth/**</code>. Had
        GreenCastle crashed instead, the lease would have run out on its own at 15:02.
      </>
    ),
    request: {
      kind: "json",
      value: { project_key: PROJECT, agent_name: "GreenCastle", paths: ["src/auth/**"] },
    },
    response: {
      kind: "json",
      value: { released: 1, released_at: `${DAY}14:37:52.330871Z`, released_ids: [88] },
    },
  },
  {
    from: "rs",
    to: "git",
    at: "14:38:20",
    call: "git commit",
    callHint: "src/auth/token.rs",
    reply: "committed",
    replyHint: " · [main 7c41e09]",
    ok: true,
    chip: "exit 0",
    title: "RedStone's commit lands.",
    text: (
      <>
        The same command, and no lease stands in the way: the hook exits quietly and Git records the commit.
      </>
    ),
    request: { kind: "shell", text: COMMIT },
    response: {
      kind: "shell",
      text: "[main 7c41e09] Shorten token TTL\n 1 file changed, 3 insertions(+), 3 deletions(-)",
    },
  },
];

const N = STEPS.length;
/** How long autoplay stays on each step, in ms. */
const DWELL = 3600;

function Glyph({ ok }: { ok: boolean }) {
  return (
    <svg className={s.glyph} viewBox="0 0 12 12" aria-hidden="true">
      {ok ? <path d="M2.5 6.4 5 8.8l4.6-5.6" /> : <path d="M3 3l6 6M9 3 3 9" />}
    </svg>
  );
}

function Envelope() {
  return (
    <svg className={s.env} viewBox="0 0 16 11" aria-hidden="true">
      <rect x="0.75" y="0.75" width="14.5" height="9.5" rx="1.6" />
      <path d="M1.2 1.4 8 6.2l6.8-4.8" />
    </svg>
  );
}

function Io({ io }: { io: Io }) {
  if (io.kind === "shell") return <ShellText text={io.text} />;
  return <JsonText text={pretty(io.value)} />;
}

/** Three agents on one repository, step by step: register, reserve, conflict, mail, ack, release, commit. */
export default function ProtocolSequence() {
  const [step, setStep] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [inView, setInView] = useState(false);
  const [hidden, setHidden] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  // Play once the figure first comes into view; pause whenever it leaves the view or the tab hides.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting);
        if (e.isIntersecting && !started.current) {
          started.current = true;
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    const vis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  useEffect(() => {
    if (!playing || !inView || hidden || step >= N) return;
    const t = window.setTimeout(() => {
      setStep((n) => Math.min(N, n + 1));
      if (step + 1 >= N) setPlaying(false);
    }, DWELL);
    return () => window.clearTimeout(t);
  }, [playing, inView, hidden, step]);

  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(1, Math.min(N, n)));
  };
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (step >= N) setStep(1);
    setPlaying(true);
  };

  // A step's request and reply are built the first time the step is shown. The wells sit absolutely
  // in their box, so the figure's size never depends on which of them exist.
  const shown = useShown(step);
  const cur = STEPS[step - 1]!;
  const leases = LEASES.filter((l) => step >= l.from && step < l.to + (l.to === N ? 1 : 0)).length;

  return (
    <Figure
      title="GreenCastle, BlueLake and RedStone share a repository"
      tag="MCP tool calls"
      foot={
        <>
          Arguments, reply fields, the conflict shape and the hook&apos;s message as the Rust server defines them in{" "}
          <code className="c">crates/mcp-agent-mail-tools</code> and <code className="c">crates/mcp-agent-mail-guard</code>.
          Long replies are abridged where marked; IDs and times are illustrative.
        </>
      }
    >
      <div
        className={s.root}
        ref={root}
        style={{ "--step": step } as CSSProperties}
        // A keyboard reader inside the figure keeps the step they are reading: autoplay stops when
        // focus moves into it, except onto the play button itself.
        onFocus={(e) => {
          if (playing && !(e.target as HTMLElement).closest(`.${s.play}`)) setPlaying(false);
        }}
      >
        <div className={s.bar}>
          <div className={s.controls}>
            <button type="button" className={s.btn} onClick={() => go(step - 1)} disabled={step === 1} aria-label="Previous step">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className={`${s.btn} ${s.play}`} onClick={toggle} data-on={playing || undefined}>
              {playing ? <Pause aria-hidden="true" /> : step >= N ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}
              <span>{playing ? "Pause" : step >= N ? "Replay" : "Play"}</span>
            </button>
            <button type="button" className={s.btn} onClick={() => go(step + 1)} disabled={step === N} aria-label="Next step">
              <ChevronRight aria-hidden="true" />
            </button>
            <span className={`${s.count} num`}>
              <b>{String(step).padStart(2, "0")}</b> / {N}
            </span>
          </div>
          <span className={`${s.clock} num`}>{cur.at} UTC</span>
          <span className={s.timer} aria-hidden="true">
            {playing && step < N && <i key={`${step}-${inView && !hidden}`} data-run={(inView && !hidden) || undefined} />}
          </span>
        </div>

        {/* Announced when the reader steps; silent while autoplay advances on its own. */}
        <div className={s.captions} aria-live={playing ? "off" : "polite"}>
          {STEPS.map((st, i) => (
            <p key={i} className={s.caption} data-on={i + 1 === step || undefined} aria-hidden={i + 1 !== step}>
              <b>{st.title}</b> {st.text}
            </p>
          ))}
        </div>

        <div className={s.stage}>
          <div className={s.diagram}>
          <div className={s.lanes} role="group" aria-label="Sequence of tool calls, one row per step">
            <span className={s.band} aria-hidden="true" />
            {LANES.map((l, i) => (
              <div key={l.id} className={s.head} style={{ gridColumn: i + 2, "--c": l.colour } as CSSProperties}>
                <span className={s.name}>
                  <i aria-hidden="true" />
                  <span>
                    {l.name[0]}
                    {l.name[1] && (
                      <>
                        <wbr />
                        {l.name[1]}
                      </>
                    )}
                  </span>
                </span>
                <span className={s.sub}>{l.sub}</span>
                <span className={s.state}>
                  {l.id === "am" && (
                    <span className="num">
                      {leases} {leases === 1 ? "lease" : "leases"} · {step >= 5 ? 1 : 0} msg
                    </span>
                  )}
                  {l.id === "git" && <span className="num">main {step >= N ? "7c41e09" : "a91f3d2"}</span>}
                  {LEASES.filter((x) => x.lane === l.id).map((x) => (
                    <span
                      key={x.path}
                      className={s.leaseTag}
                      data-on={(step >= x.from && (step < x.to || x.to === N)) || undefined}
                      data-gone={step >= x.to && x.to !== N ? true : undefined}
                    >
                      {x.path}
                    </span>
                  ))}
                </span>
              </div>
            ))}
            {LANES.map((l, i) => (
              <i
                key={l.id}
                className={s.life}
                data-lane={l.id}
                style={{ gridColumn: i + 2, "--c": l.colour } as CSSProperties}
                aria-hidden="true"
              />
            ))}
            {LEASES.map((x) => {
              const rows = x.to - x.from + 1;
              const shown = Math.max(0, Math.min(rows, step - x.from + 1));
              const hit = x.lane === "gc" && (step === 3 || step === 8);
              return (
                <i
                  key={x.path}
                  className={s.lease}
                  data-hit={hit || undefined}
                  data-done={step >= x.to && x.to !== N ? true : undefined}
                  style={
                    {
                      gridColumn: col(x.lane),
                      gridRow: `${x.from + 1} / ${x.to + 2}`,
                      "--c": colour(x.lane),
                      "--f": shown / rows,
                    } as CSSProperties
                  }
                  aria-hidden="true"
                />
              );
            })}
            {STEPS.map((st, i) => {
              const n = i + 1;
              const a = col(st.from);
              const b = col(st.to);
              const when = n === step ? "now" : n < step ? "past" : "next";
              return (
                <Fragment key={n}>
                  <button
                    type="button"
                    className={`${s.num} num`}
                    style={{ gridRow: n + 1 }}
                    data-when={when}
                    data-step={n}
                    aria-current={n === step ? "step" : undefined}
                    aria-label={`Step ${n}: ${st.call}`}
                    onClick={() => go(n)}
                  >
                    {String(n).padStart(2, "0")}
                  </button>
                  <div
                    className={s.call}
                    data-when={when}
                    style={
                      {
                        gridColumn: `${a} / ${b + 1}`,
                        gridRow: n + 1,
                        "--span": b - a + 1,
                        "--c": colour(st.from),
                      } as CSSProperties
                    }
                    onClick={() => go(n)}
                  >
                    <span className={s.callLabel}>
                      {st.call}
                      {st.callHint && <span className={s.hint}> {st.callHint}</span>}
                    </span>
                    <span className={s.req} />
                    <span className={s.rep} data-ok={st.ok} />
                    {n === step && (
                      <Fragment key={step}>
                        <span className={`${s.track} ${s.q}`} aria-hidden="true">
                          <span className={s.run} data-keep={st.mail === "request" || undefined}>
                            {st.mail === "request" ? <Envelope /> : <i className={s.dot} />}
                          </span>
                        </span>
                        <span className={`${s.track} ${s.r}`} aria-hidden="true">
                          <span className={s.run} data-keep={st.mail === "reply" || undefined}>
                            {st.mail === "reply" ? <Envelope /> : <i className={s.dot} />}
                          </span>
                        </span>
                      </Fragment>
                    )}
                    <span className={s.replyLabel} data-ok={st.ok}>
                      <Glyph ok={st.ok} />
                      {st.reply}
                      {st.replyHint && <span className={s.hint}>{st.replyHint}</span>}
                    </span>
                  </div>
                </Fragment>
              );
            })}
          </div>
          <ul className={s.legend} aria-label="Key">
            <li>
              <i className={s.kCall} aria-hidden="true" />
              tool call
            </li>
            <li>
              <i className={s.kReply} aria-hidden="true" />
              reply
            </li>
            <li>
              <i className={s.kLease} aria-hidden="true" />
              file lease, from grant to release
            </li>
            <li>
              <i className={s.kHit} aria-hidden="true" />
              the lease a call ran into
            </li>
          </ul>
          </div>

          <div className={s.wells}>
            {STEPS.map((st, i) => {
              if (!shown.has(i + 1)) return null;
              const on = i + 1 === step;
              const shell = st.request.kind === "shell";
              return (
                <div
                  key={i}
                  className={`well ${s.well}`}
                  data-on={on || undefined}
                  data-late={i > 0 || undefined}
                  aria-hidden={!on}
                  inert={!on}
                >
                  <div className="well-head">
                    <span>
                      {shell ? "SHELL" : "REQUEST"} ·{" "}
                      <span style={{ color: colour(st.from) }}>{LANES.find((l) => l.id === st.from)!.name.join("")}</span>
                    </span>
                    <span className={s.tool}>{shell ? "git" : st.call}</span>
                  </div>
                  <pre>
                    <Io io={st.request} />
                  </pre>
                  <div className={`well-head ${s.mid}`}>
                    <span>
                      {shell ? (st.ok ? "OUTPUT" : "STDERR") : "REPLY"}
                      {st.response.kind === "json" && st.response.abridged ? " · ABRIDGED" : ""}
                    </span>
                    <span className={`chip ${st.ok ? "ok" : "bad"}`}>{st.chip}</span>
                  </div>
                  <pre>
                    <Io io={st.response} />
                  </pre>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Figure>
  );
}
