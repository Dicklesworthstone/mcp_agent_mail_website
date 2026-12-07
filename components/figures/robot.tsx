import { Fragment, type CSSProperties, type ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import { tools } from "@/lib/facts";
import s from "./robot.module.css";

/*
 * One `am robot status` reply for BlueLake on a project with two overdue acks and a lease about to
 * lapse, in both formats. The shape is the real one: RobotEnvelope (_meta, _alerts, _actions, then
 * StatusData flattened), crates/mcp-agent-mail-cli/src/robot_commands.rs:599-620 and 1009-1040; the
 * alert and action strings are the ones build_status_with_phase and append_status_anomaly_alerts
 * write for this state (robot_commands.rs:5562-5640, 250-285). JSON is serde's pretty output; the
 * TOON text is that JSON run through the tru encoder the CLI uses (`toon -e`, tru 0.3.0, default
 * options), the same layout as tests/golden/cli/robot/status/toon.toon. Recommendations, the
 * reservation forecast, the forensic timeline and _diagnostics are trimmed from both.
 */

const REPLY = {
  _meta: {
    command: "robot status",
    timestamp: "2026-12-06T21:14:03.512847+00:00",
    format: "json",
    version: "1.0",
    project: "acme-api",
    agent: "BlueLake",
  },
  _alerts: [
    { severity: "warn", summary: "2 message(s) pending ack > 30 minutes", action: "am robot inbox --ack-overdue" },
    { severity: "warn", summary: "1 reservation(s) expiring within 5 minutes", action: "am robot reservations --expiring=5" },
  ],
  _actions: [
    "am robot inbox --project acme-api --agent BlueLake --ack-overdue",
    "am robot thread --project acme-api br-123",
    "am robot reservations --project acme-api --expiring 5",
    "am verify cargo-check --path . --agent BlueLake --block-on-conflicts",
  ],
  health: "degraded",
  unread: 7,
  urgent: 0,
  ack_required: 4,
  ack_overdue: 2,
  active_reservations: 5,
  reservations_expiring_soon: 1,
  active_agents: 4,
  recent_messages: 38,
  my_reservations: [
    {
      path: "crates/auth/tests/**",
      exclusive: true,
      remaining_seconds: 250,
      granted_ts: "2026-12-06T20:18:14.000000Z",
      expires_ts: "2026-12-06T21:18:14.000000Z",
      granted_age_seconds: 3349,
    },
    {
      path: "crates/auth/src/**",
      exclusive: true,
      remaining_seconds: 2839,
      granted_ts: "2026-12-06T20:20:03.000000Z",
      expires_ts: "2026-12-06T22:01:23.000000Z",
      granted_age_seconds: 3240,
    },
  ],
  top_threads: [
    { id: "br-123", subject: "[br-123] Starting auth refactor", participants: 3, messages: 14, last_activity: "4m ago" },
    { id: "br-140", subject: "[br-140] Flaky billing integration test", participants: 2, messages: 6, last_activity: "38m ago" },
    { id: "infra-cutover", subject: "Infra cutover checklist", participants: 4, messages: 9, last_activity: "2h ago" },
  ],
  anomalies: [
    {
      severity: "warn",
      confidence: 1.0,
      category: "ack_sla",
      headline: "2 message(s) pending ack > 30 minutes",
      rationale: "Messages with ack_required=true have been waiting beyond the 30-minute SLA threshold",
      remediation: "am robot inbox --ack-overdue",
    },
    {
      severity: "warn",
      confidence: 1.0,
      category: "reservation_expiry",
      headline: "1 reservation(s) expiring within 5 minutes",
      rationale: "File reservations are about to expire which may cause edit conflicts",
      remediation: "am robot reservations --expiring=5",
    },
  ],
};

/** serde_json::to_string_pretty; confidence is an f64, which serde writes as 1.0. */
const JSON_TEXT = JSON.stringify(REPLY, null, 2).replace(/"confidence": 1(?=,|\n)/g, '"confidence": 1.0');

/** The same reply with _meta.format "toon", encoded by tru (`toon -e`). */
const TOON_TEXT = `_meta:
  command: robot status
  timestamp: "2026-12-06T21:14:03.512847+00:00"
  format: toon
  version: "1.0"
  project: acme-api
  agent: BlueLake
_alerts[2]{severity,summary,action}:
  warn,2 message(s) pending ack > 30 minutes,am robot inbox --ack-overdue
  warn,1 reservation(s) expiring within 5 minutes,am robot reservations --expiring=5
_actions[4]: am robot inbox --project acme-api --agent BlueLake --ack-overdue,am robot thread --project acme-api br-123,am robot reservations --project acme-api --expiring 5,am verify cargo-check --path . --agent BlueLake --block-on-conflicts
health: degraded
unread: 7
urgent: 0
ack_required: 4
ack_overdue: 2
active_reservations: 5
reservations_expiring_soon: 1
active_agents: 4
recent_messages: 38
my_reservations[2]{path,exclusive,remaining_seconds,granted_ts,expires_ts,granted_age_seconds}:
  crates/auth/tests/**,true,250,"2026-12-06T20:18:14.000000Z","2026-12-06T21:18:14.000000Z",3349
  crates/auth/src/**,true,2839,"2026-12-06T20:20:03.000000Z","2026-12-06T22:01:23.000000Z",3240
top_threads[3]{id,subject,participants,messages,last_activity}:
  br-123,"[br-123] Starting auth refactor",3,14,4m ago
  br-140,"[br-140] Flaky billing integration test",2,6,38m ago
  infra-cutover,Infra cutover checklist,4,9,2h ago
anomalies[2]{severity,confidence,category,headline,rationale,remediation}:
  warn,1,ack_sla,2 message(s) pending ack > 30 minutes,Messages with ack_required=true have been waiting beyond the 30-minute SLA threshold,am robot inbox --ack-overdue
  warn,1,reservation_expiry,1 reservation(s) expiring within 5 minutes,File reservations are about to expire which may cause edit conflicts,am robot reservations --expiring=5`;

/** `toon -e --stats` on this reply: tru's token estimate for the pretty JSON and for the TOON. */
const TOKENS = { json: 503, toon: 379 };

type Section = "alert" | "action" | "";

/** A command whose words wrap as whole words, so a flag never breaks after its dashes. */
function Cmd({ text, className }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      {words.map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className={s.word}>{w}</span>
        </Fragment>
      ))}
    </span>
  );
}
const sectionOf = (key: string): Section => (key === "_alerts" ? "alert" : key === "_actions" ? "action" : "");

