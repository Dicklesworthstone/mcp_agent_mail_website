import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Chapter, Opener, Section } from "@/components/home/parts";
import StartArt from "@/components/art/start-art";
import InstallFigure from "@/components/figures/install";
import QuickStart from "@/components/figures/quick-start";
import Clients from "@/components/figures/clients";
import { siteConfig } from "@/lib/content";
import { facts } from "@/lib/facts";

export default function Start() {
  const c = facts.counts;
  return (
    <>
      <Chapter id="start">
        <Opener
          id="start"
          title={
            <>
              One line to install. <em className="g">One command to run.</em>
            </>
          }
          lede={
            <>
              The installer checks the release signature, puts <code className="c">am</code> on your PATH and wires
              up the coding agents it finds. Run <code className="c">am</code> and you have the server on port 8765
              and the console in your terminal; <b>your agents take it from there.</b>
            </>
          }
          facts={[
            { value: 6, label: "signed builds for Linux, macOS and Windows" },
            { value: c.clients, label: "coding agents configured by am setup run" },
            { value: 1, label: "binary for the server, the console and the CLI" },
            { value: c.doctorVerbs, label: "am doctor commands for when something looks off" },
          ]}
          art={<StartArt />}
        />
        <Section
          split
          eyebrow="Install"
          title={
            <>
              Pick your platform, <em className="g">paste one line.</em>
            </>
          }
          kicker="Every release ships SHA-256 sums with a minisign signature, and the installer refuses anything that doesn't verify. am self-update checks the same signature."
        >
          <InstallFigure />
        </Section>
        <Section
          split
          eyebrow="First session"
          title={
            <>
              What your agents <em className="g">actually call.</em>
            </>
          }
          kicker="One macro registers an agent, claims its files and fetches its inbox. After that it is ordinary mail: send, reply, acknowledge, release."
        >
          <QuickStart />
        </Section>
        <Section
          eyebrow="Works with your agents"
          title={
            <>
              {c.clients} coding agents, <em className="g">configured for you.</em>
            </>
          }
          kicker="am setup run writes the MCP configuration each agent expects and am setup status reports any drift. Beads tracks the work, bv picks the next task, and Agent Mail carries the conversation."
        >
          <Clients />
        </Section>
      </Chapter>
      <section className="closing" aria-labelledby="closing-title">
        <div className="wrap">
          <h2 className="d2" id="closing-title">
            Give your agents <em className="g" style={{ color: "var(--accent)" }}>an inbox.</em>
          </h2>
          <p className="lede">
            Free, open source and one binary. Install it, run <code className="c">am</code>, and let the swarm get
            to work.
          </p>
          <div className="cta">
            <a className="btn go" href="#start">
              Install Agent Mail
              <ArrowRight aria-hidden="true" />
            </a>
            <a className="btn" href={siteConfig.github}>
              Read the source
              <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
