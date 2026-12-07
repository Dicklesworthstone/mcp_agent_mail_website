/**
 * The documents the /spec-explorer reader serves: current copies of mcp_agent_mail_rust's own
 * README and docs/, written to public/spec-docs/current/ by `bun scripts/sync-spec-docs.ts`.
 *
 * Every entry names its `source` in the Rust repository. The README is too long to read as one
 * page, so it is served in parts; each part lists the README's `##` headings it carries, and the
 * sync script fails if the README gains a heading that no part claims.
 */
export interface SpecDoc {
  slug: string;
  title: string;
  /** Path under public/spec-docs/, e.g. "current/OPERATOR_COOKBOOK.md". */
  filename: string;
  category: SpecCategory;
  description: string;
  /** 1-based position in the reader's list. */
  order: number;
  /** Path of the original in mcp_agent_mail_rust. */
  source: string;
  /** README parts only: the README's `##` headings copied into this part, in order. */
  sections?: readonly string[];
}

export const specCategories = ["README", "Operations", "ATC & Health", "Architecture", "Development"] as const;

export type SpecCategory = (typeof specCategories)[number];

/** Where the copies live, under public/. */
export const SPEC_DOCS_DIR = "current";

type Entry = Omit<SpecDoc, "category" | "order">;

const readmePart = (n: number, slug: string, title: string, description: string, sections: string[]): Entry => ({
  slug: `readme-${slug}`,
  title,
  filename: `${SPEC_DOCS_DIR}/README-${n}-${slug}.md`,
  description,
  source: "README.md",
  sections,
});

const doc = (slug: string, title: string, source: string, description: string): Entry => ({
  slug,
  title,
  filename: `${SPEC_DOCS_DIR}/${source.split("/").at(-1)}`,
  description,
  source,
});

