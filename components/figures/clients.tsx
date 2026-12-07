import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import { clients } from "@/lib/facts";
import s from "./clients.module.css";

/*
 * Every client am setup run configures, around the one server they all reach. On a wide figure the
 * clients sit on an ellipse with spokes to the server (HTML cards over an SVG of the same aspect, so
 * the text keeps its size); on a narrow one the same list stacks under the server. On reveal, one
 * message runs down each spoke, once.
 */

/** The ring's box, in SVG units; the cards are placed by percentage of it. */
const W = 1200;
const H = 560;
const CX = W / 2;
const CY = H / 2;
const RX = 440;
const RY = 212;

/** README.md:627 in mcp_agent_mail_rust: the Streamable HTTP endpoint every config points at. */
const ENDPOINT = "127.0.0.1:8765/mcp/";

const list = clients.clients;
const spots = list.map((c, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / list.length;
  const x = CX + RX * Math.cos(a);
  const y = CY + RY * Math.sin(a);
  return { c, i, x, y };
});

/**
 * README.md:1471-1481 (bead IDs as thread IDs and lease reasons), README.md:190 (bv's graph-aware
 * task selection) and crates/mcp-agent-mail-core/src/pane_identity.rs:1-26 (per-pane identity for ntm).
 */
const WORKS = [
  {
    name: "Beads",
    cmd: "br",
    line: "Tracks the work: a bead's ID doubles as the thread ID and the lease reason.",
  },
  {
    name: "bv",
    cmd: "bv",
    line: "Picks the next task: the ready bead that unlocks the most work.",
  },
  {
    name: "ntm",
    cmd: "ntm",
    line: "Runs the swarm in tmux, each pane with its own Agent Mail identity.",
  },
];

/** The coding agents am setup configures, around one server, and the tools Agent Mail works with. */
export default function Clients() {
  return (
    <Figure
      title="One server, every agent"
      tag="am setup run"
      foot={
        <>
          The {list.length} clients and the files they get from{" "}
          <code className={s.path}>{clients.sources.clients.replace(/:\d+$/, "")}</code> in mcp_agent_mail_rust, as{" "}
          <code className={s.path}>am setup run</code> writes them. Project paths sit in the repository; the rest under
          your home directory.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.ring}>
          <svg className={s.spokes} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
            <ellipse cx={CX} cy={CY} rx={RX} ry={RY} className={s.orbit} />
            <ellipse cx={CX} cy={CY} rx={RX * 0.56} ry={RY * 0.56} className={s.orbit} />
            {spots.map(({ c, x, y }) => (
              <line key={c.id} x1={x} y1={y} x2={CX} y2={CY} className={s.spoke} />
            ))}
            {spots.map(({ c, i, x, y }) => (
              <circle
                key={c.id}
                cx={x}
                cy={y}
                r={4.5}
                className={s.packet}
                style={{ "--dx": `${(CX - x).toFixed(1)}px`, "--dy": `${(CY - y).toFixed(1)}px`, "--i": i } as CSSProperties}
              />
            ))}
          </svg>
          <div className={s.server}>
            <p className={s.srvKicker}>One server</p>
            <p className={s.srvName}>
              <code>am</code>
            </p>
            <p className={`${s.srvAddr} num`}>{ENDPOINT}</p>
            <p className={s.srvSub}>MCP over Streamable HTTP</p>
          </div>
          <ul className={s.clients} aria-label={`${list.length} coding agents am setup run configures`}>
            {spots.map(({ c, x, y }) => (
              <li
                key={c.id}
                className={s.client}
                style={{ "--x": ((x / W) * 100).toFixed(3), "--y": ((y / H) * 100).toFixed(3) } as CSSProperties}
              >
                <b>{c.name}</b>
                <code className="num">{c.config}</code>
              </li>
            ))}
          </ul>
        </div>
        <div className={s.works}>
          <p className={s.worksTitle}>Works with</p>
          <ul>
            {WORKS.map((w) => (
              <li key={w.name}>
                <p className={s.worksName}>
                  {/* A tool named by its command is set as one; Beads shows the command it installs. */}
                  <b className={w.cmd === w.name ? s.mono : undefined}>{w.name}</b>
                  {w.cmd !== w.name && <code className="c">{w.cmd}</code>}
                </p>
                <p className={s.worksLine}>{w.line}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Figure>
  );
}