function value(v: string): ReactNode {
  if (/^".*"$/.test(v)) return <span className={s.str}>{v}</span>;
  if (/^(-?\d+(\.\d+)?|true|false|null)$/.test(v)) return <span className={s.n}>{v}</span>;
  return v;
}

/** TOON lines: key, array header and value; the _actions list and each alert's action are commands. */
function toonLines(text: string) {
  let section: Section = "";
  return text.split("\n").map((line, i) => {
    const top = /^([A-Za-z_]\w*)/.exec(line);
    if (top) section = sectionOf(top[1]);
    const m = /^(\s*)([A-Za-z_]\w*)(\[\d+\](?:\{[^}]*\})?)?:(?: (.*))?$/.exec(line);
    let body: ReactNode;
    if (m) {
      const [, indent, key, header, rest] = m;
      const restNode =
        rest === undefined ? null : section === "action" ? (
          rest.split(",").map((c, j) => (
            <span key={j}>
              {j > 0 && <span className={s.p}>,</span>}
              <Cmd className={s.cmd} text={c} />
            </span>
          ))
        ) : (
          value(rest)
        );
      body = (
        <>
          {indent}
          <span className={s.k}>{key}</span>
          {header && <span className={s.h}>{header}</span>}
          <span className={s.p}>:</span>
          {rest !== undefined && " "}
          {restNode}
        </>
      );
    } else if (section === "alert") {
      const cut = line.lastIndexOf(",");
      body = (
        <>
          {line.slice(0, cut)}
          <span className={s.p}>,</span>
          <Cmd className={s.cmd} text={line.slice(cut + 1)} />
        </>
      );
    } else {
      body = line;
    }
    return (
      <span key={i} className={`${s.line} ${section ? s[section] : ""}`}>
        {body}
      </span>
    );
  });
}

