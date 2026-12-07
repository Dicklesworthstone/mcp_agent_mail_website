import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { Section } from "@/components/home/parts";
import SpecViewerLoader from "@/components/spec-explorer/spec-viewer-loader";
import SurfaceMap from "@/components/spec-explorer/surface-map";
import { siteConfig } from "@/lib/content";
import { facts } from "@/lib/facts";
import { specCategories, specDocs } from "@/lib/spec-docs";
import synced from "@/public/spec-docs/current/sync.json";

const title = "Documentation";
const description = `The MCP Agent Mail README, operator cookbook, runbooks, ATC and durability specs and architecture decisions, copied from the Rust repository, with every MCP tool, resource, console screen and robot command of v${facts.version}.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/spec-explorer" },
  openGraph: { title: `${title} · ${siteConfig.name}`, description, url: "/spec-explorer" },
  twitter: { title: `${title} · ${siteConfig.name}`, description },
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** The docs: the Rust repository's own documentation in a reader, then the product's surface, counted. */
export default function SpecExplorerPage() {
  const c = facts.counts;
  const readmeParts = specDocs.filter((d) => d.category === "README").length;
  const kilobytes = Math.round(synced.docs.reduce((n, d) => n + d.bytes, 0) / 1024);
  return (
    <main id="main-content" tabIndex={-1} style={{ "--chapter": "var(--k-blue)" } as CSSProperties}>
      <header className="page-head" id="spec-explorer-hero">
        <div className="wrap">
          <p className="kick">
            <span className="num">v{facts.version}</span>
            <i aria-hidden="true" />
            Documentation
          </p>
          <h1 className="d2">
            The manual, <em className="g">straight from the source.</em>
          </h1>
          <p className="lede">
            The README, the operator cookbook and runbooks, the ATC and durability specs, and the architecture
            decisions, copied from <b>mcp_agent_mail_rust</b> as they stand in the repository. Press{" "}
            <kbd>/</kbd> to search them and <kbd>Esc</kbd> to close a document.
          </p>
          <ul className="opener-facts" aria-label="The documents in numbers">
            <li>
              <b>{specDocs.length}</b>
              <span>documents in {specCategories.length} groups</span>
            </li>
            <li>
              <b>{readmeParts}</b>
              <span>parts of the README, one per topic</span>
            </li>
            <li>
              <b>{kilobytes} KB</b>
              <span>of Markdown, unedited apart from links</span>
            </li>
            <li>
              <b>
                <a href={`${synced.repository}/commit/${synced.commit}`} className="txt">
                  {synced.commit.slice(0, 8)}
                </a>
              </b>
              <span>the commit they were copied from, {day(synced.committed)}</span>
            </li>
          </ul>
        </div>
      </header>

      <div className="wrap" id="spec-explorer-shell">
        <SpecViewerLoader />
      </div>

      <Section
        id="technical-surface"
        eyebrow="Reference"
        title={
          <>
            Every surface, <em className="g">counted from the source.</em>
          </>
        }
        kicker={`${c.tools} MCP tools, ${c.resources} resources, ${c.tuiScreens} console screens and ${c.robotCommands} robot commands, each with the description it carries in the code. The lists are recorded from the Rust repository, so they change when it does.`}
        more={{ href: `${siteConfig.github}#the-${c.tools}-mcp-tools`, label: "The tool table in the README" }}
      >
        <SurfaceMap />
        <p className="micro" style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <ArrowUpRight aria-hidden="true" style={{ width: "0.9rem", height: "0.9rem" }} />
          Recorded from{" "}
          <a className="txt" href={`${siteConfig.github}/commit/${facts.rustHead.sha}`}>
            {facts.rustHead.sha.slice(0, 8)}
          </a>
        </p>
      </Section>
    </main>
  );
}
