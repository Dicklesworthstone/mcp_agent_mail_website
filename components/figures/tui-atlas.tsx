import { Figure } from "@/components/home/parts";
import { tui } from "@/lib/facts";
import capture from "@/public/images/tui/capture.json";
import s from "./tui-atlas.module.css";

/*
 * The sixteen screens as the hero terminal draws them: the console's own build, compiled to
 * WebAssembly and replaying sanitized public data. scripts/capture-tui.ts presses each screen's
 * key in that terminal and saves the frame (public/images/tui/, capture.json). The key strip is a
 * radio group read by CSS, so the figure ships no client code; arrow keys step through it.
 */

/** What each capture shows, for screen readers. */
const ALT: Record<string, string> = {
  dashboard:
    "Dashboard screen: the console's tab bar, a header of live counters, a scrolling event log of messages, tool calls and reservation grants, and side panels for agents and reservations.",
  messages: "Messages screen: replayed messages, one per row, with sender and recipient, subject and project.",
  threads: "Threads screen: conversation threads with their message counts, latest subject and project.",
  agents: "Agents screen: the agent roster with each agent's program, model and project.",
  search: "Search screen: a filterable list of replayed events, from agent registrations to messages and HTTP requests.",
  reservations: "Reservations screen: file reservations marked shared or exclusive, with the holding agent, project and path pattern.",
  tool_metrics: "Tool Metrics screen: tool calls, HTTP requests and Git retries with their latencies.",
  system_health: "System Health screen: database, reservation, contact-graph, acknowledgement and latency summaries.",
  timeline: "Timeline screen: every replayed event in time order, with its kind and details.",
  projects: "Projects screen: projects with their agent, message and lock counts.",
  contacts: "Contacts screen: approved contact links between pairs of agents.",
  explorer: "Explorer screen: the replay's event stream, one row per event.",
  analytics: "Analytics screen: telemetry counts by kind and request totals by status class.",
  attachments: "Attachments screen: the public replay carries no attachment data, so its list holds a single notice.",
  archive_browser: "Archive Browser screen: the replay has no released reservations at this point, so its list holds a single notice.",
  atc: "ATC screen: the coordination roster of agents with project, program and model.",
};

const CATEGORY: Record<string, string> = {
  overview: "Overview",
  communication: "Communication",
  operations: "Operations",
  system: "System",
};

const shots = new Map(capture.screens.map((c) => [c.id, c]));

export default function TuiAtlas() {
  return (
    <Figure
      title="The console's screens"
      tag="am"
      foot={
        <>
          Frames captured from the terminal at the top of this page (runner built {capture.runner_built_at.slice(0, 10)},{" "}
          {capture.terminal.cols}×{capture.terminal.rows} cells) by <code>scripts/capture-tui.ts</code>; keys and
          descriptions from <code>tui_screen_registry.rs</code>.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.atlas} role="radiogroup" aria-label="Console screens">
          {tui.screens.map((sc, i) => {
            const shot = shots.get(sc.id);
            const id = `tui-screen-${sc.id}`;
            return [
              <input key={`${sc.id}-i`} type="radio" name="tui-screen" id={id} value={sc.id} defaultChecked={i === 0} />,
              <label key={`${sc.id}-l`} htmlFor={id} className={s.key} title={`${sc.key} ${sc.name}`}>
                <kbd>{sc.key}</kbd>
                <span>{sc.short}</span>
              </label>,
              <div key={`${sc.id}-p`} className={s.panel}>
                <div className={s.frame}>
                  {shot && (
                    // The frames are already sized and encoded for the page, so a plain img keeps them as captured.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/images/tui/${shot.file}`}
                      width={shot.width}
                      height={shot.height}
                      alt={ALT[sc.id] ?? `${sc.name} screen of the Agent Mail console.`}
                      loading={i === 0 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  )}
                </div>
                <div className={s.cap}>
                  <p className={s.capKey}>
                    <kbd>{sc.key}</kbd>
                    <b>{sc.name}</b>
                  </p>
                  <p>{sc.summary}.</p>
                  <p className={s.also}>
                    <span>Also in {CATEGORY[sc.category] ?? sc.category}</span>
                    {tui.screens
                      .filter((o) => o.category === sc.category && o.id !== sc.id)
                      .map((o) => (
                        <label key={o.id} htmlFor={`tui-screen-${o.id}`} className="chip">
                          {o.key} {o.name}
                        </label>
                      ))}
                  </p>
                  <p className={s.hint}>
                    Shown in the public replay. In the terminal above, press <kbd>{sc.key}</kbd> to open it live.
                  </p>
                </div>
              </div>,
            ];
          })}
        </div>
      </div>
    </Figure>
  );
}
