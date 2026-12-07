import type { CSSProperties } from "react";
import Link from "next/link";
import { chapters, navItems, siteConfig } from "@/lib/content";
import { facts, fmt } from "@/lib/facts";
import { Mark } from "@/components/site-header";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** The foot of every page: the chapters, the site, the companion app's pages, and the release it describes. */
export default function SiteFooter() {
  return (
    <footer className="end">
      <div className="wrap">
        <div className="end-grid">
          <div className="end-brand">
            <Link href="/" prefetch={false} className="brand" aria-label={`${siteConfig.name}, home`}>
              <Mark id="mark-end" />
              <span>Agent Mail</span>
              <small>MCP</small>
            </Link>
            <p>
              Mail, file leases and air traffic control for coding agents. One Rust binary,{" "}
              {facts.counts.tools} MCP tools, and a Git ledger of every message.
            </p>
          </div>
          <div className="end-col">
            <p className="micro">Chapters</p>
            <ul>
              {chapters.map((c) => (
                <li key={c.id}>
                  <a href={`/#${c.id}`} data-chapter-link={c.id} style={{ "--chapter": c.colour } as CSSProperties}>
                    <span className="joint" aria-hidden="true" />
                    {c.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="end-col">
            <p className="micro">Site</p>
            <ul>
              {navItems
                .filter((n) => n.href !== "/")
                .map((n) => (
                  <li key={n.href}>
                    <a href={n.href}>{n.label}</a>
                  </li>
                ))}
              <li>
                <a href={siteConfig.github}>Source on GitHub</a>
              </li>
              <li>
                <a href={siteConfig.releases}>Releases</a>
              </li>
              <li>
                <a href={siteConfig.social.x}>@doodlestein on X</a>
              </li>
            </ul>
            <p className="micro" style={{ marginTop: "1.6rem" }}>
              AgentMail Companion
            </p>
            <ul>
              <li>
                <Link href="/support" prefetch={false}>
                  App Support
                </Link>
              </li>
              <li>
                <Link href="/privacy" prefetch={false}>
                  App Privacy
                </Link>
              </li>
            </ul>
          </div>
          <div className="end-col end-build">
            <p className="micro">This release</p>
            <dl>
              <div>
                <dt>Version</dt>
                <dd>v{facts.version}</dd>
              </div>
              <div>
                <dt>Released</dt>
                <dd>{day(facts.released)}</dd>
              </div>
              <div>
                <dt>Rust code</dt>
                <dd>{fmt(facts.counts.rustCode)} lines</dd>
              </div>
              <div>
                <dt>Tests</dt>
                <dd>{fmt(facts.counts.tests)}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>
                  <a href={`${siteConfig.github}/commit/${facts.rustHead.sha}`}>{facts.rustHead.sha.slice(0, 8)}</a>
                </dd>
              </div>
            </dl>
          </div>
        </div>
        <div className="end-legal">
          <span>
            © {new Date(facts.rustHead.date).getUTCFullYear()} Jeffrey Emanuel · {siteConfig.license}
          </span>
          <span>
            Every number on this site is read from the{" "}
            <a href={siteConfig.github} className="txt">
              mcp_agent_mail_rust
            </a>{" "}
            repository at the commit above.
          </span>
        </div>
      </div>
    </footer>
  );
}