/** JSON lines: keys, strings and numbers; the _actions items and each alert's "action" are commands. */
function jsonLines(text: string) {
  let section: Section = "";
  return text.split("\n").map((line, i) => {
    const top = /^ {2}"([^"]+)":/.exec(line);
    if (top) section = sectionOf(top[1]);
    if (line === "}") section = "";
    const kv = /^(\s*)"([^"]+)": (.*?)(,?)$/.exec(line);
    const item = /^(\s*)(".*")(,?)$/.exec(line);
    let body: ReactNode = line;
    if (kv) {
      const [, indent, key, v, comma] = kv;
      const isCmd = section === "alert" && key === "action";
      body = (
        <>
          {indent}
          <span className={s.k}>&quot;{key}&quot;</span>
          <span className={s.p}>: </span>
          {/^[[{]$/.test(v) ? <span className={s.p}>{v}</span> : isCmd ? <Cmd className={s.cmd} text={v} /> : value(v)}
          {comma && <span className={s.p}>,</span>}
        </>
      );
    } else if (item) {
      const [, indent, v, comma] = item;
      body = (
        <>
          {indent}
          {section === "action" ? <Cmd className={s.cmd} text={v} /> : value(v)}
          {comma && <span className={s.p}>,</span>}
        </>
      );
    } else {
      body = <span className={s.p}>{line}</span>;
    }
    return (
      <span key={i} className={`${s.line} ${section ? s[section] : ""}`}>
        {body}
      </span>
    );
  });
}

const VIEWS = [
  { f: "toon", label: "TOON", cmd: "am robot status --agent BlueLake", note: "terminal default", lines: toonLines(TOON_TEXT) },
  { f: "json", label: "JSON", cmd: "am robot status --agent BlueLake | jq", note: "pipe default", lines: jsonLines(JSON_TEXT) },
];

export default function RobotFigure() {
  const saved = Math.round((1 - TOKENS.toon / TOKENS.json) * 100);
  return (
    <Figure
      title="am robot status"
      tag="TOON · JSON"
      foot={
        <>
          Reply shape and strings from <code>robot_commands.rs</code> (RobotEnvelope, StatusData, the status alerts);
          TOON encoded by tru, the encoder the CLI links. Command list recorded in <code>data/tools.json</code>.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.bar}>
          <div className={s.seg} role="radiogroup" aria-label="Output format">
            {VIEWS.map((v, i) => (
              <span key={v.f}>
                <input type="radio" id={`robot-${v.f}`} name="robot-format" value={v.f} defaultChecked={i === 0} />
                <label htmlFor={`robot-${v.f}`}>{v.label}</label>
              </span>
            ))}
          </div>
          <p className={s.tokens}>
            this reply: <b>≈{TOKENS.toon}</b> tokens as TOON, ≈{TOKENS.json} as JSON ({saved}% fewer)
          </p>
        </div>

        <div className={s.views}>
          {VIEWS.map((v) => (
            <div key={v.f} className={`well ${s.view}`} data-f={v.f}>
              <div className={`well-head ${s.head}`}>
                <code>{v.cmd}</code>
                <span>{v.note}</span>
              </div>
              <div className={s.scroll} tabIndex={0} role="region" aria-label={`am robot status reply as ${v.label}`}>
                <pre className={s.code}>{v.lines}</pre>
              </div>
              <p className={s.trim}>
                Trimmed here: recommendations[4], reservation_forecast, forensic_timeline and _diagnostics.
              </p>
            </div>
          ))}
        </div>

        <div className={s.calls}>
          <div className={s.call}>
            <h4>
              <i style={{ "--sw": "var(--warn)" } as CSSProperties} aria-hidden="true" />
              <code>_alerts</code> what needs a look, and the fix
            </h4>
            <ul>
              {REPLY._alerts.map((a) => (
                <li key={a.summary} className={s.alertItem}>
                  <span>
                    <span className="chip warn">{a.severity}</span> {a.summary}
                  </span>
                  <code>
                    <Cmd text={a.action} />
                  </code>
                </li>
              ))}
            </ul>
          </div>
          <div className={s.call}>
            <h4>
              <i style={{ "--sw": "var(--chapter)" } as CSSProperties} aria-hidden="true" />
              <code>_actions</code> the next commands to run
            </h4>
            <ul>
              {REPLY._actions.map((a) => (
                <li key={a} className={s.actionItem}>
                  <code>
                    <Cmd text={a} />
                  </code>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={s.strip}>
          <p className={s.stripHead}>
            <span>
              <b>{tools.robot.length} robot commands</b>, one envelope
            </span>
            <span>--format toon | json | md</span>
          </p>
          <ul className={s.chips}>
            {tools.robot.map((r) => (
              <li key={r.name} className={`chip ${r.name === "status" ? s.on : ""}`} title={r.description}>
                {r.name}
              </li>
            ))}
          </ul>
          <details className="deep">
            <summary>What each one answers</summary>
            <dl className={`deep-body ${s.defs}`}>
              {tools.robot.map((r) => (
                <div key={r.name} style={{ display: "contents" }}>
                  <dt>{r.name}</dt>
                  <dd>{r.description}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      </div>
    </Figure>
  );
}
