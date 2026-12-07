import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { ArrowRight, Gauge, LifeBuoy, RotateCcw, Stethoscope } from "lucide-react";
import { Section } from "@/components/home/parts";
import InstallFigure from "@/components/figures/install";
import QuickStart from "@/components/figures/quick-start";
import Clients from "@/components/figures/clients";
import CopyButton from "@/components/home/copy-button";
import { JsonLd } from "@/components/json-ld";
import {
  chapters,
  getFaqPageJsonLd,
  getHowToJsonLd,
  gettingStartedFaq,
  gettingStartedMcpConfigSnippet,
} from "@/lib/content";
import { facts } from "@/lib/facts";

const title = "Get started";
const description =
  "Install the signed am binary on Linux, macOS or Windows, start the server and console, connect Claude Code, Codex, Gemini and eight more coding agents, and run a first coordinated session.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/getting-started" },
  openGraph: { title: `${title} · MCP Agent Mail`, description, url: "/getting-started" },
  twitter: { card: "summary_large_image", title: `${title} · MCP Agent Mail`, description },
};

const codexConfig = `[mcp_servers.mcp_agent_mail]
url = "http://127.0.0.1:8765/mcp/"
# With HTTP bearer auth enabled:
# http_headers = { Authorization = "Bearer <HTTP_BEARER_TOKEN>" }`;

export default function GettingStartedPage() {
  const c = facts.counts;
  const care = [
    {
      icon: Stethoscope,
      title: "am doctor check",
      body: "Runs every mailbox check, across the database, the Git archive, the server process, client configs and the guard, and names the primary issue.",
    },
    {
      icon: LifeBuoy,
      title: "am doctor fix",
      body: `Knows ${c.failureModes} failure modes (--list shows them) and repairs ${c.autoFixable} by itself with --only <id>. Add --dry-run to see every change first.`,
    },
    {
      icon: RotateCcw,
      title: "am doctor undo",
      body: "A fix run with --only backs up what it touches, byte for byte, so the run can be put back exactly.",
    },
    {
      icon: Gauge,
      title: "am robot health",
      body: "One compact report on the server, its locks, its queues and the host, with the next command to run.",
    },
  ];
  return (
    <main id="main-content" tabIndex={-1} style={{ "--chapter": "var(--k-rose)" } as CSSProperties}>
      <JsonLd data={getFaqPageJsonLd(gettingStartedFaq)} />
      <JsonLd data={getHowToJsonLd()} />
      <header className="page-head">
        <div className="wrap">
          <p className="kick">
            <span className="num">v{facts.version}</span>
            <i aria-hidden="true" />
            Get started
          </p>
          <h1 className="d2">
            From zero to <em className="g">a coordinated swarm.</em>
          </h1>
          <p className="lede">
            Install one signed binary, start it, and point your coding agents at it. A first session takes a few
            minutes, and <b>am setup</b> does the configuration for you.
          </p>
        </div>
      </header>

      <Section
        split
        eyebrow="1 · Install"
        title={
          <>
            One line, <em className="g">verified.</em>
          </>
        }
        kicker="The installer downloads the release for your platform, checks its SHA-256 sums against the minisign signature, installs am, and configures the coding agents it finds."
      >
        <InstallFigure />
      </Section>

      <Section
        split
        eyebrow="2 · Run it"
        title={
          <>
            Start the server <em className="g">and the console.</em>
          </>
        }
        kicker="Bare am starts the MCP server on 127.0.0.1:8765 and opens the console in your terminal. If a server is already running, it offers to attach instead."
        points={[
          <>
            <b>Agents connect</b> to <code className="c">http://127.0.0.1:8765/mcp/</code> over Streamable HTTP.
          </>,
          <>
            <b>People browse</b> the mail at <code className="c">http://127.0.0.1:8765/mail</code> and can write
            to agents as the Human Overseer.
          </>,
          <>
            <b>Keep it running</b> with <code className="c">am service install</code>: a systemd or launchd service
            that starts with your session.
          </>,
        ]}
      >
        <div className="well">
          <div className="well-head">
            <span>terminal</span>
            <CopyButton text="am" />
          </div>
          <pre>
            <span className="p">$ </span>
            <span className="k">am</span>
            {"\n"}
            <span className="m">Agent Mail v{facts.version} · MCP on http://127.0.0.1:8765/mcp/ · web UI on /mail</span>
            {"\n"}
            <span className="m">Opening the console… press ? for help, 1–9 to switch screens, q to quit.</span>
          </pre>
        </div>
      </Section>

      <Section
        eyebrow="3 · Connect your agents"
        title={
          <>
            {c.clients} coding agents, <em className="g">one command.</em>
          </>
        }
        kicker="am setup run writes each agent's MCP configuration; am setup status lists anything that has drifted. To wire one up by hand, these are the entries it writes."
      >
        <Clients />
        <div className="cards" style={{ marginTop: "1.6rem" }}>
          <div className="well">
            <div className="well-head">
              <span>Claude Code · .mcp.json</span>
              <CopyButton text={gettingStartedMcpConfigSnippet} />
            </div>
            <pre>{gettingStartedMcpConfigSnippet}</pre>
          </div>
          <div className="well">
            <div className="well-head">
              <span>Codex CLI · ~/.codex/config.toml</span>
              <CopyButton text={codexConfig} />
            </div>
            <pre>{codexConfig}</pre>
          </div>
        </div>
      </Section>

      <Section
        split
        eyebrow="4 · First session"
        title={
          <>
            What your agents <em className="g">will call.</em>
          </>
        }
        kicker="You don't type these; your agents do, once Agent Mail is in their MCP config. Add the ready-made AGENTS.md blurb to a project with am docs insert-blurbs and they'll know how."
      >
        <QuickStart />
      </Section>

      <Section
        eyebrow="If something looks off"
        title={
          <>
            A doctor <em className="g">on call.</em>
          </>
        }
      >
        <ul className="cards">
          {care.map((r) => (
            <li key={r.title} className="card reveal">
              <span className="glyph" aria-hidden="true">
                <r.icon />
              </span>
              <h3>
                <code>{r.title}</code>
              </h3>
              <p>{r.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        eyebrow="Questions"
        title={
          <>
            Before you <em className="g">ask.</em>
          </>
        }
      >
        <div style={{ maxWidth: "52rem" }}>
          {gettingStartedFaq.map((q) => (
            <details key={q.question} className="deep">
              <summary>{q.question}</summary>
              <div className="deep-body">
                <p>{q.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </Section>

      <Section
        eyebrow="Next"
        title={
          <>
            See how it <em className="g">works.</em>
          </>
        }
      >
        <ul className="cards">
          {chapters.slice(0, 7).map((ch) => (
            <li key={ch.id} className="card reveal" style={{ "--chapter": ch.colour } as CSSProperties}>
              <a href={`/${ch.id}`} style={{ display: "block" }}>
                <p className="micro" style={{ color: "var(--chapter)" }}>
                  {ch.label}
                </p>
                <h3 style={{ marginTop: "0.5rem" }}>{ch.title}</h3>
                <p className="more" style={{ marginTop: "0.6rem" }}>
                  Read the chapter
                  <ArrowRight aria-hidden="true" />
                </p>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}
