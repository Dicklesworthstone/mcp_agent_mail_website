import type { CSSProperties } from "react";
import { facts, tools, tui } from "@/lib/facts";
import s from "./surface-map.module.css";

const CLUSTER_LABELS: Record<string, string> = {
  infrastructure: "Infrastructure",
  identity: "Identity",
  messaging: "Messaging",
  contact: "Contacts",
  file_reservations: "File reservations",
  search: "Search",
  workflow_macros: "Macros",
  product_bus: "Product bus",
  build_slots: "Build slots",
};

const RESOURCE_GROUPS: Array<{ id: string; label: string }> = [
  { id: "mail", label: "Mail" },
  { id: "views", label: "Views" },
  { id: "directory", label: "Directory" },
  { id: "tooling", label: "Tooling" },
];

/** The first sentence of a recorded description. */
const firstSentence = (text: string) => {
  const m = /^(.+?[.!?])(\s|$)/.exec(text.trim());
  return (m ? m[1] : text).replace(/\s+/g, " ");
};

/**
 * Every MCP tool, resource, console screen and robot command, read from data/*.json (recorded
 * from the Rust repository by scripts/record-facts.ts), so the counts and names move with it.
 */
export default function SurfaceMap() {
  const c = facts.counts;
  return (
    <div className={s.map}>
      <section className={s.group} aria-labelledby="surface-tools" style={{ "--chapter": "var(--k-blue)" } as CSSProperties}>
        <header className={s.head}>
          <h3 id="surface-tools">MCP tools</h3>
          <p>
            <b className="num">{c.tools}</b> in {facts.clusters.length} clusters
          </p>
        </header>
        <div className={s.clusters}>
          {facts.clusters.map((cluster) => (
            <div key={cluster.id} className={s.cluster}>
              <p className={s.clusterName}>
                {CLUSTER_LABELS[cluster.id] ?? cluster.id}
                <span className="num">{cluster.count}</span>
              </p>
              <ul className={s.rows}>
                {tools.tools
                  .filter((t) => t.cluster === cluster.id)
                  .map((t) => (
                    <li key={t.name}>
                      <code>{t.name}</code>
                      <span>{firstSentence(t.description)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className={s.group} aria-labelledby="surface-resources" style={{ "--chapter": "var(--k-teal)" } as CSSProperties}>
        <header className={s.head}>
          <h3 id="surface-resources">Resources</h3>
          <p>
            <b className="num">{c.resources}</b> read-only URIs, no tool call needed
          </p>
        </header>
        <div className={s.clusters}>
          {RESOURCE_GROUPS.map((g) => (
            <div key={g.id} className={s.cluster}>
              <p className={s.clusterName}>
                {g.label}
                <span className="num">{tools.resources.filter((r) => r.group === g.id).length}</span>
              </p>
              <ul className={s.rows}>
                {tools.resources
                  .filter((r) => r.group === g.id)
                  .map((r) => (
                    <li key={r.uri}>
                      <code>{r.uri.replace(/^resource:\/\//, "")}</code>
                      <span>{firstSentence(r.description)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <div className={s.pair}>
        <section className={s.group} aria-labelledby="surface-screens" style={{ "--chapter": "var(--k-orange)" } as CSSProperties}>
          <header className={s.head}>
            <h3 id="surface-screens">Console screens</h3>
            <p>
              <b className="num">{c.tuiScreens}</b> screens, one key each
            </p>
          </header>
          <ul className={`${s.rows} ${s.keyed}`}>
            {tui.screens.map((screen) => (
              <li key={screen.name}>
                <kbd>{screen.key}</kbd>
                <code>{screen.name}</code>
                <span>{firstSentence(screen.summary)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={s.group} aria-labelledby="surface-robot" style={{ "--chapter": "var(--k-amber)" } as CSSProperties}>
          <header className={s.head}>
            <h3 id="surface-robot">Robot commands</h3>
            <p>
              <b className="num">{c.robotCommands}</b> under <code>am robot</code>, in TOON, JSON or Markdown
            </p>
          </header>
          <ul className={s.rows}>
            {tools.robot.map((r) => (
              <li key={r.name}>
                <code>{r.name}</code>
                <span>{firstSentence(r.description)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
