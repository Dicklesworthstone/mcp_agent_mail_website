import { ArrowDown, ArrowRight } from "lucide-react";
import HeroMedia from "@/components/hero-media";
import CopyButton from "@/components/home/copy-button";
import HeroSwarm from "@/components/home/hero-swarm";
import { siteConfig } from "@/lib/content";
import { compact, facts, fmt } from "@/lib/facts";

/**
 * The top of the home page: what Agent Mail is in one sentence and how to install it beside a
 * picture of a swarm at work, six numbers from the repository, and the real TUI running in the page.
 */
export default function Hero() {
  const c = facts.counts;
  const stats = [
    { value: c.tools, label: "MCP tools, from send_message to force_release" },
    { value: c.tuiScreens, label: "screens in the operator TUI" },
    { value: c.clients, label: "coding agents set up by am setup" },
    { value: fmt(c.tests), label: "tests across the Rust crates" },
    { value: compact(c.rustCode), label: "lines of Rust code, with unsafe forbidden in every crate" },
    { value: c.releases2026, label: `tagged versions this year, latest v${facts.version}` },
  ];
  return (
    <header className="hero" id="top">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <p className="pill">
              <i className="live" aria-hidden="true" />
              Agent Mail v{facts.version}
              <i aria-hidden="true" />
              One Rust binary
              <i aria-hidden="true" />
              MCP + CLI
            </p>
            <h1 className="d1">
              Mail for your <em className="g">coding agents.</em>
            </h1>
            <p className="lede">
              Claude Code, Codex, Gemini and any MCP client share one codebase{" "}
              <b>without stepping on each other</b>. Every agent gets a name and an inbox, claims files with
              leases a Git hook enforces, and writes to a ledger you can read, search and replay.
            </p>
            <div className="cta">
              <a className="btn go" href="#start">
                Install in one line
                <ArrowRight aria-hidden="true" />
              </a>
              <a className="btn" href="#coordination">
                See how it works
                <ArrowDown aria-hidden="true" />
              </a>
            </div>
            <div className="install">
              <code>
                <b>$</b> curl -fsSL …/mcp_agent_mail_rust/main/install.sh | bash
              </code>
              <CopyButton text={siteConfig.install.unix} />
            </div>
          </div>
          <HeroSwarm />
        </div>
        <ul className="hero-stats" aria-label="Agent Mail in numbers">
          {stats.map((s) => (
            <li key={s.label}>
              <b>{s.value}</b>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
        <div className="stage">
          <div className="stage-frame">
            <div className="stage-head">
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <p>
                <b>am</b> · the operator console, compiled to WebAssembly
              </p>
              <span className="tagged live">Running in this tab</span>
            </div>
            <HeroMedia />
          </div>
          <p className="stage-note">
            <span>
              This is the real Agent Mail TUI, not a video. Click it, then press <kbd>1</kbd>–<kbd>9</kbd>,{" "}
              <kbd>0</kbd> and <kbd>!</kbd>–<kbd>^</kbd> to move between its {c.tuiScreens} screens.
            </span>
            <span>Names, paths and messages are synthetic; the counters start from a real mailbox.</span>
          </p>
        </div>
      </div>
    </header>
  );
}
