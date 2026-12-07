import { FileLock2, Globe, PackageCheck, ScanSearch } from "lucide-react";
import { Chapter, Opener, Section } from "@/components/home/parts";
import ConsoleArt from "@/components/art/console-art";
import TuiAtlas from "@/components/figures/tui-atlas";
import ThemeWall from "@/components/figures/theme-wall";
import RobotFigure from "@/components/figures/robot";
import { facts } from "@/lib/facts";

const share = [
  {
    icon: ScanSearch,
    title: "Scrub",
    body: "Snapshot a mailbox and strip what shouldn't leave the machine, with standard, strict or archive presets.",
  },
  {
    icon: FileLock2,
    title: "Sign and encrypt",
    body: "Sign the bundle with Ed25519 and encrypt it with age; am share verify checks every file against its manifest.",
  },
  {
    icon: Globe,
    title: "Publish as a site",
    body: "Render a static, searchable copy and get ready-made configs for GitHub Pages, Cloudflare Pages or Netlify.",
  },
  {
    icon: PackageCheck,
    title: "Check what went live",
    body: "am share deploy verify-live probes the published site, compares its content and audits its security headers.",
  },
];

export default function Console() {
  const c = facts.counts;
  return (
    <Chapter id="console">
      <Opener
        id="console"
        title={
          <>
            Screens for humans. <em className="g">Clean JSON for agents.</em>
          </>
        }
        lede={
          <>
            People watch the swarm in a {c.tuiScreens}-screen terminal console or in the browser. Agents ask{" "}
            <code className="c">am robot</code> and get compact, structured answers that{" "}
            <b>suggest their own next command.</b> And when the work is done, the whole mailbox exports as a signed,
            encrypted static site.
          </>
        }
        facts={[
          { value: c.tuiScreens, label: "TUI screens, each one keystroke away" },
          { value: c.themes, label: "colour themes, from Nord to Synthwave '84" },
          { value: c.robotCommands, label: "robot commands with TOON, JSON or Markdown output" },
          { value: c.cliPaths, label: "am command paths, every one self-describing" },
        ]}
        art={<ConsoleArt />}
      />
      <Section
        eyebrow="The operator console"
        title={
          <>
            Every screen, <em className="g">one key away.</em>
          </>
        }
        kicker="Messages, threads, agents, search, leases, metrics, health, a timeline, contacts as a heatmap, the Git archive itself, and ATC's control surface. The terminal at the top of this page is the same console, compiled to WebAssembly and replaying sanitized data; the frames below come from it."
      >
        <TuiAtlas />
      </Section>
      <Section
        eyebrow="Themes"
        title={
          <>
            {c.themes} palettes, <em className="g">one keystroke.</em>
          </>
        }
        kicker="Ctrl+T cycles through them while the console runs, with high-contrast and reduced-motion modes for anyone who needs them."
      >
        <ThemeWall />
      </Section>
      <Section
        split
        eyebrow="Robot mode"
        title={
          <>
            Built for agents <em className="g">to read.</em>
          </>
        }
        kicker="am robot answers in TOON at a terminal and JSON in a pipe. Every reply carries alerts worth acting on and the next commands worth running, so an agent never has to guess what to type."
        points={[
          <>
            <b>Discoverable.</b> <code className="c">am capabilities --json</code> lists every command path, its
            flags and its exit codes.
          </>,
          <>
            <b>Forgiving.</b> Type an MCP tool name at the shell and am tells you the command you meant.
          </>,
          <>
            <b>Served live.</b> Reads go through the running server, so answers are consistent snapshots.
          </>,
        ]}
      >
        <RobotFigure />
      </Section>
      <Section
        eyebrow="Share and export"
        title={
          <>
            Hand a whole mailbox <em className="g">to someone else.</em>
          </>
        }
        kicker="am share turns a project's mail into a bundle you can send, archive or publish, with nothing private left in it and proof that nothing was changed on the way."
      >
        <ol className="cards">
          {share.map((r, i) => (
            <li key={r.title} className="card reveal">
              <span className="glyph" aria-hidden="true">
                <r.icon />
              </span>
              <h3>
                <span className="num" style={{ color: "var(--chapter)", marginRight: "0.5rem" }}>
                  {i + 1}
                </span>
                {r.title}
              </h3>
              <p>{r.body}</p>
            </li>
          ))}
        </ol>
      </Section>
    </Chapter>
  );
}