const specDocSections: ReadonlyArray<{ category: SpecCategory; docs: Entry[] }> = [
  {
    category: "README",
    docs: [
      readmePart(
        1,
        "overview",
        "Overview",
        "What Agent Mail is, why it exists, the design rules it keeps, and the retained Rust-vs-Python stress results.",
        ["TL;DR", "Why This Exists", "What People Are Saying", "Design Philosophy", "Rust vs. Python: Stress Test Results"],
      ),
      readmePart(
        2,
        "install",
        "Install and Connect Agents",
        "The signed installers, Docker images and source builds; a quick start; and the MCP configuration each coding agent needs.",
        ["Installation", "Quick Start", "Agent Configuration"],
      ),
      readmePart(
        3,
        "server-and-cli",
        "Server Modes and the am CLI",
        "stdio and Streamable HTTP, bearer auth, session-bound identity, the am command families, and deployment validation.",
        ["Server Modes", "Operator CLI Surface", "Deployment Validation"],
      ),
      readmePart(
        4,
        "tools-and-interfaces",
        "MCP Tools, Console, Robot Mode and Web UI",
        "Every MCP tool by cluster, the 16-screen operator console, the agent-first robot commands, and the server-rendered web UI.",
        ["The 47 MCP Tools", "TUI Operations Console", "Robot Mode (`am robot`)", "Web UI"],
      ),
      readmePart(
        5,
        "coordination",
        "File Reservations and Coordination",
        "Advisory leases, the pre-commit and pre-push guard, admission receipts, the project mailbox, and multi-repo workflows.",
        ["File Reservations for Multi-Agent Editing", "Multi-Agent Coordination Workflows"],
      ),
      readmePart(
        6,
        "configuration",
        "Configuration",
        "The environment variables and config knobs for storage, search, ATC, caching, integrity checks and auth.",
        ["Configuration"],
      ),
      readmePart(
        7,
        "architecture",
        "Architecture",
        "The crates, the dual-write data path, the ATC learning map, Search V3, safety invariants and the recovery model.",
        [
          "Architecture",
          "ATC Learning Implementation Map",
          "Core Data Model",
          "How the System Works",
          "Search Architecture",
          "Coordination Algorithms and Safety Invariants",
          "Consistency and Recovery Model",
          "Comparison vs. Alternatives",
        ],
      ),
      readmePart(
        8,
        "operations",
        "Development, Performance and Diagnostics",
        "Quality gates and verification lanes, benchmarks, am doctor, troubleshooting, known limits and the FAQ.",
        [
          "Development",
          "Performance and Benchmarking",
          "Mailbox Diagnostics (`am doctor`)",
          "Troubleshooting",
          "Limitations",
          "FAQ",
        ],
      ),
      readmePart(
        9,
        "appendix",
        "Appendix and AGENTS.md Blurb",
        "A protocol transcript, how the console, web UI and robot mode divide the work, the ready-made AGENTS.md blurb, and the license.",
        [
          "Appendix: Protocol Transcript",
          "Appendix: TUI vs. Web vs. Robot",
          "Ready-Made Blurb for Your AGENTS.md",
          "Documentation",
          "About Contributions",
          "License",
        ],
      ),
    ],
  },
  {
    category: "Operations",
    docs: [
      doc(
        "operator-cookbook",
        "Operator Cookbook",
        "docs/OPERATOR_COOKBOOK.md",
        "Copy-paste recipes for setup, triage, reservations, messaging, search, share and export, doctor checks and archive upkeep.",
      ),
      doc(
        "operator-runbook",
        "Operator Runbook",
        "docs/OPERATOR_RUNBOOK.md",
        "Starting, operating and troubleshooting the console: pre-flight checks, keys, screens, transports, themes and health levels.",
      ),
      doc(
        "recovery-runbook",
        "Recovery Runbook",
        "docs/RECOVERY_RUNBOOK.md",
        "What to do when a mailbox breaks: corruption, archive-only recovery, profile conflicts, index growth and the Git 2.51.0 race.",
      ),
      doc(
        "legacy-import-runbook",
        "Legacy Python Import",
        "docs/RUNBOOK_LEGACY_PYTHON_TO_RUST_IMPORT.md",
        "am legacy and am upgrade: moving a Python-era install to the Rust schema without touching the source, with a receipt.",
      ),
      doc(
        "migration-guide",
        "Migration Guide: Dual-Mode Interface",
        "docs/MIGRATION_GUIDE.md",
        "The first dual-mode cutover: before-and-after command mapping, automation changes and common pitfalls.",
      ),
      doc(
        "security-policy",
        "Security Policy",
        "SECURITY.md",
        "How to report a vulnerability, the supported versions, the security posture, release trust and hardening beyond loopback.",
      ),
    ],
  },
  {
    category: "ATC & Health",
    docs: [
      doc(
        "agent-health-scoring",
        "Agent Health Scoring",
        "docs/AGENT_HEALTH_SCORING.md",
        "The weighted 0-100 score and A-F grade behind each agent: ack and reservation discipline, contact policy, response time, recency.",
      ),
      doc(
        "atc-core-contract",
        "ATC Core Contract",
        "docs/SPEC-atc-core-contract.md",
        "The sealed contract for ATC's learning loop: experience rows, evidence, baseline calibration and runtime thresholds.",
      ),
      doc(
        "atc-hot-path-wiring",
        "ATC Hot-Path Wiring",
        "docs/ATC_HOT_PATH_WIRING.md",
        "Where ATC observes MCP tool calls inline, recording learning signals without changing any tool's outcome.",
      ),
      doc(
        "atc-policy-simulation",
        "ATC Policy Simulation",
        "docs/ATC_POLICY_SIMULATION.md",
        "am atc simulate: replaying a proposed liveness policy against historical decisions before it goes live.",
      ),
      doc(
        "atc-observability",
        "ATC Observability",
        "docs/ATC_OBSERVABILITY.md",
        "ATC's tracing spans, metrics, heavy-hitter sketches and alerting, as the live implementation defines them.",
      ),
      doc(
        "atc-perf-budgets",
        "ATC Performance Budgets",
        "docs/ATC_PERF_BUDGETS.md",
        "The benchmark gate that keeps ATC instrumentation from slowing the send_message hot path.",
      ),
      doc(
        "atc-rollback-runbook",
        "ATC Learning Rollback",
        "docs/RUNBOOK-atc-rollback.md",
        "Detecting ATC learning problems and rolling back: write modes, the kill switch, verification and follow-up.",
      ),
      doc(
        "atc-data-minimization",
        "ATC Data Minimization",
        "docs/SPEC-atc-data-minimization.md",
        "Field-by-field classification of what ATC stores: metrics, never message content, file paths or secrets.",
      ),
      doc(
        "atc-privacy-policy",
        "ATC Privacy Policy",
        "docs/SPEC-atc-privacy-policy.md",
        "The privacy rules every field entering ATC's experience pipeline must satisfy.",
      ),
    ],
  },
  {
    category: "Architecture",
    docs: [
      doc(
        "mailbox-durability-states",
        "Mailbox Durability States",
        "docs/SPEC-mailbox-durability-states.md",
        "The seven durability states a mailbox can be in, what each may read and write, and how it moves between them.",
      ),
      doc(
        "doctor-report",
        "am doctor Report Contract",
        "docs/SPEC-doctor-report.md",
        "The JSON shapes am doctor emits and the per-run artifact layout it manages, for agents and tools that consume it.",
      ),
      doc(
        "git-lock-design",
        "Per-Repo Git Lock",
        "docs/DESIGN_git_lock.md",
        "How Agent Mail serializes its own Git work per repository, and the opt-in wrapper for other tools.",
      ),
      doc(
        "threat-model",
        "Threat Model",
        "docs/SPEC-threat-model.md",
        "Assets, adversaries, attack surfaces and mitigations for the current Rust implementation, in one place.",
      ),
      doc(
        "verify-live-contract",
        "Verify-Live Contract",
        "docs/SPEC-verify-live-contract.md",
        "The rules am share deploy verify-live applies when checking a deployed static mailbox bundle.",
      ),
      doc(
        "adr-002-single-binary",
        "ADR-002: Single Binary, CLI Opt-In",
        "docs/ADR-002-single-binary-cli-opt-in.md",
        "Why one binary serves MCP by default and exposes the CLI only when asked.",
      ),
      doc(
        "adr-001-dual-mode",
        "ADR-001: Dual-Mode Invariants",
        "docs/ADR-001-dual-mode-invariants.md",
        "The original MCP-default, CLI-opt-in invariants, kept as history now that ADR-002 supersedes part of them.",
      ),
      doc(
        "adr-003-search-v3",
        "ADR-003: Search V3 Architecture",
        "docs/ADR-003-search-v3-architecture.md",
        "The Tantivy, semantic and hybrid design track for Search V3, kept as design history.",
      ),
    ],
  },
  {
    category: "Development",
    docs: [
      doc(
        "developer-guide",
        "Developer Guide",
        "docs/DEVELOPER_GUIDE.md",
        "Extending the console: adding screens, palette actions and keybindings, theme-aware styling, testing and invariants.",
      ),
      doc(
        "flags-registry",
        "Feature Flag Registry",
        "docs/FLAGS_REGISTRY.md",
        "The toggles, kill switches and knobs am flags reports, with where each value comes from and its default.",
      ),
      doc(
        "vision",
        "Product Vision",
        "docs/VISION.md",
        "The product direction the Rust rewrite was built toward: total auto, one console, robot mode and auto-setup.",
      ),
    ],
  },
];

