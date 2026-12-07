import type { ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import { doctor } from "@/lib/facts";
import RovingFocus from "./roving-focus";
import s from "./doctor-map.module.css";

/*
 * am doctor's failure-mode registry (data/doctor.json, recorded from
 * crates/mcp-agent-mail-cli/src/doctor/fixers/mod.rs:718-1310), one tile per mode, grouped by
 * subsystem; the modes it repairs by itself are lit. Pointing at or tabbing to a tile shows its id
 * and title in the readout under the map, with CSS alone.
 *
 * The transcript follows the CLI's own output: `am doctor check`'s table
 * (crates/mcp-agent-mail-cli/src/lib.rs:39503-39561, 33566-33608) and its index.lock check
 * (lib.rs:38334-38382); `fix --only`'s JSON envelope and run id `<iso>__only_<6 hex>`
 * (doctor/mod.rs:1301-1305, 1420-1445); the stale-lock fixer's quarantine path
 * (doctor/fixers/stale_archive_lock.rs:172-176); and `undo`'s JSON (doctor/mod.rs:4185-4194).
 */

const NAMES: Record<string, string> = {
  archive_state_files: "Archive files",
  db_state_files: "Database files",
  runtime_processes: "Runtime processes",
  environment_toolchain: "Environment",
  mcp_config_files: "MCP client configs",
  guard_install: "Guard hooks",
  secrets_env_state: "Secrets",
  share_export_state: "Share and export",
  doctor_state_files: "Doctor's own state",
  identity_contacts_state: "Identity and contacts",
  search_index_state: "Search index",
};

const FEATURED = "fm-archive-state-files-stale-archive-lock-from-dead-pid";

type Mode = (typeof doctor.modes)[number];

const sev = (m: Mode) => Number(m.severity.slice(1));
const groups = doctor.subsystems
  .map((g) => ({
    ...g,
    modes: doctor.modes
      .filter((m) => m.subsystem === g.id)
      .sort((a, b) => Number(b.autoFixable) - Number(a.autoFixable) || sev(a) - sev(b) || a.title.localeCompare(b.title)),
  }))
  .sort((a, b) => b.modes.length - a.modes.length || b.autoFixable - a.autoFixable);
const total = doctor.modes.length;
const lit = doctor.modes.filter((m) => m.autoFixable).length;

/** How a repair writes, in words: every Op goes through mutate() and can be undone. */
function opWords(op: string): string {
  if (op === "detect-only") return "detects and explains; a person decides";
  return op
    .split(" + ")
    .map((o) =>
      (
        {
          "Op::Rename": "quarantines (never deletes)",
          "Op::WriteFile": "rewrites atomically",
          "Op::AppendFile": "appends",
          "Op::Chmod": "fixes permissions",
          "Op::DbExec": "runs SQL in a transaction",
          "Op::SymlinkAtomic": "re-points a symlink",
        } as Record<string, string>
      )[o] ?? o,
    )
    .join(", ");
}

const CWD = "/data/projects/mcp_agent_mail_rust";
const RUN = "2026-12-07T14-22-10Z__only_3fa91c";
const LOCK = "/home/agent/.local/share/mcp-agent-mail/git_mailbox_repo/projects/data-projects-mcp-agent-mail-rust/.git/index.lock";

function Cmd({ children, exit }: { children: ReactNode; exit: number }) {
  return (
    <span className={s.cmd}>
      <span className="p">$ </span>
      {children}
      <span className={s.exit}>exit {exit}</span>
      {"\n"}
    </span>
  );
}

export default function DoctorMap() {
  return (
    <Figure
      title="Every failure mode am doctor knows"
      tag="am doctor"
      foot={
        <>
          The registry from crates/mcp-agent-mail-cli/src/doctor/fixers at e9041874: {total} modes in {groups.length}{" "}
          subsystems, {lit} with an automatic fix. The session reproduces the CLI&apos;s own output; the run id and paths are
          illustrative.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.stats}>
          <p>
            <b className="num">{total}</b> failure modes
          </p>
          <p className={s.statLit}>
            <b className="num">{lit}</b> fix themselves, reversibly
          </p>
          <p>
            <b className="num">{total - lit}</b> detected and explained
          </p>
        </div>

        <div className={s.map}>
          <ul className={s.groups} aria-label={`${total} failure modes by subsystem; ${lit} are repaired automatically`}>
            {groups.map((g) => (
              <li key={g.id} className={s.group}>
                <p className={s.gname}>
                  <span>{NAMES[g.id] ?? g.id}</span>
                  <span className={`num ${s.gcount}`}>
                    <b>{g.autoFixable}</b>/{g.modes.length}
                  </span>
                </p>
                <ul className={s.tiles}>
                  {g.modes.map((m) => (
                    <li
                      key={m.id}
                      tabIndex={0}
                      data-roving
                      className={`${s.tile} ${m.autoFixable ? s.on : ""} ${m.id === FEATURED ? s.featured : ""}`}
                      aria-label={`${m.title}. ${m.id}. Severity ${m.severity}. ${m.autoFixable ? `Repaired automatically: ${opWords(m.op)}.` : "Detected and explained."}`}
                    >
                      <span className={s.sev} aria-hidden="true">
                        {m.severity}
                      </span>
                      <span className={s.read} aria-hidden="true">
                        <span className={s.rid}>{m.id}</span>
                        <span className={s.rtitle}>
                          {m.title}
                          <span className={s.rmeta}>
                            {" · "}
                            {m.severity} · {m.autoFixable ? `auto-fix: ${opWords(m.op)}` : opWords(m.op)}
                          </span>
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <RovingFocus />
          <p className={s.idle} aria-hidden="true">
            <span className={s.rid}>Point at a tile, or tab in and use the arrow keys, for its id and what the fix does.</span>
            <span className={s.legend}>
              <i className={s.kOn} /> repairs itself · <i className={s.kOff} /> detect only · <i className={s.kFeat} /> the
              run below
            </span>
          </p>
        </div>

        <div className={`well ${s.well}`}>
          <div className="well-head">
            <span>{CWD}</span>
            <span>check · preview · fix · undo</span>
          </div>
          <pre tabIndex={0} aria-label="An am doctor session: check, dry run, fix and undo">
            <Cmd exit={0}>am doctor check</Cmd>
            Doctor check:
            {"\n  Primary issue: "}
            <span className="n">[WARN]</span> Detected 1 index.lock file(s): {LOCK}
            {"\n  "}
            <span className="m">--- Live Operational Checks ---</span>
            {"\n  "}
            <span className="s">[OK]</span> database{"\n  "}
            <span className="s">[OK]</span> pool_init{"\n  "}
            <span className="s">[OK]</span> archive_db_parity{"\n  "}
            <span className={s.elide}>⋯</span>
            {"\n  "}
            <span className="m">--- Archive Hygiene (cosmetic) ---</span>
            {"\n  "}
            <span className="n">[WARN]</span> storage_root_git_index_lock{"\n"}
            All checks passed.{"\n\n"}
            <span className={s.cmd}>
              <span className="p">$ </span>fm={FEATURED}
              {"\n"}
            </span>
            <Cmd exit={0}>am doctor fix --only $fm --dry-run | jq -c &apos;{"{"}mode, actions_planned, run_dir{"}"}&apos;</Cmd>
            {"{"}
            <span className="k">&quot;mode&quot;</span>:<span className="s">&quot;dry-run&quot;</span>,<span className="k">&quot;actions_planned&quot;</span>:
            <span className="n">{1}</span>,<span className="k">&quot;run_dir&quot;</span>:<span className="n">null</span>
            {"}\n\n"}
            <Cmd exit={0}>
              am doctor fix --only $fm --yes | jq &apos;{"{"}ok, run_id, actions_taken, quarantined: .outcome.quarantined_paths
              {"}"}&apos;
            </Cmd>
            {"{\n  "}
            <span className="k">&quot;ok&quot;</span>: <span className="n">true</span>,{"\n  "}
            <span className="k">&quot;run_id&quot;</span>: <span className="s">&quot;{RUN}&quot;</span>,{"\n  "}
            <span className="k">&quot;actions_taken&quot;</span>: <span className="n">1</span>,{"\n  "}
            <span className="k">&quot;quarantined&quot;</span>: [{"\n    "}
            <span className="s">
              &quot;{CWD}/.doctor/runs/{RUN}/quarantine/data-projects-mcp-agent-mail-rust/index.lock.1796653330412886000&quot;
            </span>
            {"\n  ]\n}\n\n"}
            <Cmd exit={0}>am doctor undo {RUN} | jq -c &apos;{"{"}actions_replayed, failures, manifest_status{"}"}&apos;</Cmd>
            {"{"}
            <span className="k">&quot;actions_replayed&quot;</span>:<span className="n">{1}</span>,<span className="k">&quot;failures&quot;</span>:[],
            <span className="k">&quot;manifest_status&quot;</span>:<span className="s">&quot;verified&quot;</span>
            {"}"}
          </pre>
        </div>
      </div>
    </Figure>
  );
}
