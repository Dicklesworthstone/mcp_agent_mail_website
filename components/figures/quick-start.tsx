import type { CSSProperties, ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import CopyButton from "@/components/home/copy-button";
import s from "./quick-start.module.css";

/*
 * A first session two ways: the MCP calls an agent makes, and the same work from the shell. The
 * switch is a radio group read by CSS (:has), so this stays a server component. Calls and configs
 * are copied from README.md in mcp_agent_mail_rust (Quick Start, Robot CLI, Agent Configuration).
 */

/** Agents keep their colour wherever they appear. */
const AGENTS: Record<string, string> = { GreenCastle: "var(--a-green)", BlueLake: "var(--a-blue)" };

interface Step {
  why: ReactNode;
  code: string;
}

const c = (x: string) => <code className="c">{x}</code>;

/** README.md:450-459 and 432-446. */
const mcp: Step[] = [
  {
    why: (
      <>
        Registers the agent, named like GreenCastle, and returns its inbox; give it {c("file_reservation_paths")} and it
        claims files in the same call.
      </>
    ),
    code: 'macro_start_session(human_key="/abs/path/to/repo", program="claude-code", model="opus-4.6")',
  },
  {
    why: <>Mails BlueLake in thread FEAT-123 and asks for an acknowledgement.</>,
    code: [
      'send_message(project_key="/abs/path/to/repo", sender_name="GreenCastle", to=["BlueLake"],',
      '             subject="Starting auth refactor", body_md="Taking src/auth/**",',
      '             thread_id="FEAT-123", ack_required=true)',
    ].join("\n"),
  },
  {
    why: <>BlueLake reads its inbox, with the request for an acknowledgement on the message.</>,
    code: 'fetch_inbox(project_key="/abs/path/to/repo", agent_name="BlueLake")',
  },
  {
    why: <>BlueLake confirms it has read message 123, and the sender can see it did.</>,
    code: 'acknowledge_message(project_key="/abs/path/to/repo", agent_name="BlueLake", message_id=123)',
  },
  {
    why: <>Leases {c("src/auth/**")} for an hour and lets it go when the work is done.</>,
    code: [
      'macro_file_reservation_cycle(project_key="/abs/path/to/repo", agent_name="GreenCastle",',
      '                             paths=["src/auth/**"], ttl_seconds=3600, auto_release=true)',
    ].join("\n"),
  },
];

/** README.md:116-118 and 1143-1158; am mail send flags from crates/mcp-agent-mail-cli/src/lib.rs:2148-2175. */
const shell: Step[] = [
  {
    why: <>Startup triage: one summary of BlueLake&apos;s mail, acknowledgements and leases.</>,
    code: "am robot status --project /abs/path --agent BlueLake",
  },
  {
    why: <>The same send from a script, thread and acknowledgement request included.</>,
    code: [
      "am mail send --project /abs/path --from GreenCastle --to BlueLake \\",
      '  --subject "Starting auth refactor" --body "Taking src/auth/**" \\',
      "  --thread-id FEAT-123 --ack-required",
    ].join("\n"),
  },
  {
    why: <>Only the urgent mail, as JSON for the next tool in the pipe.</>,
    code: "am robot inbox --project /abs/path --agent BlueLake --urgent --format json",
  },
  {
    why: <>Who holds which files, and anywhere BlueLake&apos;s claims overlap someone else&apos;s.</>,
    code: "am robot reservations --project /abs/path --agent BlueLake --conflicts",
  },
];

/** README.md:497-506. */
const CLAUDE = `{
  "mcpServers": {
    "agent-mail": {
      "type": "url",
      "url": "http://127.0.0.1:8765/mcp/"
    }
  }
}`;

/** README.md:512-517. */
const CODEX = `[mcp_servers.mcp_agent_mail]
url = "http://127.0.0.1:8765/mcp/"
# Add this when HTTP bearer auth is enabled:
http_headers = { Authorization = "Bearer <HTTP_BEARER_TOKEN>" }`;

/** A string literal, in an agent's colour when it names one. */
function str(t: string, key: number) {
  const name = t.slice(1, -1);
  const colour = AGENTS[name];
  return colour ? (
    <span key={key} className={s.agent} style={{ "--agent": colour } as CSSProperties}>
      {t}
    </span>
  ) : (
    <span key={key} className="s">
      {t}
    </span>
  );
}

/** Colours an MCP call: the tool, its arguments, strings, numbers and punctuation. */
function call(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /("[^"]*")|(^[a-z_]+(?=\())|([a-z_]+(?==))|(\b\d+\b|\btrue\b|\bfalse\b)|([()[\],=])|(\s+)|([^\s"()[\],=]+)/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    const [t, q, tool, arg, num, punct] = m;
    if (q) out.push(str(t, k++));
    else if (tool) out.push(<span key={k++} className="k">{t}</span>);
    else if (arg) out.push(<span key={k++} className={s.arg}>{t}</span>);
    else if (num) out.push(<span key={k++} className="n">{t}</span>);
    else if (punct) out.push(<span key={k++} className="p">{t}</span>);
    else out.push(t);
  }
  return out;
}