export const specDocs: SpecDoc[] = specDocSections
  .flatMap(({ category, docs }) => docs.map((d) => ({ ...d, category })))
  .map((d, index) => ({ ...d, order: index + 1 }));

/**
 * The id the reader gives a heading, from its raw Markdown text. The sync script rewrites the
 * copies' anchor links to these ids, so a link into a section lands on it.
 */
export function specHeadingId(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/["']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const basename = (path: string) => path.split("/").at(-1)?.toLowerCase() ?? "";

/** Registered documents by the last segment of their file name, e.g. "operator_cookbook.md". */
const specDocByBasename = new Map(specDocs.map((d) => [basename(d.filename), d]));

/** The registered document a Markdown link points at (by file name), or null. */
export function resolveSpecDocFromHref(href: string): SpecDoc | null {
  const trimmed = href.trim();
  if (!trimmed) return null;

  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(trimmed)) {
    return null;
  }

  const withoutFragment = trimmed.split("#", 1)[0] ?? "";
  const withoutQuery = withoutFragment.split("?", 1)[0] ?? "";
  const name = basename(withoutQuery).trim();
  if (!name.endsWith(".md")) {
    return null;
  }

  return specDocByBasename.get(name) ?? null;
}

/** The public URL of a registered document's Markdown, with the link's fragment. */
export function toSpecDocPublicHref(href: string): string | null {
  const d = resolveSpecDocFromHref(href);
  if (!d) return null;

  const hashIndex = href.indexOf("#");
  const fragment = hashIndex >= 0 ? href.slice(hashIndex) : "";
  return `/spec-docs/${d.filename.split("/").map(encodeURIComponent).join("/")}${fragment}`;
}

/** The /spec-explorer deep link that opens a registered document at the link's fragment. */
export function toSpecExplorerHref(href: string): string | null {
  const d = resolveSpecDocFromHref(href);
  if (!d) return null;

  const url = new URL("/spec-explorer", "https://mcpagentmail.local");
  url.searchParams.set("doc", d.slug);
  url.searchParams.set("category", d.category);

  const fragment = href.split("#", 2)[1]?.trim();
  if (fragment) {
    url.hash = fragment;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