/** Colours a shell line: the command, flags, strings, agent names and line continuations. */
function sh(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /("[^"]*")|(^am\b)|((?<=^|\s)-{1,2}[A-Za-z][\w-]*)|(\s\\$)|(\s+)|([^\s"]+)/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    const [t, q, cmd, flag, cont] = m;
    if (q) out.push(str(t, k++));
    else if (cmd) out.push(<span key={k++} className="k">{t}</span>);
    else if (flag) out.push(<span key={k++} className="n">{t}</span>);
    else if (cont) out.push(<span key={k++} className="p">{t}</span>);
    else if (AGENTS[t])
      out.push(
        <span key={k++} className={s.agent} style={{ "--agent": AGENTS[t] } as CSSProperties}>
          {t}
        </span>,
      );
    else out.push(t);
  }
  return out;
}

/** One argument per line, for a narrow figure: the README's column alignment does not survive wrapping. */
function explode(code: string): string {
  const one = code
    .split("\n")
    .map((l) => l.trim())
    .join(" ");
  const open = one.indexOf("(");
  const body = one.slice(open + 1, one.lastIndexOf(")"));
  const args: string[] = [];
  let depth = 0;
  let quoted = false;
  let cur = "";
  for (const ch of body) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === "[") depth++;
    if (!quoted && ch === "]") depth--;
    if (!quoted && depth === 0 && ch === ",") {
      args.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return [`${one.slice(0, open)}(`, ...args.map((a) => `  ${a},`), ")"].join("\n");
}

function Lines({ text, kind }: { text: string; kind: "call" | "sh" }) {
  return text.split("\n").map((line, i) => (
    <span key={i} className={s.line}>
      {kind === "sh" && !/^\s/.test(line) && (
        <span className={`p ${s.prompt}`} aria-hidden="true">
          ${" "}
        </span>
      )}
      {kind === "call" ? call(line) : sh(line)}
    </span>
  ));
}

function Code({ text, kind }: { text: string; kind: "call" | "sh" }) {
  if (kind === "sh") {
    return (
      <pre className={s.pre}>
        <code>
          <Lines text={text} kind="sh" />
        </code>
      </pre>
    );
  }
  return (
    <pre className={s.pre}>
      <code className={s.wide}>
        <Lines text={text} kind="call" />
      </code>
      <code className={s.narrow}>
        <Lines text={explode(text)} kind="call" />
      </code>
    </pre>
  );
}

function Steps({ steps, kind }: { steps: Step[]; kind: "call" | "sh" }) {
  return (
    <ol className={s.steps}>
      {steps.map((st, i) => (
        <li key={i}>
          <p className={s.why}>
            <span className={`${s.n} num`} aria-hidden="true">
              {i + 1}
            </span>
            <span>{st.why}</span>
          </p>
          <Code text={st.code} kind={kind} />
        </li>
      ))}
    </ol>
  );
}

/** JSON and TOML, coloured by hand: keys, strings, comments and punctuation. */
function Config({ text, lang }: { text: string; lang: "json" | "toml" }) {
  const lines = text.split("\n").map((line, i) => {
    const out: ReactNode[] = [];
    const re =
      lang === "json"
        ? /("[^"]*"(?=\s*:))|("[^"]*")|([{}:,])|(\s+)|([^\s"{}:,]+)/g
        : /(^\[[^\]]+\])|(#.*$)|("[^"]*")|(^[a-z_]+|\b[A-Z][a-z]+\b)|([{}=])|(\s+)|([^\s"{}=]+)/g;
    let m: RegExpExecArray | null;
    let k = 0;
    while ((m = re.exec(line))) {
      const t = m[0];
      if (lang === "json") {
        if (m[1]) out.push(<span key={k++} className="k">{t}</span>);
        else if (m[2]) out.push(<span key={k++} className="s">{t}</span>);
        else if (m[3]) out.push(<span key={k++} className="p">{t}</span>);
        else out.push(t);
      } else {
        if (m[1]) out.push(<span key={k++} className="k">{t}</span>);
        else if (m[2]) out.push(<span key={k++} className="m">{t}</span>);
        else if (m[3]) out.push(<span key={k++} className="s">{t}</span>);
        else if (m[4]) out.push(<span key={k++} className={s.arg}>{t}</span>);
        else if (m[5]) out.push(<span key={k++} className="p">{t}</span>);
        else out.push(t);
      }
    }
    return (
      <span key={i} className={s.line}>
        {out}
      </span>
    );
  });
  return (
    <pre className={s.pre}>
      <code>{lines}</code>
    </pre>
  );
}

const TABS = [
  { id: "mcp", label: "MCP calls", head: "What an agent calls", steps: mcp, kind: "call" as const },
  { id: "shell", label: "From the shell", head: "The same with am", steps: shell, kind: "sh" as const },
];

/** The first calls an agent makes, as MCP calls and as am commands. */
export default function QuickStart() {
  return (
    <Figure
      title="A first session"
      tag="MCP · am"
      foot={
        <>
          Calls and configs from README.md in mcp_agent_mail_rust (Quick Start, Robot mode, Agent Configuration);{" "}
          <code className={s.path}>am mail send</code> flags from{" "}
          <code className={s.path}>crates/mcp-agent-mail-cli/src/lib.rs</code>.
        </>
      }
    >
      <div className={s.root}>
        <div className={`seg ${s.seg}`} role="radiogroup" aria-label="Show the session as">
          {TABS.map((t, i) => (
            <span key={t.id} className={s.opt}>
              <input className="sr" type="radio" name="quick-start-view" id={`quick-start-${t.id}`} value={t.id} defaultChecked={i === 0} />
              <label htmlFor={`quick-start-${t.id}`}>{t.label}</label>
            </span>
          ))}
        </div>
        <div className={s.panels}>
          {TABS.map((t) => (
            <section key={t.id} className={`well ${s.panel}`} data-id={t.id} aria-label={t.head}>
              <div className="well-head">
                <span>{t.head}</span>
                <CopyButton text={t.steps.map((st) => st.code).join("\n")} label="Copy all" />
              </div>
              <Steps steps={t.steps} kind={t.kind} />
            </section>
          ))}
        </div>
        <div className={s.configs}>
          <p className={s.cfgTitle}>
            Agent configs <span>am setup run writes these for you; here they are by hand</span>
          </p>
          <div className="well">
            <div className="well-head">
              <span>
                .mcp.json <span className={s.who}>· Claude Code</span>
              </span>
              <CopyButton text={CLAUDE} />
            </div>
            <Config text={CLAUDE} lang="json" />
          </div>
          <div className="well">
            <div className="well-head">
              <span>
                ~/.codex/config.toml <span className={s.who}>· Codex CLI</span>
              </span>
              <CopyButton text={CODEX} />
            </div>
            <Config text={CODEX} lang="toml" />
          </div>
        </div>
      </div>
    </Figure>
  );
}
