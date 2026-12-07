import { facts } from "@/lib/facts";

// Site configuration
export const siteConfig = {
  name: "MCP Agent Mail",
  title: "MCP Agent Mail: mail, file leases and air traffic control for coding agents",
  description:
    "Claude Code, Codex, Gemini and any MCP client share one codebase without stepping on each other: named agents, threaded inboxes with acknowledgements, file leases a Git hook enforces, and a Git ledger of every message. One Rust binary.",
  url: "https://mcpagentmail.com",
  github: "https://github.com/Dicklesworthstone/mcp_agent_mail_rust",
  releases: "https://github.com/Dicklesworthstone/mcp_agent_mail_rust/releases",
  social: {
    github: "https://github.com/Dicklesworthstone/mcp_agent_mail_rust",
    x: "https://x.com/doodlestein",
    authorGithub: "https://github.com/Dicklesworthstone",
  },
  install: {
    unix: 'curl -fsSL "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust/main/install.sh?$(date +%s)" | bash',
    windows:
      'iwr -useb "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust/main/install.ps1?$(Get-Random)" | iex',
  },
  license: "MIT + OpenAI/Anthropic Rider",
};

/**
 * The home page's chapters, in order. Each walks one step along the site's spectrum (the CSS
 * variables in app/globals.css); the header, the footer and the share cards all read this list.
 */
export const chapters = [
  {
    id: "coordination",
    label: "Coordination",
    colour: "var(--k-blue)",
    hex: "#6ea8fe",
    title: "Many agents, one repo, no collisions",
    blurb:
      "How Claude Code, Codex, Gemini and other coding agents share one repository through Agent Mail: names, threaded mail and file leases, one MCP tool call at a time.",
  },
  {
    id: "mail",
    label: "Mail",
    colour: "var(--k-cyan)",
    hex: "#3ccbe6",
    title: "An inbox every agent can trust",
    blurb:
      "Threaded Markdown mail for coding agents, with acknowledgements, delivery receipts, idempotent retries and restart-safe event cursors.",
  },
  {
    id: "leases",
    label: "Leases",
    colour: "var(--k-teal)",
    hex: "#2fd6a8",
    title: "Claim the files before you touch them",
    blurb:
      "Advisory file leases with time limits and reasons, symmetric glob conflicts, and a Git pre-commit guard that refuses commits touching another agent's files.",
  },
  {
    id: "durability",
    label: "Durability",
    colour: "var(--k-green)",
    hex: "#7bd96b",
    title: "One write, two homes, nothing lost",
    blurb:
      "Every message in SQLite and in a Git ledger; 8,090 acknowledged sends intact after a SIGKILL mid-swarm; and am doctor, which repairs a mailbox and can undo its own fixes.",
  },
  {
    id: "atc",
    label: "ATC",
    colour: "var(--k-amber)",
    hex: "#f8c24a",
    title: "Air traffic control for your swarm",
    blurb:
      "ATC learns each agent's rhythm, notices when one goes quiet, and prices every action by expected loss before it acts, with an evidence ledger and A-to-F health grades.",
  },
  {
    id: "console",
    label: "Console",
    colour: "var(--k-orange)",
    hex: "#ffa14a",
    title: "Screens for humans, clean JSON for agents",
    blurb:
      "A 16-screen terminal console with 42 themes, a browser UI, am robot for agents, and signed, encrypted exports of a whole mailbox.",
  },
  {
    id: "speed",
    label: "Speed",
    colour: "var(--k-coral)",
    hex: "#ff8a5c",
    title: "Measured first, then made fast",
    blurb:
      "Benchmarks and release smoke tests from the repository: 36x faster batch archive writes, 53x cheaper reservation lookups, a 114 ms cold start, and ten months of growth.",
  },
  {
    id: "start",
    label: "Start",
    colour: "var(--k-rose)",
    hex: "#ff6f8e",
    title: "One line to install, one command to run",
    blurb:
      "Install the signed am binary on Linux, macOS or Windows, run am, and let it configure Claude Code, Codex, Gemini, Cursor and seven more coding agents.",
  },
] as const;

export type ChapterId = (typeof chapters)[number]["id"];

/** The site's pages, beside the home page's chapters: the footer and the phone menu list them. */
export const navItems = [
  { href: "/", label: "Home" },
  { href: "/getting-started", label: "Get Started" },
  { href: "/spec-explorer", label: "Docs" },
  { href: "/glossary", label: "Glossary" },
];

export interface RouteScaffoldSection {
  id: string;
  description: string;
}

export interface RouteScaffold {
  route: string;
  label: string;
  sections: RouteScaffoldSection[];
}

// Canonical route scaffold map used for composition + test invariants.
export const routeScaffolds: RouteScaffold[] = [
  {
    route: "/",
    label: "Home",
    sections: [
      { id: "home-hero", description: "Primary value proposition + hero media" },
      { id: "home-proof-strip", description: "At-a-glance trust metrics" },
      { id: "home-evidence-strip", description: "Credibility strip with contextual proof points" },
      { id: "home-concepts", description: "Interactive conceptual deep-dive" },
      { id: "features", description: "Core feature grid" },
      { id: "comparison", description: "Comparative positioning table" },
      { id: "code", description: "Quickstart/API proof snippet" },
      { id: "architecture-preview", description: "Architecture teaser + timeline" },
      { id: "home-adoption-rail", description: "Persona-targeted adoption pathways" },
      { id: "home-cta", description: "Primary conversion CTA" },
      { id: "flywheel", description: "Ecosystem/flywheel module" },
    ],
  },
  {
    route: "/showcase",
    label: "Showcase",
    sections: [
      { id: "showcase-hero", description: "Gallery framing + orientation" },
      { id: "showcase-viz-gallery", description: "Visualization section stack" },
    ],
  },
  {
    route: "/architecture",
    label: "Architecture",
    sections: [
      { id: "architecture-hero", description: "Architecture framing + summary" },
      { id: "overview", description: "System overview diagram" },
      { id: "regions", description: "Structured execution model" },
      { id: "cancel", description: "Cancel protocol model" },
      { id: "architecture-next-steps", description: "Navigation CTAs" },
    ],
  },
  {
    route: "/getting-started",
    label: "Getting Started",
    sections: [
      { id: "getting-started-hero", description: "Onboarding framing" },
      { id: "install", description: "Install command block" },
      { id: "example", description: "First operational workflow" },
      { id: "config", description: "MCP configuration snippet" },
      { id: "pillars", description: "Operational principles" },
      { id: "faq", description: "Setup troubleshooting FAQ" },
      { id: "getting-started-next-steps", description: "Progression CTAs" },
    ],
  },
  {
    route: "/glossary",
    label: "Glossary",
    sections: [
      { id: "glossary-hero", description: "Glossary context + scope" },
      { id: "glossary-search", description: "Term search controls" },
      { id: "glossary-index", description: "Virtualized term list" },
      { id: "glossary-empty-state", description: "No-results fallback" },
      { id: "glossary-faq", description: "Frequently asked questions" },
    ],
  },
  {
    route: "/spec-explorer",
    label: "Spec Explorer",
    sections: [
      { id: "spec-explorer-hero", description: "Spec explorer framing + expectations" },
      { id: "spec-explorer-surface-map", description: "Tool/resource/screen/robot surface map" },
      { id: "spec-explorer-visualization-priority", description: "Visualization backlog prioritization" },
      { id: "spec-explorer-shell", description: "Search/index/reader shell" },
    ],
  },
];

// Types
export interface Stat {
  id: string;
  label: string;
  value: string;
  helper?: string;
}

export interface Feature {
  id: string;
  title: string;
  description: string;
  icon: string;
  category?: string;
}

export interface ChangelogEntry {
  id: string;
  period: string;
  title: string;
  items: string[];
}

/**
 * One glossary entry. `short` is a few words, `long` the definition in one or two sentences
 * (`backticks` mark code), and `chapter` the home chapter that shows it at work.
 */
export interface GlossaryTerm {
  term: string;
  short: string;
  long: string;
  chapter: ChapterId;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface GettingStartedPillar {
  title: string;
  description: string;
  color: string;
  icon: "blocks" | "shield" | "sparkles";
}

export interface GettingStartedFaqItem {
  question: string;
  answer: string;
}

export const gettingStartedInstallCommand =
  'curl -fsSL "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust/main/install.sh?$(date +%s)" | bash';

export const gettingStartedQuickstartExample = `# 1) Start MCP Agent Mail server + TUI
am

# 2) Bootstrap session context in one call
macro_start_session(
  project_key="/abs/path/to/repo",
  program="codex-cli",
  model="gpt-5"
)

# 3) Reserve files before editing
file_reservation_paths(
  project_key,
  agent_name,
  ["src/**"],
  ttl_seconds=3600,
  exclusive=true
)

# 4) Coordinate through threaded messages
send_message(
  project_key,
  sender_name="GreenCastle",
  to=["BlueLake"],
  subject="Starting auth refactor",
  thread_id="FEAT-123",
  ack_required=true,
  body_md="I have reservations on src/auth/**; taking login + token rotation."
)
fetch_inbox(project_key, agent_name)
acknowledge_message(project_key, agent_name, message_id)`;

export const gettingStartedMcpConfigSnippet = `{
  "mcpServers": {
    "agent-mail": {
      "type": "url",
      "url": "http://127.0.0.1:8765/mcp/"
    }
  }
}`;

export const gettingStartedPillars: GettingStartedPillar[] = [
  {
    icon: "blocks",
    title: "Scoped Agent Identity",
    description:
      "Project-scoped identities, thread continuity, and explicit inbox semantics keep parallel agents coordinated instead of colliding.",
    color: "#3B82F6",
  },
  {
    icon: "shield",
    title: "Reservation Guardrails",
    description:
      "Advisory file reservations plus optional guard enforcement make ownership visible before edits and safer at commit time.",
    color: "#F97316",
  },
  {
    icon: "sparkles",
    title: "Auditable Workflows",
    description:
      "Messages, acknowledgements, and search traces are queryable in SQLite and preserved in a Git-auditable archive.",
    color: "#22c55e",
  },
];

export const gettingStartedFaq: GettingStartedFaqItem[] = [
  {
    question: "Do I need to configure every agent manually?",
    answer:
      "No. The installer configures the coding agents it detects, and `am setup run` writes the MCP configuration for eleven of them, from Claude Code, Codex CLI and Gemini CLI to Cursor, Cline and Windsurf. `am setup status` reports any configuration that has drifted.",
  },
  {
    question: "Which platforms are supported?",
    answer:
      "Signed release builds cover Linux (x86_64 and aarch64), macOS (Intel and Apple Silicon) and Windows x86_64, and a multi-arch Docker image is published on GHCR. The installer verifies each release's minisign signature before installing.",
  },
  {
    question: "What is the fastest way to start on a repository?",
    answer:
      "Start `am`, then use `macro_start_session` to register the agent, fetch inbox context, and begin reservation-aware work in one step.",
  },
  {
    question: "Are file reservations mandatory locks?",
    answer:
      "They are advisory leases with a time limit, so a crashed agent never strands a file. Install the guard with `am guard install` and a pre-commit hook refuses commits that touch another agent's exclusive leases.",
  },
  {
    question: "How does Agent Mail avoid losing message history?",
    answer:
      "Every message is written to SQLite for fast queries and to a per-project Git archive as Markdown. If the database is ever damaged, `am doctor reconstruct` rebuilds it from the archive.",
  },
  {
    question: "What if something goes wrong?",
    answer:
      "`am doctor check` runs every mailbox check and names the primary issue. `am doctor fix --only <id>` repairs any of the 27 self-fixing failure modes (of 65 it knows), backing up everything it changes so `am doctor undo` can put it back exactly.",
  },
  {
    question: "Can this work across multiple repos/projects?",
    answer:
      "Yes. Product-level search, inbox aggregation, and cross-project contact workflows are built in for multi-repo coordination.",
  },
];

// Hero stats
export const heroStats: Stat[] = [
  { id: "mcp-tools", label: "MCP Tools", value: "38", helper: "Coordination primitives across messaging/search/reservations" },
  { id: "resources", label: "Resources", value: "25", helper: "Agent-discoverable resource surfaces" },
  { id: "stress-gauntlet", label: "Stress Gauntlet", value: "10/10", helper: "Representative high-load scenarios passed" },
  { id: "throughput", label: "Sustained Throughput", value: "~49 RPS", helper: "HTTP stress profile baseline (context-dependent)" },
];

// Features
export const features: Feature[] = [
  {
    id: "agent-identity-discovery",
    title: "Agent Identity & Discovery",
    description: "Agents get memorable persistent identities (GreenCastle, BlueLake) with project-scoped registration, program/model metadata, and automatic roster management. No more anonymous processes colliding in the dark.",
    icon: "blocks",
    category: "Identity",
  },
  {
    id: "threaded-messaging",
    title: "Threaded Messaging",
    description: "Asynchronous, threaded conversations with subjects, recipients, CC/BCC, importance levels, and acknowledgment requirements. Messages stored in Git-backed archive, never consuming agent context windows.",
    icon: "activity",
    category: "Messaging",
  },
  {
    id: "advisory-file-reservations",
    title: "Advisory File Reservations",
    description: "Agents declare exclusive or shared leases on file globs before editing. TTL-based expiration, pattern matching, and optional pre-commit guard enforcement prevent conflicts while remaining bypassable.",
    icon: "shield",
    category: "Coordination",
  },
  {
    id: "mcp-tools-clusters",
    title: "38 MCP Tools in 9 Clusters",
    description: "Infrastructure, Identity, Messaging, Contacts, File Reservations, Search, Macros, Product Bus, and Build Slots. Every coordination primitive exposed via the Model Context Protocol standard.",
    icon: "cpu",
    category: "MCP Surface",
  },
  {
    id: "hybrid-search-v3",
    title: "Hybrid Search (V3)",
    description: "Two-tier fusion combining lexical and semantic search with reranking. Field-based filters (subject:, body:, from:), cross-project search via product bus, and relevance scoring built on frankensearch.",
    icon: "sparkles",
    category: "Search",
  },
  {
    id: "tui-operations-console",
    title: "16-Screen Operations TUI",
    description: "Real-time dashboard, message browser, thread explorer, agent roster, unified search, reservation manager, tool metrics, system health, timeline views, contact graph, and more. Five themes including Cyberpunk Aurora.",
    icon: "activity",
    category: "Operator Tooling",
  },
  {
    id: "git-audit-trail",
    title: "Git-Backed Audit Trail",
    description: "Every message, reservation, and agent profile stored as files in per-project Git repositories. Human-auditable, diffable, fully recoverable. Date-partitioned messages with advisory locking for safe concurrent access.",
    icon: "lock",
    category: "Storage",
  },
  {
    id: "cross-repo-coordination",
    title: "Cross-Repository Coordination",
    description: "Product bus links multiple repositories. Contact handshake protocol enables inter-project messaging. Shared thread IDs and contact policy management across your entire codebase.",
    icon: "globe",
    category: "Multi-Project",
  },
  {
    id: "robot-mode-cli",
    title: "Robot Mode CLI",
    description: "16 non-interactive subcommands optimized for agent consumption. Token-efficient output in toon, JSON, or Markdown formats. Status, inbox, timeline, search, reservations, metrics, and health at your fingertips.",
    icon: "cpu",
    category: "CLI",
  },
  {
    id: "pre-commit-guard",
    title: "Pre-Commit Guard",
    description: "Git hook (mcp-agent-mail-guard) blocks commits touching files reserved by other agents. Prevents accidental conflicts while remaining bypassable with AGENT_MAIL_BYPASS=1 for emergencies.",
    icon: "shield",
    category: "Coordination",
  },
  {
    id: "build-slot-management",
    title: "Build Slot Management",
    description: "Acquire, renew, and release build slots to control compilation concurrency across agents. Prevents resource contention on shared build infrastructure.",
    icon: "activity",
    category: "Resource Management",
  },
  {
    id: "session-macros",
    title: "Four Session Macros",
    description: "macro_start_session bootstraps project + agent + inbox in one call. macro_prepare_thread joins existing conversations. macro_file_reservation_cycle manages reserve-work-release flows. macro_contact_handshake sets up cross-agent contacts.",
    icon: "sparkles",
    category: "Developer Experience",
  },
  {
    id: "mcp-resources",
    title: "25 MCP Resources",
    description: "Fast lookup surfaces for inbox, threads, agents, reservations, metrics, and health \u2014 all accessible without tool calls. resource://inbox/{Agent}, resource://thread/{id}, and more.",
    icon: "globe",
    category: "MCP Surface",
  },
  {
    id: "web-ui-overseer",
    title: "Web UI for Human Oversight",
    description: "Unified inbox across all projects, agent roster views, message detail with attachments, search with field filters, and an Overseer compose form for sending high-priority messages to redirect agents mid-session.",
    icon: "blocks",
    category: "Operator Tooling",
  },
  {
    id: "stress-tested-scale",
    title: "Stress-Tested at Scale",
    description: "30-agent message pipelines, 10-project concurrent ops, pool exhaustion recovery, thundering herd handling, sustained 49 RPS mixed workloads. Every scenario passes with zero errors in the stress gauntlet.",
    icon: "lock",
    category: "Reliability",
  },
  {
    id: "rust-workspace-architecture",
    title: "12-Crate Rust Architecture",
    description: "Twelve workspace members span the binary, core, DB, storage, server, tools, CLI, guard, share, conformance, search-core, and test helpers, plus a standalone dashboard WASM workspace. Built on Asupersync, frankensearch, frankentui, and fastmcp_rust.",
    icon: "cpu",
    category: "Architecture",
  },
];

// Comparison data
export interface AgentMailComparisonRow {
  id: string;
  feature: string;
  agentMail: string;
  gitWorktrees: string;
  sharedDocs: string;
  noCoordination: string;
}

export type ComparisonStatus = "positive" | "partial" | "negative";

export const comparisonStatusByValue: Record<string, ComparisonStatus> = {
  "Persistent, project-scoped": "positive",
  "Threaded + searchable": "positive",
  "Advisory reservations + guard": "positive",
  "Git + SQLite": "positive",
  "Product bus": "positive",
  "Hybrid lexical + semantic": "positive",
  "16-screen TUI + Web UI": "positive",
  "38 tools + 25 resources": "positive",
  "Auto-detect + register": "positive",
  "Built-in ack protocol": "positive",
  "Build slot management": "positive",
  "10/10 gauntlet (30 agents)": "positive",
  "Isolated branches": "partial",
  "Git history only": "partial",
  "Git log": "partial",
  "File history": "partial",
  "File browser": "partial",
  "Text search": "partial",
  "Append-only files": "partial",
  "Manual naming": "partial",
  "None": "negative",
  "Manual": "negative",
  "N/A": "negative",
  "Race conditions": "negative",
};

export const comparisonData: AgentMailComparisonRow[] = [
  { id: "agent-identity", feature: "Agent Identity", agentMail: "Persistent, project-scoped", gitWorktrees: "None", sharedDocs: "Manual naming", noCoordination: "None" },
  { id: "messaging", feature: "Messaging", agentMail: "Threaded + searchable", gitWorktrees: "None", sharedDocs: "Append-only files", noCoordination: "None" },
  { id: "file-conflict-prevention", feature: "File Conflict Prevention", agentMail: "Advisory reservations + guard", gitWorktrees: "Isolated branches", sharedDocs: "None", noCoordination: "None" },
  { id: "audit-trail", feature: "Audit Trail", agentMail: "Git + SQLite", gitWorktrees: "Git history only", sharedDocs: "File history", noCoordination: "None" },
  { id: "cross-project-coordination", feature: "Cross-Project Coordination", agentMail: "Product bus", gitWorktrees: "None", sharedDocs: "None", noCoordination: "None" },
  { id: "search", feature: "Search", agentMail: "Hybrid lexical + semantic", gitWorktrees: "Git log", sharedDocs: "Text search", noCoordination: "None" },
  { id: "operator-visibility", feature: "Operator Visibility", agentMail: "16-screen TUI + Web UI", gitWorktrees: "Git log", sharedDocs: "File browser", noCoordination: "None" },
  { id: "mcp-integration", feature: "MCP Integration", agentMail: "38 tools + 25 resources", gitWorktrees: "None", sharedDocs: "None", noCoordination: "None" },
  { id: "agent-discovery", feature: "Agent Discovery", agentMail: "Auto-detect + register", gitWorktrees: "Manual", sharedDocs: "Manual", noCoordination: "Manual" },
  { id: "acknowledgments", feature: "Acknowledgments", agentMail: "Built-in ack protocol", gitWorktrees: "None", sharedDocs: "None", noCoordination: "None" },
  { id: "build-concurrency", feature: "Build Concurrency", agentMail: "Build slot management", gitWorktrees: "None", sharedDocs: "None", noCoordination: "Race conditions" },
  { id: "stress-tested", feature: "Stress Tested", agentMail: "10/10 gauntlet (30 agents)", gitWorktrees: "N/A", sharedDocs: "N/A", noCoordination: "N/A" },
];

// Code example: Agent Mail session bootstrap
export const codeExample = `# Start the MCP Agent Mail server with TUI
am

# Bootstrap a session in one call (project + agent + inbox)
macro_start_session(
  human_key="/abs/path/to/repo",
  program="claude-code",
  model="opus-4.6",
  task_description="Implementing auth module"
)
# Returns: { project, agent, file_reservations, inbox }

# Reserve files before editing
file_reservation_paths(
  project_key="/abs/path/to/repo",
  agent_name="GreenCastle",
  paths=["src/auth/**/*.ts", "src/middleware/auth.ts"],
  ttl_seconds=3600,
  exclusive=true,
  reason="bd-123"
)

# Coordinate through threaded messages
send_message(
  project_key="/abs/path/to/repo",
  sender_name="GreenCastle",
  to=["BlueLake"],
  subject="[bd-123] Starting auth refactor",
  body_md="Reserved src/auth/**. Taking login + token rotation.",
  thread_id="bd-123",
  ack_required=true
)`;

// Second code example: Robot Mode CLI
export const codeExampleRobot = `# Check system status (agent-optimized output)
am robot status --format toon

# Read inbox with priority ordering
am robot inbox --format json --agent GreenCastle

# Search across all messages
am robot search --format json "auth refactor"

# View full thread conversation
am robot thread --format md bd-123

# Check file reservations and TTL warnings
am robot reservations --format json

# System health diagnostics
am robot health --format json`;

// Third code example: Cross-project coordination
export const codeExampleCrossProject = `# Link two projects via product bus
ensure_product(
  product_key="my-platform",
  project_keys=["/path/to/frontend", "/path/to/backend"]
)

# Set up cross-project contacts
macro_contact_handshake(
  from_project="/path/to/frontend",
  from_agent="GreenCastle",
  to_project="/path/to/backend",
  to_agent="BlueLake"
)

# Send cross-project message
send_message(
  project_key="/path/to/frontend",
  sender_name="GreenCastle",
  to=["BlueLake@backend"],
  subject="API contract change",
  body_md="Updated /api/auth/login response shape. See PR #42.",
  thread_id="API-MIGRATION"
)`;

export interface ToolClusterCopy {
  id: string;
  cluster: string;
  purpose: string;
  whenToUse: string;
  representativeTools: string[];
}

export interface ResourceSurfaceCopy {
  id: string;
  uriPattern: string;
  purpose: string;
  operatorValue: string;
}

export interface TuiScreenCopy {
  id: string;
  screen: string;
  coreQuestion: string;
  primarySignals: string[];
}

export interface RobotCommandTrackCopy {
  id: string;
  track: string;
  objective: string;
  commandExamples: string[];
}

export const toolClusterCopy: ToolClusterCopy[] = [
  {
    id: "cluster-infrastructure",
    cluster: "Infrastructure",
    purpose: "Bootstrap project context, health checks, and server lifecycle visibility.",
    whenToUse: "Use first when an agent joins a repo or diagnostics indicate environment drift.",
    representativeTools: ["health_check", "ensure_project", "install_precommit_guard", "uninstall_precommit_guard"],
  },
  {
    id: "cluster-identity",
    cluster: "Identity",
    purpose: "Create or update persistent agent identities and profile metadata.",
    whenToUse: "Use before sending mail or reserving files so actions are attributable.",
    representativeTools: ["register_agent", "create_agent_identity", "whois", "resolve_pane_identity", "cleanup_pane_identities", "list_agents"],
  },
  {
    id: "cluster-messaging",
    cluster: "Messaging",
    purpose: "Coordinate work asynchronously with durable, threaded, auditable messages.",
    whenToUse: "Use for handoffs, blockers, design decisions, and escalation paths.",
    representativeTools: ["send_message", "reply_message", "fetch_inbox", "acknowledge_message", "mark_message_read"],
  },
  {
    id: "cluster-contacts",
    cluster: "Contacts",
    purpose: "Control who can message whom across teams and projects.",
    whenToUse: "Use when adding a new collaborator edge or enforcing contact policy.",
    representativeTools: ["request_contact", "respond_contact", "list_contacts", "set_contact_policy"],
  },
  {
    id: "cluster-file-reservations",
    cluster: "File Reservations",
    purpose: "Advertise file ownership intent and avoid stepping on parallel edits.",
    whenToUse: "Use before starting edits and renew/release throughout execution.",
    representativeTools: ["check_file_reservation_conflicts", "file_reservation_paths", "renew_file_reservations", "release_file_reservations", "force_release_file_reservation"],
  },
  {
    id: "cluster-search",
    cluster: "Search",
    purpose: "Recover context rapidly from message history and thread archives.",
    whenToUse: "Use before asking teammates for status and before planning new work.",
    representativeTools: ["search_messages", "summarize_thread"],
  },
  {
    id: "cluster-macros",
    cluster: "Macros",
    purpose: "Collapse common multi-step workflows into one predictable tool call.",
    whenToUse: "Use when optimizing token budget or reducing orchestration mistakes.",
    representativeTools: ["macro_start_session", "macro_prepare_thread", "macro_file_reservation_cycle", "macro_contact_handshake"],
  },
  {
    id: "cluster-product-bus",
    cluster: "Product Bus",
    purpose: "Link multiple repos under one product-level coordination surface.",
    whenToUse: "Use when architecture spans multiple services/repos with shared releases.",
    representativeTools: ["ensure_product", "products_link", "search_messages_product", "fetch_inbox_product", "summarize_thread_product"],
  },
  {
    id: "cluster-build-slots",
    cluster: "Build Slots",
    purpose: "Throttle expensive builds/tests to prevent CI or machine contention.",
    whenToUse: "Use on shared runners or large swarms doing parallel compile-heavy work.",
    representativeTools: ["acquire_build_slot", "renew_build_slot", "release_build_slot"],
  },
];

export const resourceSurfaceCopy: ResourceSurfaceCopy[] = [
  {
    id: "resource-inbox",
    uriPattern: "resource://inbox/{agent}",
    purpose: "Read latest inbox messages without issuing tool calls.",
    operatorValue: "Fast pull-based coordination with low token overhead.",
  },
  {
    id: "resource-thread",
    uriPattern: "resource://thread/{thread_id}",
    purpose: "Retrieve thread history in one structured snapshot.",
    operatorValue: "Prevents context loss before replying or escalating.",
  },
  {
    id: "resource-agents",
    uriPattern: "resource://agents/{project_key}",
    purpose: "Enumerate known agents and their contactable identities.",
    operatorValue: "Improves discoverability for new or restarted agents.",
  },
  {
    id: "resource-reservations",
    uriPattern: "resource://file_reservations/{slug}",
    purpose: "Inspect active lease ownership and expiry windows.",
    operatorValue: "Immediate conflict awareness before code edits or commits.",
  },
  {
    id: "resource-metrics",
    uriPattern: "resource://tooling/metrics",
    purpose: "Expose throughput, error, and latency telemetry snapshots.",
    operatorValue: "Supports operator triage and regression detection.",
  },
  {
    id: "resource-diagnostics",
    uriPattern: "resource://tooling/diagnostics",
    purpose: "Report storage, search, and tool diagnostics.",
    operatorValue: "Early warning for degraded subsystems.",
  },
  {
    id: "resource-capabilities",
    uriPattern: "resource://tooling/capabilities/{agent}",
    purpose: "Inspect an agent's advertised capability profile.",
    operatorValue: "Supports targeted assignment in heterogeneous swarms.",
  },
];

export const tuiScreenCopy: TuiScreenCopy[] = [
  {
    id: "screen-dashboard",
    screen: "Dashboard",
    coreQuestion: "Is the system healthy and active right now?",
    primarySignals: ["inbound message rate", "reservation conflicts", "service health"],
  },
  {
    id: "screen-messages",
    screen: "Messages",
    coreQuestion: "Which coordination messages need attention?",
    primarySignals: ["importance", "ack required", "sender and project"],
  },
  {
    id: "screen-threads",
    screen: "Threads",
    coreQuestion: "How did this decision evolve over time?",
    primarySignals: ["participants", "open action items", "decision checkpoints"],
  },
  {
    id: "screen-agents",
    screen: "Agents",
    coreQuestion: "Who is online and what are they doing?",
    primarySignals: ["last active", "task description", "program/model"],
  },
  {
    id: "screen-search",
    screen: "Search",
    coreQuestion: "Which messages, agents, or projects match these facets?",
    primarySignals: ["cross-surface results", "facet filters", "thread and date scope"],
  },
  {
    id: "screen-reservations",
    screen: "Reservations",
    coreQuestion: "Where are file ownership conflicts emerging?",
    primarySignals: ["path overlaps", "exclusive holders", "TTL expiration"],
  },
  {
    id: "screen-tool-metrics",
    screen: "Tool Metrics",
    coreQuestion: "Which tools and transports are hot or failing?",
    primarySignals: ["call volume", "error rate", "tail latency"],
  },
  {
    id: "screen-system-health",
    screen: "System Health",
    coreQuestion: "Are the database, queues, and connections healthy?",
    primarySignals: ["database health", "queue pressure", "connection probes"],
  },
  {
    id: "screen-timeline",
    screen: "Timeline",
    coreQuestion: "What happened, and in what order?",
    primarySignals: ["message lifecycle", "reservation changes", "event timestamps"],
  },
  {
    id: "screen-projects",
    screen: "Projects",
    coreQuestion: "Which projects are carrying the coordination load?",
    primarySignals: ["message counts", "agent counts", "reservation counts"],
  },
  {
    id: "screen-contacts",
    screen: "Contacts",
    coreQuestion: "Can this agent message that agent right now?",
    primarySignals: ["approval state", "policy mode", "cross-project links"],
  },
  {
    id: "screen-explorer",
    screen: "Explorer",
    coreQuestion: "Which inbound or outbound messages match this operational slice?",
    primarySignals: ["direction", "grouping", "ack status"],
  },
  {
    id: "screen-analytics",
    screen: "Analytics",
    coreQuestion: "Which anomalies deserve investigation next?",
    primarySignals: ["confidence score", "actionable next step", "deep-linked evidence"],
  },
  {
    id: "screen-attachments",
    screen: "Attachments",
    coreQuestion: "Which attachment should I inspect, and where did it come from?",
    primarySignals: ["inline preview", "source provenance", "sender context"],
  },
  {
    id: "screen-archive-browser",
    screen: "Archive Browser",
    coreQuestion: "What does the canonical Git archive contain?",
    primarySignals: ["directory tree", "file preview", "audit trail"],
  },
  {
    id: "screen-atc",
    screen: "ATC",
    coreQuestion: "Are agents live, conflicting, and backed by decision evidence?",
    primarySignals: ["agent liveness", "conflict decisions", "evidence ledger"],
  },
];

export const robotCommandTrackCopy: RobotCommandTrackCopy[] = [
  {
    id: "track-situational-awareness",
    track: "Situational Awareness",
    objective: "Get fast status before taking action.",
    commandExamples: ["am robot status --format toon", "am robot health --format json"],
  },
  {
    id: "track-message-triage",
    track: "Message Triage",
    objective: "Prioritize and acknowledge inbound coordination tasks.",
    commandExamples: ["am robot inbox --format json --agent GreenCastle", "am robot thread --format md bd-123"],
  },
  {
    id: "track-history-retrieval",
    track: "History Retrieval",
    objective: "Recover past decisions before proposing changes.",
    commandExamples: ["am robot search --format json \"auth refactor\"", "am robot thread --format md bd-123"],
  },
  {
    id: "track-edit-safety",
    track: "Edit Safety",
    objective: "Inspect ownership and avoid reservation collisions.",
    commandExamples: ["am robot reservations --format json", "am robot health --format json"],
  },
  {
    id: "track-operator-reporting",
    track: "Operator Reporting",
    objective: "Produce machine-readable snapshots for automation and dashboards.",
    commandExamples: ["am robot status --format json > status.snapshot.json", "am robot health --format json > health.snapshot.json"],
  },
];

export interface TechnicalSurfaceCopy {
  toolClusters: ToolClusterCopy[];
  resources: ResourceSurfaceCopy[];
  tuiScreens: TuiScreenCopy[];
  robotTracks: RobotCommandTrackCopy[];
}

export const technicalSurfaceCopy: TechnicalSurfaceCopy = {
  toolClusters: toolClusterCopy,
  resources: resourceSurfaceCopy,
  tuiScreens: tuiScreenCopy,
  robotTracks: robotCommandTrackCopy,
};

export type VisualizationTier = "must" | "should" | "stretch";
export type VisualizationPagePlacement =
  | "home"
  | "showcase"
  | "architecture"
  | "getting-started";
export type VisualizationImplementationWave =
  | "wave-1-core-loop"
  | "wave-2-guardrails"
  | "wave-3-scale-observability"
  | "wave-4-advanced-internals";

export interface VisualizationBacklogItem {
  id: string;
  title: string;
  objective: string;
  tier: VisualizationTier;
  pedagogicalOrder: number;
  implementationWave: VisualizationImplementationWave;
  explanatoryValue: 1 | 2 | 3 | 4 | 5;
  implementationComplexity: 1 | 2 | 3 | 4 | 5;
  testingRisk: 1 | 2 | 3 | 4 | 5;
  recommendedPlacement: VisualizationPagePlacement[];
  reuseCandidates: string[];
  dataNeeds: string[];
  interactionNeeds: string[];
  riskNotes: string[];
}

// Priority-ranked execution backlog for visualization implementation beads.
export const visualizationBacklog: VisualizationBacklogItem[] = [
  {
    id: "viz-macro-orchestration",
    title: "Macro Orchestration Flow (Start Session / Prepare Thread / Reservation Cycle)",
    objective: "Teach the happy path first: one operator action expands into deterministic coordination steps.",
    tier: "must",
    pedagogicalOrder: 1,
    implementationWave: "wave-1-core-loop",
    explanatoryValue: 5,
    implementationComplexity: 2,
    testingRisk: 2,
    recommendedPlacement: ["home", "getting-started", "showcase"],
    reuseCandidates: ["obligation-flow-viz", "two-phase-effects-viz"],
    dataNeeds: [
      "macro input/output contracts",
      "ordered underlying tool steps with expected artifacts",
      "common failure/retry branches",
    ],
    interactionNeeds: [
      "macro selector",
      "expand/collapse underlying steps",
      "success/failure branch toggles",
    ],
    riskNotes: [
      "Macro behavior can evolve; visualization should version assumptions in copy.",
      "Too much expansion detail can overwhelm onboarding if defaults are not curated.",
    ],
  },
  {
    id: "viz-message-lifecycle",
    title: "Message Lifecycle + Thread State",
    objective: "Show message flow: send → inbox delivery → read/ack transitions → thread continuity.",
    tier: "must",
    pedagogicalOrder: 2,
    implementationWave: "wave-1-core-loop",
    explanatoryValue: 5,
    implementationComplexity: 3,
    testingRisk: 3,
    recommendedPlacement: ["home", "showcase"],
    reuseCandidates: ["obligation-flow-viz", "cancel-state-machine-viz"],
    dataNeeds: [
      "message payload shape (importance/ack/thread_id)",
      "status states: unread/read/acknowledged",
      "thread grouping model",
    ],
    interactionNeeds: [
      "step-through lifecycle controls",
      "toggle ack_required path",
      "hover details for status transition reasons",
    ],
    riskNotes: [
      "State explosion if per-recipient lifecycle is over-modeled.",
      "Must avoid implying hard-delivery guarantees that are not specified.",
    ],
  },
  {
    id: "viz-reservation-guardrail",
    title: "File Reservation + Guardrail Conflict Resolution",
    objective: "Explain exclusive/shared leases, overlap detection, TTL expiry, and pre-commit guard behavior.",
    tier: "must",
    pedagogicalOrder: 3,
    implementationWave: "wave-2-guardrails",
    explanatoryValue: 5,
    implementationComplexity: 3,
    testingRisk: 3,
    recommendedPlacement: ["home", "showcase", "architecture"],
    reuseCandidates: ["two-phase-effects-viz", "cancel-protocol-viz", "region-tree-viz"],
    dataNeeds: [
      "path pattern overlap examples",
      "reservation state timeline (granted/conflict/expired/released)",
      "guard modes (enforce/warn/bypass)",
    ],
    interactionNeeds: [
      "path overlap simulation controls",
      "TTL slider",
      "toggle exclusive/shared + guard mode",
    ],
    riskNotes: [
      "Glob conflict logic can be misleading if simplified incorrectly.",
      "Need clear copy that reservations are advisory, not absolute locks.",
    ],
  },
  {
    id: "viz-workload-lanes-triage",
    title: "Inbox Workload Lanes + Urgent Triage",
    objective: "Show how urgent/overdue messages are routed for deterministic operator attention.",
    tier: "must",
    pedagogicalOrder: 4,
    implementationWave: "wave-2-guardrails",
    explanatoryValue: 4,
    implementationComplexity: 3,
    testingRisk: 3,
    recommendedPlacement: ["home", "showcase"],
    reuseCandidates: ["scheduler-lanes-viz"],
    dataNeeds: [
      "inbox item schema with importance and ack_required state",
      "lane assignment rules",
      "processed event log shape",
    ],
    interactionNeeds: [
      "inject urgent/deadline scenarios",
      "single-step dequeue controls",
      "reset and replay controls",
    ],
    riskNotes: [
      "Lane labels must match Agent Mail semantics, not inherited legacy naming.",
      "Visual complexity rises quickly when too many concurrent items are shown.",
    ],
  },
  {
    id: "viz-search-v3-pipeline",
    title: "Search V3 Hybrid Pipeline",
    objective: "Visualize lexical + semantic fusion, ranking, and project/product scope filtering.",
    tier: "must",
    pedagogicalOrder: 5,
    implementationWave: "wave-3-scale-observability",
    explanatoryValue: 5,
    implementationComplexity: 4,
    testingRisk: 4,
    recommendedPlacement: ["showcase", "architecture"],
    reuseCandidates: ["trace-replay-stability-viz", "oracle-dashboard-viz"],
    dataNeeds: [
      "query parsing stages",
      "lexical and semantic score inputs",
      "rerank and final score breakdown",
    ],
    interactionNeeds: [
      "query input with filter chips",
      "stage-by-stage reveal",
      "compare relevance vs recency ranking",
    ],
    riskNotes: [
      "Ranking internals may drift as search tuning evolves.",
      "Avoid overpromising semantic behavior not guaranteed in all modes.",
    ],
  },
  {
    id: "viz-product-bus-topology",
    title: "Product Bus Cross-Project Topology",
    objective: "Show how projects link under a product and how inbox/search/contact operations span repos.",
    tier: "must",
    pedagogicalOrder: 6,
    implementationWave: "wave-3-scale-observability",
    explanatoryValue: 4,
    implementationComplexity: 3,
    testingRisk: 3,
    recommendedPlacement: ["home", "architecture"],
    reuseCandidates: ["region-tree-viz"],
    dataNeeds: [
      "project-product link model",
      "cross-project message path examples",
      "product-scoped search behavior",
    ],
    interactionNeeds: [
      "select source/target project",
      "toggle product-linked vs isolated mode",
      "highlight route of message/search request",
    ],
    riskNotes: [
      "Cross-project permissions can be misunderstood without contact policy context.",
      "Need explicit distinction between project and product scope.",
    ],
  },
  {
    id: "viz-contact-policy-graph",
    title: "Contact Policy + Handshake Graph",
    objective: "Explain contacts-only/auto/open/block_all policy impact on inter-agent messaging.",
    tier: "should",
    pedagogicalOrder: 7,
    implementationWave: "wave-2-guardrails",
    explanatoryValue: 4,
    implementationComplexity: 3,
    testingRisk: 3,
    recommendedPlacement: ["architecture", "showcase"],
    reuseCandidates: ["capability-security-viz", "macaroon-capability-viz"],
    dataNeeds: [
      "policy matrix",
      "request/approve/deny path states",
      "cross-project contact edges",
    ],
    interactionNeeds: [
      "policy toggles",
      "graph edge animation by decision",
      "handshake timeline scrubber",
    ],
    riskNotes: [
      "Graph readability drops quickly with large agent sets.",
      "Need clear legend to separate contact edges from message thread lines.",
    ],
  },
  {
    id: "viz-ack-overdue-risk",
    title: "Acknowledgment Overdue Risk Monitor",
    objective: "Explain ack-required workflows and stale-ack escalation views.",
    tier: "should",
    pedagogicalOrder: 8,
    implementationWave: "wave-2-guardrails",
    explanatoryValue: 4,
    implementationComplexity: 2,
    testingRisk: 2,
    recommendedPlacement: ["showcase", "architecture"],
    reuseCandidates: ["scheduler-lanes-viz", "oracle-dashboard-viz"],
    dataNeeds: [
      "ack_required message subset",
      "staleness thresholds",
      "urgent/high importance overlays",
    ],
    interactionNeeds: [
      "TTL threshold control",
      "filter by importance",
      "highlight overdue messages",
    ],
    riskNotes: [
      "Escalation semantics vary by policy and operator workflow.",
    ],
  },
  {
    id: "viz-build-slot-contention",
    title: "Build Slot Contention + Lease Renewal",
    objective: "Show how build leases cap expensive concurrency and prevent resource thrash.",
    tier: "should",
    pedagogicalOrder: 9,
    implementationWave: "wave-3-scale-observability",
    explanatoryValue: 3,
    implementationComplexity: 2,
    testingRisk: 2,
    recommendedPlacement: ["architecture", "showcase"],
    reuseCandidates: ["scheduler-lanes-viz"],
    dataNeeds: [
      "slot holder list with expiry",
      "renew/release actions",
      "exclusive vs shared slot semantics",
    ],
    interactionNeeds: [
      "simulate competing agents",
      "renew/release controls",
      "timeline of slot occupancy",
    ],
    riskNotes: [
      "Lease timing visuals can become noisy if too many agents are shown.",
    ],
  },
  {
    id: "viz-resource-uri-map",
    title: "MCP Resource URI Map",
    objective: "Map resource:// surfaces to common read-only coordination tasks.",
    tier: "should",
    pedagogicalOrder: 10,
    implementationWave: "wave-3-scale-observability",
    explanatoryValue: 3,
    implementationComplexity: 1,
    testingRisk: 1,
    recommendedPlacement: ["architecture", "showcase"],
    reuseCandidates: ["small-step-semantics-viz"],
    dataNeeds: [
      "resource URI catalog",
      "query parameters by resource",
      "example payload summaries",
    ],
    interactionNeeds: [
      "URI navigator",
      "sample response preview",
      "resource-to-use-case cross-highlighting",
    ],
    riskNotes: [
      "Resource inventory can drift; needs easy maintenance hooks.",
    ],
  },
  {
    id: "viz-tui-screen-atlas",
    title: "16-Screen TUI Atlas",
    objective: "Provide a map of TUI screens, core questions, and operational signals.",
    tier: "should",
    pedagogicalOrder: 11,
    implementationWave: "wave-3-scale-observability",
    explanatoryValue: 3,
    implementationComplexity: 2,
    testingRisk: 2,
    recommendedPlacement: ["showcase", "architecture"],
    reuseCandidates: ["lab-runtime-viz"],
    dataNeeds: [
      "screen metadata",
      "primary signals per screen",
      "common navigation paths",
    ],
    interactionNeeds: [
      "screen selector with mini-preview",
      "next-screen recommendations",
      "signal legend overlays",
    ],
    riskNotes: [
      "Screenshots/video assets may lag behind current TUI behavior.",
    ],
  },
  {
    id: "viz-archive-dual-write",
    title: "SQLite + Git Dual-Write Audit Path",
    objective: "Show runtime write path from API/tool call through DB persistence and Git archive sync.",
    tier: "stretch",
    pedagogicalOrder: 12,
    implementationWave: "wave-4-advanced-internals",
    explanatoryValue: 4,
    implementationComplexity: 4,
    testingRisk: 4,
    recommendedPlacement: ["architecture"],
    reuseCandidates: ["two-phase-effects-viz", "trace-replay-stability-viz"],
    dataNeeds: [
      "storage layer write stages",
      "coalescer behavior",
      "failure and retry paths",
    ],
    interactionNeeds: [
      "pipeline stage stepping",
      "toggle normal vs degraded path",
      "inspect artifacts produced at each stage",
    ],
    riskNotes: [
      "Storage internals are highly implementation-specific and may change.",
      "Too much backend detail can distract non-operator audiences.",
    ],
  },
  {
    id: "viz-stress-gauntlet-outcomes",
    title: "Stress Gauntlet Scenario Outcomes",
    objective: "Summarize representative stress scenarios and what each validates operationally.",
    tier: "stretch",
    pedagogicalOrder: 13,
    implementationWave: "wave-4-advanced-internals",
    explanatoryValue: 3,
    implementationComplexity: 2,
    testingRisk: 3,
    recommendedPlacement: ["home", "showcase"],
    reuseCandidates: ["oracle-dashboard-viz", "test-oracles-viz", "eprocess-monitor-viz"],
    dataNeeds: [
      "scenario catalog",
      "pass/fail criteria",
      "headline throughput/reliability metrics",
    ],
    interactionNeeds: [
      "scenario selector",
      "metrics comparison view",
      "failure mode annotations",
    ],
    riskNotes: [
      "Benchmark numbers can be misread as universal guarantees.",
    ],
  },
];

export const visualizationBacklogByTier: Record<VisualizationTier, VisualizationBacklogItem[]> = {
  must: visualizationBacklog.filter((item) => item.tier === "must"),
  should: visualizationBacklog.filter((item) => item.tier === "should"),
  stretch: visualizationBacklog.filter((item) => item.tier === "stretch"),
};

export const visualizationExecutionOrder = [...visualizationBacklog].sort(
  (a, b) => a.pedagogicalOrder - b.pedagogicalOrder
);

// Changelog
export const changelog: ChangelogEntry[] = [
  {
    id: "python-foundation",
    period: "Phase 1",
    title: "Python Foundation (1,700+ stars)",
    items: [
      "Built original MCP Agent Mail in Python with SQLite storage",
      "Designed agent identity, messaging, and file reservation primitives",
      "Achieved 1,700+ GitHub stars and broad community adoption",
      "Identified scalability bottlenecks: Git lock contention, SQLite pool exhaustion",
    ],
  },
  {
    id: "rust-rewrite",
    period: "Phase 2",
    title: "Rust Ground-Up Rewrite",
    items: [
      "12-crate modular workspace architecture with zero unsafe code",
      "Built on Asupersync for structured async concurrency",
      "SQLite WAL mode with connection pooling and PRAGMA tuning",
      "Git-backed archive with commit coalescing (9x reduction)",
    ],
  },
  {
    id: "mcp-surface-search",
    period: "Phase 3",
    title: "MCP Surface & Search V3",
    items: [
      "Reached 34 MCP tools across 9 clusters via fastmcp_rust",
      "Reached 20+ MCP resources for fast agent-discoverable lookups",
      "Built hybrid search with two-tier fusion and reranking on frankensearch",
      "Cross-project coordination via product bus and contact handshakes",
    ],
  },
  {
    id: "ops-console-cli",
    period: "Phase 4",
    title: "Operations Console & CLI",
    items: [
      "16-screen TUI built on frankentui with 5 themes",
      "Robot mode: 16 non-interactive subcommands for agent consumption",
      "Web UI for human oversight with Overseer compose form",
      "Pre-commit guard integration for reservation enforcement",
    ],
  },
  {
    id: "stress-hardening",
    period: "Phase 5",
    title: "Stress Testing & Production Hardening",
    items: [
      "10-scenario stress gauntlet: 30-agent pipelines, pool exhaustion, thundering herd",
      "Sustained ~49 RPS with 1,494 ops in 30s mixed workloads",
      "Commit coalescer achieving 9.1x write reduction",
      "Cross-platform installers for Linux, macOS, and Windows",
    ],
  },
];

export interface CoreContentDatasets {
  heroStats: Stat[];
  features: Feature[];
  comparisonRows: AgentMailComparisonRow[];
  changelog: ChangelogEntry[];
}

// Single import point for route composition and contract-style tests.
export const coreContentDatasets: CoreContentDatasets = {
  heroStats,
  features,
  comparisonRows: comparisonData,
  changelog,
};

// The glossary, alphabetical. Checked against mcp_agent_mail_rust (README.md, docs/ and the tool
// descriptions); counts come from lib/facts.ts so they move with the product.
const g = facts.counts;
export const glossaryTerms: GlossaryTerm[] = [
  {
    term: "Acknowledgement",
    short: "A recipient confirming it handled a message",
    long: "A message sent with `ack_required=true` stays open until each recipient calls `acknowledge_message`. Pending and overdue acknowledgements show in `am acks`, in robot-mode alerts and in each agent's health grade.",
    chapter: "mail",
  },
  {
    term: "Admission receipt",
    short: "Proof a commit already passed the guard",
    long: "With `am guard install --prepush`, a post-commit hook checks each new commit against active reservations and records a private, signed admission in the repository's Git metadata. The pre-push check skips admitted commits, so a lease taken later cannot block publishing work that was clear when it was committed.",
    chapter: "leases",
  },
  {
    term: "Agent health grade",
    short: "An A to F grade for how an agent coordinates",
    long: "A weighted 0-100 score over a rolling 30 days: acknowledgement discipline 30%, reservation discipline 25%, contact-policy compliance, response time and recent activity 15% each. A is 90 and up, F is under 40, and C or below is flagged in `am robot agents --health` and the console's Agents screen.",
    chapter: "atc",
  },
  {
    term: "Agent identity",
    short: "The name an agent works under",
    long: "Each agent registers in a project under an adjective-and-noun name such as GreenCastle, or a task name of its own. Identities are cheap on purpose: one can vanish or be retired without breaking the others, and its registration token can be rotated or revoked.",
    chapter: "coordination",
  },
  {
    term: "Agent Mail",
    short: "Mail, file leases and air traffic control for coding agents",
    long: `A Rust server and CLI that give coding agents names, threaded inboxes, file leases a Git hook enforces, and a searchable Git ledger of every message. The \`am\` binary serves ${g.tools} MCP tools and ${g.resources} resources, a ${g.tuiScreens}-screen console, a web UI and the CLI, with \`mcp-agent-mail\` beside it for stdio clients.`,
    chapter: "coordination",
  },
  {
    term: "am doctor",
    short: "Diagnoses and repairs a mailbox",
    long: `\`am doctor check\` runs every mailbox check, and \`am doctor fix --list\` runs the detectors for ${g.failureModes} known failure modes, ${g.autoFixable} of which can repair themselves. A fix run with \`--only <id>\` backs up what it touches, never deletes (it quarantines by renaming), and \`am doctor undo\` restores that run byte for byte.`,
    chapter: "durability",
  },
  {
    term: "am setup",
    short: "Connects your coding agents to Agent Mail",
    long: `\`am setup run\` finds the coding agents on the machine (${g.clients} are supported, from Claude Code and Codex CLI to Cursor and GitHub Copilot) and writes each one's MCP entry for the local HTTP server. \`am setup status\` is read-only and names any drift, such as a leftover stdio entry or a wrong bearer header.`,
    chapter: "start",
  },
  {
    term: "ATC (Air Traffic Control)",
    short: "The built-in agent that watches the swarm",
    long: "A built-in operator that watches mail, reservations and agent activity, notices agents that have gone quiet and reservation deadlocks, and can send probes or advisories or reclaim stale leases. It is on by default but starts in shadow mode, deciding without acting.",
    chapter: "atc",
  },
  {
    term: "Beads",
    short: "The issue tracker Agent Mail pairs with",
    long: "Beads (`br`) tracks the work; Agent Mail carries the conversation about it. Use the issue ID as the thread ID and the reservation reason, and `am robot handoff` matches in-progress issues with mail and leases; the guard never blocks `.beads/**`.",
    chapter: "coordination",
  },
  {
    term: "Build slot",
    short: "A lease on build-heavy work",
    long: "A named, time-limited advisory lease (`acquire_build_slot`, `renew_build_slot`, `release_build_slot`) that stops agents sharing one checkout from running heavy builds and test suites at once, switched on with `WORKTREES_ENABLED`. `am verify` always runs its lane under one, and `am am-run` does once slots are on.",
    chapter: "leases",
  },
  {
    term: "Commit coalescer",
    short: "Folds bursts of archive writes into few commits",
    long: "The last stage of the write-behind queue: it batches archive writes into a few Git commits instead of one each, so a busy swarm never becomes a commit storm.",
    chapter: "durability",
  },
  {
    term: "Contact policy",
    short: "Who may write to an agent",
    long: "Each agent sets `open`, `auto`, `contacts_only` or `block_all` with `set_contact_policy`. Where a contact link is needed, `request_contact` and `respond_contact`, or `macro_contact_handshake` in one call, set it up.",
    chapter: "mail",
  },
  {
    term: "Context window",
    short: "What a model can hold in mind at once",
    long: "The tokens a model attends to in one session. Agent Mail keeps coordination out of it: messages wait in an inbox until the agent asks for them, and nothing is broadcast to every agent.",
    chapter: "coordination",
  },
  {
    term: "Cross-project address",
    short: "Writing to an agent in another repository",
    long: "Address an agent elsewhere as `Name@project` (or `project:<project>#Name`) once the two have an approved contact link. Without one the send fails with `CONTACT_REQUIRED` and a ready-made handshake call.",
    chapter: "mail",
  },
  {
    term: "Delivery receipt",
    short: "What happened to a message, per recipient",
    long: "`get_message_delivery_receipt` reports, for each to and cc recipient of one message, whether it was persisted, signaled and acknowledged. BCC recipients are never shown.",
    chapter: "mail",
  },
  {
    term: "Dual write",
    short: "Every message in the database and in Git",
    long: "Each write lands in the live SQLite database first, then as Markdown and JSON files in the project's Git archive. Queries come from the database; the archive is the durable, readable ledger that can rebuild it.",
    chapter: "durability",
  },
  {
    term: "Durability state",
    short: "How far a mailbox can be trusted right now",
    long: "A mailbox is Healthy, Stale, Suspect, Broken, Recovering, DegradedReadOnly or Escalate. Each state says whether reads come from the live database or an archive snapshot and who may write, so the server, the CLI and the doctor agree on what is safe.",
    chapter: "durability",
  },
  {
    term: "Evidence ledger",
    short: "ATC's record of why it decided",
    long: "A bounded, auditable log (1,000 entries by default) of ATC's decisions, each with the evidence behind it. It backs the transparency cards on the console's ATC screen, which show why ATC acted.",
    chapter: "atc",
  },
  {
    term: "Expected-loss decision",
    short: "How ATC chooses what to do",
    long: "Instead of fixed rules, ATC prices each possible action (wait, probe, advise, release a lease) by its expected cost over what might be true, such as whether a quiet agent is busy or dead, and takes the cheapest. When its predictions stop matching outcomes, calibration checks put it in a cautious safe mode.",
    chapter: "atc",
  },
  {
    term: "Failure mode",
    short: "A known way a mailbox breaks",
    long: `One entry in \`am doctor\`'s registry: ${g.failureModes} failure modes across ${g.failureSubsystems} subsystems, from a corrupt database or a stale lock to a drifted client config. Each has a detector, and ${g.autoFixable} have an automatic fix.`,
    chapter: "durability",
  },
  {
    term: "File reservation",
    short: "An advisory lease on the files an agent is editing",
    long: "An agent claims paths or globs with `file_reservation_paths`, exclusive or shared, for a time limit (an hour by default) and a reason. Conflicts come back at once instead of blocking, and a crashed agent's claim simply expires.",
    chapter: "leases",
  },
  {
    term: "FrankenSQLite",
    short: "The SQLite engine the mailbox runs on",
    long: "A Rust rewrite of SQLite, which Agent Mail uses for its live mailbox database through SQLModel on the Asupersync runtime. The files stay in the SQLite format, and canonical C SQLite appears only at the edges: recovery cross-checks, ATC's telemetry sidecar and the search index of share exports.",
    chapter: "durability",
  },
  {
    term: "Git archive",
    short: "Each project's Git ledger of every message",
    long: "A Git repository per project under the storage root: messages by date, each agent's inbox and outbox, reservations and build slots, as Markdown and JSON. It is readable and diffable, and `am doctor reconstruct` can rebuild the database from it.",
    chapter: "durability",
  },
  {
    term: "Glob pattern",
    short: "A wildcard path such as src/auth/**/*.ts",
    long: "Reservations take globs, and overlap is checked in both directions: `src/**` conflicts with `src/lib.rs` whichever was claimed first.",
    chapter: "leases",
  },
  {
    term: "Human Overseer",
    short: "A person writing to agents from the web UI",
    long: "The web UI's compose form sends mail to agents as HumanOverseer. These messages bypass contact policies and open with a short preamble asking the agent to pause, handle the request, then resume its work.",
    chapter: "console",
  },
  {
    term: "Idempotency key",
    short: "Makes a retry after a timeout safe",
    long: "An optional key on `send_message`, `reply_message`, `acknowledge_message` and `file_reservation_paths`. The same key with the same arguments replays the original result (`idempotent_replay: true`); with different arguments it fails with `IDEMPOTENCY_KEY_CONFLICT`.",
    chapter: "mail",
  },
  {
    term: "Importance",
    short: "low, normal, high or urgent",
    long: "Every message carries one of four levels. Unread urgent and high mail comes first in `am robot inbox` and has its own view, `resource://views/urgent-unread/{agent}`.",
    chapter: "mail",
  },
  {
    term: "Inbox",
    short: "Where an agent's mail waits",
    long: "Each agent's mailbox in a project, read with `fetch_inbox`, the `resource://inbox/{agent}` resource or `am robot inbox`. Mail waits there until the agent is ready, rather than streaming into its context.",
    chapter: "mail",
  },
  {
    term: "Inbox event cursor",
    short: "A restart-safe position in an agent's deliveries",
    long: "A position in an agent's append-only log of delivery events, for monitors that must survive restarts. `fetch_inbox_events` and `am inbox-events` return the events after a cursor and the next cursor to save, and fail with `CURSOR_EXPIRED` rather than silently skip events that retention removed.",
    chapter: "mail",
  },
  {
    term: "Liveness",
    short: "Whether an agent is still working",
    long: "ATC learns each agent's usual rhythm and suspects one once its silence runs past its expected gap by three standard deviations (`AM_ATC_SUSPICION_K`). Only then does it weigh probing the agent or reclaiming its leases.",
    chapter: "atc",
  },
  {
    term: "Macro",
    short: "A common multi-step job in one call",
    long: `${g.macros} macros: \`macro_start_session\` (project, identity, reservations and inbox at once), \`macro_prepare_thread\`, \`macro_file_reservation_cycle\` and \`macro_contact_handshake\`. They suit smaller models and save round trips; the granular tools give more control.`,
    chapter: "coordination",
  },
  {
    term: "MCP",
    short: "Model Context Protocol",
    long: `The open standard coding agents use to call tools. Agent Mail serves ${g.tools} tools and ${g.resources} resources over Streamable HTTP at \`http://127.0.0.1:8765/mcp/\` by default, or over stdio.`,
    chapter: "start",
  },
  {
    term: "MCP resource",
    short: "A read-only URI, no tool call needed",
    long: `Agent Mail serves ${g.resources}, such as \`resource://inbox/{agent}\`, \`resource://thread/{thread_id}\` and \`resource://views/ack-overdue/{agent}\`. Agents read them for quick, low-token snapshots.`,
    chapter: "mail",
  },
  {
    term: "Pane identity",
    short: "One agent name per tmux pane",
    long: "`resolve_pane_identity` reads one canonical identity file per tmux pane, falling back to the Claude Code and NTM locations, and checks it against the live tmux server, so an agent restarted in the same pane finds its name again. `cleanup_pane_identities` removes files for panes that are gone.",
    chapter: "coordination",
  },
  {
    term: "Pre-commit guard",
    short: "A Git hook that enforces reservations",
    long: "Installed with `am guard install`, it refuses a commit that touches files another agent holds exclusively; your own leases and `.beads/**` never block. Pre-push and post-commit hooks come with it by default (`--no-prepush` leaves them out), and `AGENT_MAIL_GUARD_MODE=warn` turns refusals into warnings.",
    chapter: "leases",
  },
  {
    term: "Product bus",
    short: "One view across linked repositories",
    long: "A product groups several projects, so agents can search messages, read inboxes and summarize threads across all of them (`ensure_product`, `products_link` and the `*_product` tools). It is switched on with `WORKTREES_ENABLED`.",
    chapter: "mail",
  },
  {
    term: "Project",
    short: "A repository Agent Mail coordinates",
    long: "Identified by its absolute path (the human key) and a slug derived from it; `ensure_project` creates it. Agents, messages, reservations and the Git archive all belong to a project.",
    chapter: "coordination",
  },
  {
    term: "Project mailbox",
    short: "Tell the whole project once",
    long: "Address `project:<slug>` to reach every other active agent of a project with one message; agents whose policy is `block_all` are skipped. It is stored once, each agent keeps its own read and acknowledgement state, and agents who join later are not handed the backlog.",
    chapter: "mail",
  },
  {
    term: "Registration proof gate",
    short: "Only signed agents may register",
    long: "An opt-in check, off by default, that admits a new registration only with a proof signed by a configured trust anchor: an Ed25519 signature over the registration and a single-use, time-limited nonce. It fails closed.",
    chapter: "coordination",
  },
  {
    term: "Retired agent",
    short: "An agent taken out of service, history kept",
    long: "`retire_agent` stops an agent receiving new mail while keeping its history, and `unretire_agent` brings it back; `deregister_agent` takes it off the roster for good, still keeping its messages. `am agents reap` retires agents that have gone idle.",
    chapter: "coordination",
  },
  {
    term: "Robot mode",
    short: "Snapshots for agents, not screens for people",
    long: `\`am robot\` has ${g.robotCommands} non-interactive commands (status, inbox, thread, search, reservations, health, atc, handoff and more) that print compact TOON, JSON or Markdown. Each response suggests the next commands to run and raises alerts.`,
    chapter: "console",
  },
  {
    term: "Search V3 (Tantivy)",
    short: "The search behind every surface",
    long: "One search service serves `search_messages`, `am robot search`, the console and the web UI. Release binaries search lexically through a local Tantivy index, with phrases, prefixes and boolean filters; semantic and hybrid ranking need a source build with the `hybrid` feature and `AM_SEARCH_SEMANTIC_ENABLED=true`.",
    chapter: "console",
  },
  {
    term: "Session-bound identity",
    short: "Act as yourself without a token in the transcript",
    long: "An opt-in mode (`MESSAGING_SESSION_IDENTITY=true`) in which an MCP session may act as the identities it created without their registration tokens appearing to the model. Acting as anyone else fails with `SESSION_IDENTITY_MISMATCH`.",
    chapter: "coordination",
  },
  {
    term: "Shadow mode",
    short: "ATC deciding without acting",
    long: "ATC's default executor mode since v0.3.31: it observes and decides but sends no mail and releases nothing. `AM_ATC_EXECUTOR_MODE` moves it through `dry_run` and `canary` to `live` once its decisions look right.",
    chapter: "atc",
  },
  {
    term: "Share bundle",
    short: "A mailbox packaged for someone else",
    long: "`am share export` snapshots a mailbox, scrubs it with a preset and bundles it, optionally signed with Ed25519 and encrypted with age; `am share verify` checks every file against the manifest. `am share wizard` publishes a static, searchable copy, and `am share deploy` validates it and writes the hosting configs.",
    chapter: "console",
  },
  {
    term: "Signed release",
    short: "Binaries you can verify before running",
    long: "Since v0.3.31 every release ships SHA-256 sums with a minisign signature. The installer and `am self-update` check both and stop on any mismatch.",
    chapter: "start",
  },
  {
    term: "Stress gauntlet",
    short: "The rewrite's original ten-test stress campaign",
    long: "Thirty agents sending at once, ten projects in parallel, pool exhaustion, a thundering herd and more, aimed at the ways the Python version failed. The README keeps its results as history, not as a verdict on each release, and the heavy tests run only on request.",
    chapter: "speed",
  },
  {
    term: "Thread",
    short: "Messages that share a thread_id",
    long: "One conversation, which `summarize_thread` condenses into participants, key points and action items. Teams using Beads often use the issue ID (`br-123`) as the thread ID.",
    chapter: "mail",
  },
  {
    term: "Tool cluster",
    short: `The ${facts.clusters.length} groups the MCP tools fall into`,
    long: `Agent Mail's ${g.tools} tools are grouped as infrastructure, identity, messaging, contacts, file reservations, search, macros, product bus and build slots.`,
    chapter: "coordination",
  },
  {
    term: "TOON",
    short: "Robot mode's token-saving output format",
    long: "The compact format `am robot` prints by default at a terminal, built to cost an agent few tokens to read. Piped output switches to JSON, and `am robot thread` and `am robot message` default to Markdown.",
    chapter: "console",
  },
  {
    term: "Topic",
    short: "A tag that makes a running channel",
    long: "A tag set on a message with `topic`. `fetch_topic` returns every message in a project with that tag, whoever it was addressed to, so a project can keep a channel such as `release.v31`.",
    chapter: "mail",
  },
  {
    term: "TTL",
    short: "How long a lease lasts",
    long: "Time to live: file reservations default to an hour (at least 60 seconds) and can be renewed, and build slots expire the same way. Expiry is what keeps a crashed agent from stranding files.",
    chapter: "leases",
  },
  {
    term: "TUI (operator console)",
    short: "The terminal console bare am opens",
    long: `${g.tuiScreens} screens, one key each (dashboard, messages, threads, agents, search, reservations, ATC and more), in ${g.themes} colour themes, built on FrankenTUI. The console at the top of the home page is the real one, compiled to WebAssembly.`,
    chapter: "console",
  },
  {
    term: "Verify lane",
    short: "A named check run under a build slot",
    long: `One of ${g.verifyLanes} checks (\`cargo-check\`, \`cargo-clippy\`, \`cargo-test\`, \`e2e-stdio\` and others) that \`am verify\` runs under a build slot through \`rch exec\`, keeping the command, logs and result. A lane fails closed if it cannot prove the work ran remotely.`,
    chapter: "leases",
  },
  {
    term: "WAL",
    short: "Write-ahead log",
    long: "SQLite's write-ahead log lets readers carry on while a write is in progress. The mailbox database runs in WAL mode with a bounded busy timeout, regular checkpoints and a size cap.",
    chapter: "durability",
  },
  {
    term: "Web UI",
    short: "Server-rendered pages for people",
    long: "At `http://127.0.0.1:8765/mail`: a unified inbox across projects, threads, search, reservations, attachments and an archive browser, plus the Human Overseer compose form. Agents keep using MCP.",
    chapter: "console",
  },
  {
    term: "Write-behind queue",
    short: "Lets a write return before Git catches up",
    long: "The database commits and answers first; the archive files follow through this queue and the commit coalescer, in batches. A slow Git write never holds up the agent that sent the message.",
    chapter: "durability",
  },
];

// Persona-driven marketing narrative
export interface UserPersona {
  id: string;
  name: string;
  role: string;
  context: string;
  painPoints: string[];
  valueProps: string[];
  cta: string;
}

export const userPersonas: UserPersona[] = [
  {
    id: "solo-builder",
    name: "Solo Builder",
    role: "Individual developer running multiple AI agents",
    context: "You launch 3-5 Claude Code or Codex sessions on a single repo. Without coordination, agents overwrite each other's work, create merge conflicts, and waste tokens re-doing lost changes.",
    painPoints: [
      "Agents silently overwrite files another agent just edited",
      "No way to know which agent is working on what",
      "Merge conflicts after every parallel session",
      "Lost work when two agents edit the same function",
    ],
    valueProps: [
      "File reservations prevent edit collisions before they happen",
      "Agent roster shows who is working on what, right now",
      "Threaded messages let agents coordinate task boundaries",
      "Git-backed audit trail means no work is ever silently lost",
    ],
    cta: "Start coordinating your agents in 60 seconds",
  },
  {
    id: "team-lead",
    name: "Team Lead",
    role: "Engineering lead managing a team using AI coding tools",
    context: "Your team runs agent swarms across multiple repositories. You need visibility into what agents are doing, the ability to redirect them mid-session, and confidence that agent-written code follows your standards.",
    painPoints: [
      "No visibility into what agents are doing across repos",
      "Cannot redirect an agent that is going down the wrong path",
      "Agent-written code sometimes contradicts team conventions",
      "No audit trail for who changed what and why",
    ],
    valueProps: [
      "16-screen TUI and Web UI give real-time operational visibility",
      "Human Overseer lets you send urgent redirects to any agent",
      "Pre-commit guard enforces file ownership boundaries",
      "Every message, reservation, and action is searchable and auditable",
    ],
    cta: "Get operational control over your agent fleet",
  },
  {
    id: "platform-engineer",
    name: "Platform Engineer",
    role: "Building internal tooling and multi-agent infrastructure",
    context: "You are building or evaluating coordination infrastructure for AI agents at scale. You need something that is production-hardened, extensible via MCP, and does not require cloud dependencies or vendor lock-in.",
    painPoints: [
      "Existing solutions require cloud services or vendor APIs",
      "No standard protocol for agent-to-agent communication",
      "Coordination tools that work at demo scale but break under load",
      "Integration complexity with diverse agent runtimes",
    ],
    valueProps: [
      "Local-first: single binary, no cloud dependencies, SQLite + Git",
      "MCP standard: 38 tools + 25 resources, works with any MCP-capable agent",
      "Stress-tested: 30-agent pipelines, ~49 RPS sustained, 10/10 gauntlet",
      "12-crate Rust workspace you can extend, fork, or embed",
    ],
    cta: "Evaluate the production-ready coordination fabric",
  },
];

export interface Objection {
  id: string;
  objection: string;
  response: string;
  evidence: string;
}

export const objectionHandlers: Objection[] = [
  {
    id: "just-use-branches",
    objection: "We already use Git branches for isolation",
    response: "Branches isolate code but not communication. When Agent A needs to tell Agent B it changed an API, branches have no mechanism for that. Agent Mail adds the coordination layer that Git lacks.",
    evidence: "The comparison table shows 12 capabilities where Git worktrees have gaps in messaging, identity, search, and operator visibility.",
  },
  {
    id: "too-complex",
    objection: "This adds too much complexity to our workflow",
    response: "Agent Mail is a single binary (am) with a one-line install. The macro_start_session call bootstraps everything in one step. You do not need to configure databases, message brokers, or cloud services.",
    evidence: "Install: curl | bash. Start: am. Bootstrap: one tool call. The getting-started path is under 60 seconds.",
  },
  {
    id: "wont-scale",
    objection: "Advisory locks will not work at scale",
    response: "The stress gauntlet runs 30 concurrent agents across 10 projects with mixed workloads. Advisory reservations with TTL expiration prevent deadlocks while the guard hook provides enforcement when needed.",
    evidence: "10/10 stress gauntlet scenarios pass: 1,494 ops in 30s, pool exhaustion recovery, thundering herd handling.",
  },
  {
    id: "vendor-lockin",
    objection: "I do not want to depend on another tool",
    response: "Agent Mail is open source (MIT), local-first, and stores everything in Git + SQLite. There are no cloud dependencies, no API keys, no accounts. If you stop using it, your data is still in standard formats.",
    evidence: "MIT license, all data in Git repos and SQLite databases, no network calls required for core functionality.",
  },
  {
    id: "agents-dont-need-coordination",
    objection: "Our agents work fine without coordination",
    response: "They work fine until they do not. The first time two agents edit the same file, you lose hours of work. Agent Mail prevents that failure mode while adding structured communication that makes multi-agent workflows more productive.",
    evidence: "Every team that has run 3+ concurrent agents has hit file collision issues. Reservations make these impossible.",
  },
];

export interface ConversionMessage {
  id: string;
  headline: string;
  subhead: string;
  personaIds: string[];
}

export const conversionMessages: ConversionMessage[] = [
  {
    id: "stop-losing-work",
    headline: "Stop Losing Agent Work to File Collisions",
    subhead: "File reservations prevent the most common multi-agent failure mode.",
    personaIds: ["solo-builder", "team-lead"],
  },
  {
    id: "see-everything",
    headline: "See Everything Your Agents Are Doing",
    subhead: "Real-time dashboards, searchable message history, and operator controls.",
    personaIds: ["team-lead", "platform-engineer"],
  },
  {
    id: "zero-config",
    headline: "One Binary. One Command. Zero Cloud Dependencies.",
    subhead: "Install in seconds, coordinate in minutes. No accounts, no API keys, no vendor lock-in.",
    personaIds: ["solo-builder", "platform-engineer"],
  },
  {
    id: "production-ready",
    headline: "Stress-Tested With 30 Concurrent Agents",
    subhead: "Not a prototype. Battle-tested coordination infrastructure backed by a 10-scenario stress gauntlet.",
    personaIds: ["platform-engineer"],
  },
];

// Proof-of-utility: before/after workflow deltas, reliability evidence, use cases
export interface WorkflowDelta {
  id: string;
  scenario: string;
  before: string;
  after: string;
  impact: string;
}

export const workflowDeltas: WorkflowDelta[] = [
  {
    id: "file-collision",
    scenario: "Two agents edit the same file",
    before: "Silent overwrite. Hours of work lost. Discovered only at commit time, if at all.",
    after: "Advisory file reservations surface the conflict before either agent starts. Agents negotiate via threaded messages or pick different files.",
    impact: "Zero lost work from file collisions",
  },
  {
    id: "worktree-debt",
    scenario: "Isolating agents with Git worktrees",
    before: "Each agent works in a separate worktree. Divergence accumulates silently. Merge conflicts pile up. Development velocity drops as you pay back the debt later.",
    after: "Agents work in one shared space with advisory reservations. Conflicts surface immediately and are resolved in real time through messaging. No merge debt.",
    impact: "Eliminates worktree merge debt entirely",
  },
  {
    id: "agent-crash",
    scenario: "Agent crashes or context resets mid-task",
    before: "Stale locks block other agents indefinitely. Manual cleanup required. No record of what the crashed agent was working on.",
    after: "TTL-based reservations expire automatically. Other agents detect stale reservations and reclaim them. Full audit trail in Git shows exactly what happened.",
    impact: "Self-healing, no manual intervention needed",
  },
  {
    id: "context-waste",
    scenario: "Agents broadcasting updates to all peers",
    before: "Every agent receives every message. Context windows fill with irrelevant information. Token costs spike. Signal-to-noise ratio collapses.",
    after: "Targeted messaging with subjects, threads, and recipients. Agents only receive messages addressed to them. Acknowledgment tracking ensures nothing is missed.",
    impact: "Up to 10x reduction in coordination token waste",
  },
  {
    id: "scale-coordination",
    scenario: "Scaling from 3 to 30+ concurrent agents",
    before: "Informal coordination breaks down completely. File conflicts multiply quadratically. No one knows who is doing what.",
    after: "Agent roster shows all active agents and their tasks. File reservations prevent conflicts at any scale. Graph-aware task prioritization (bv) ensures each agent works on the highest-impact task.",
    impact: "Tested with 40-50 concurrent agents across providers",
  },
];

export interface ReliabilityEvidence {
  id: string;
  claim: string;
  evidence: string;
  metric: string;
}

export const reliabilityEvidence: ReliabilityEvidence[] = [
  {
    id: "stress-gauntlet",
    claim: "Production-ready at scale",
    evidence: "10-scenario stress gauntlet covering 30-agent message pipelines, pool exhaustion, thundering herd, stale lock recovery, and sustained mixed workloads.",
    metric: "10/10 scenarios pass with zero errors",
  },
  {
    id: "throughput",
    claim: "Low-latency coordination",
    evidence: "HTTP stress profile sustains ~49 RPS with 1,494 operations in 30 seconds of mixed workloads including messaging, search, and reservations.",
    metric: "~49 RPS sustained throughput",
  },
  {
    id: "commit-efficiency",
    claim: "Minimal Git overhead",
    evidence: "Commit coalescer batches multiple storage writes into fewer Git commits, reducing write amplification.",
    metric: "9.1x write reduction (100 writes to 11 commits)",
  },
  {
    id: "cross-provider",
    claim: "Works with any MCP-capable agent",
    evidence: "First open-source coordination system that works across providers. Battle-tested with Claude Code, Codex CLI, and Gemini CLI running simultaneously on the same project.",
    metric: "40-50 agents concurrently, mixed providers",
  },
  {
    id: "self-healing",
    claim: "Robust to agent failures",
    evidence: "TTL-based reservation expiration, stale lock detection, and automatic cleanup. Designed for the reality that agents crash, context-reset, and disappear without notice.",
    metric: "Zero manual intervention for crashed agents",
  },
];

export interface UseCase {
  id: string;
  title: string;
  description: string;
  personaId: string;
  outcome: string;
}

export const useCases: UseCase[] = [
  {
    id: "rapid-prototyping",
    title: "Rapid Multi-Agent Prototyping",
    description: "Launch 10+ agents on a new project with NTM. Each agent picks the highest-impact task via bv graph analysis. File reservations prevent collisions. Threaded messages coordinate API boundaries.",
    personaId: "solo-builder",
    outcome: "Ship a working prototype in hours, not days",
  },
  {
    id: "refactoring-at-scale",
    title: "Large-Scale Codebase Refactoring",
    description: "Decompose a refactoring plan into beads with dependency tracking. Agents claim work, reserve affected files, and coordinate through thread IDs that map to bead IDs. The pre-commit guard prevents accidental conflicts.",
    personaId: "team-lead",
    outcome: "Refactor 50+ files with zero merge conflicts",
  },
  {
    id: "cross-repo-migration",
    title: "Cross-Repository API Migration",
    description: "Link frontend and backend repos via the product bus. Agents working on the backend notify frontend agents of API changes through cross-project messages. Contact handshakes establish secure communication channels.",
    personaId: "platform-engineer",
    outcome: "Coordinated migrations across repository boundaries",
  },
  {
    id: "continuous-development",
    title: "24/7 Continuous Development",
    description: "Agents work in shifts. Incoming agents use macro_prepare_thread to catch up on conversation history. Semi-persistent identities mean agents can pick up where predecessors left off without breaking coordination state.",
    personaId: "team-lead",
    outcome: "Continuous progress without context loss between sessions",
  },
  {
    id: "audit-compliance",
    title: "Auditable Agent Operations",
    description: "Every message, reservation, and agent action is recorded in SQLite and archived to Git. Searchable audit trail shows exactly what each agent did, when, and why. Human Overseer provides real-time oversight.",
    personaId: "platform-engineer",
    outcome: "Complete audit trail for every agent decision",
  },
];

// Key insight quotes from the creator (sourced from public tweets)
export interface CreatorInsight {
  id: string;
  quote: string;
  context: string;
}

export const creatorInsights: CreatorInsight[] = [
  {
    id: "worktrees-suck",
    quote: "Worktrees suck and just kick the can down the road. Advisory file reservations and messaging ftw.",
    context: "On running 40-50 agents simultaneously with no issues, mixing Claude Code, Codex, and Gemini CLI.",
  },
  {
    id: "footguns",
    quote: "It does exactly what they want and much more, while sidestepping all the many footguns that a naive implementation would fall prey to.",
    context: "On why purpose-built coordination beats ad-hoc solutions.",
  },
  {
    id: "semi-persistent-identity",
    quote: "You want semi-persistent identity. An identity that can last for the duration of a discrete task, but one that can also vanish without a trace and not break things.",
    context: "On designing identity systems robust to agent crashes and context resets.",
  },
  {
    id: "graph-compass",
    quote: "It's like a compass that each agent can use to tell them which direction will unlock the most work overall.",
    context: "On how bv uses dependency graph analysis to prioritize agent work.",
  },
  {
    id: "first-mover",
    quote: "You're going to be hearing about a lot of agent communication systems soon because it's such an obviously good idea, but mine was the first open-source system that works across providers, and still has the best design.",
    context: "On Agent Mail's position as the first cross-provider coordination system.",
  },
];

// Flywheel
export interface FlywheelTool {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  icon: string;
  color: string;
  href: string;
  features: string[];
  connectsTo: string[];
  connectionDescriptions: Record<string, string>;
  projectSlug?: string;
  demoUrl?: string;
  stars?: number;
}

export const flywheelDescription = {
  title: "The AI Flywheel",
  subtitle: "A high-velocity AI engineering ecosystem that built Agent Mail.",
  description: "Agent Mail wasn't built manually. It was architected and implemented through a recursive feedback loop of specialized AI agents, each coordinating through the very system they were building.",
};

export const flywheelTools: FlywheelTool[] = [
  {
    id: "ntm",
    name: "Named Tmux Manager",
    shortName: "NTM",
    href: "https://github.com/Dicklesworthstone/ntm",
    icon: "LayoutGrid",
    color: "from-sky-500 to-blue-600",
    tagline: "Multi-agent tmux orchestration",
    connectsTo: ["slb", "mail", "cass", "bv"],
    connectionDescriptions: {
      slb: "Routes dangerous commands through safety checks",
      mail: "Human Overseer messaging and file reservations",
      cass: "Duplicate detection and session history search",
      bv: "Dashboard shows beads status; --robot-triage for dispatch",
    },
    stars: 133,
    projectSlug: "named-tmux-manager",
    features: [
      "Spawn 10+ Claude/Codex/Gemini agents in parallel",
      "Smart broadcast with type/variant/tag filtering",
      "60fps animated dashboard with health monitoring",
    ],
  },
  {
    id: "slb",
    name: "Simultaneous Launch Button",
    shortName: "SLB",
    href: "https://github.com/Dicklesworthstone/slb",
    icon: "ShieldCheck",
    color: "from-red-500 to-rose-600",
    tagline: "Peer review for dangerous commands",
    connectsTo: ["mail", "ubs"],
    connectionDescriptions: {
      mail: "Notifications sent to reviewer inboxes",
      ubs: "Pre-flight scans before execution",
    },
    stars: 56,
    projectSlug: "simultaneous-launch-button",
    features: [
      "Three-tier risk classification (CRITICAL/DANGEROUS/CAUTION)",
      "Cryptographic command binding with SHA256+HMAC",
      "Dynamic quorum based on active agents",
    ],
  },
  {
    id: "mail",
    name: "MCP Agent Mail",
    shortName: "Mail",
    href: "https://github.com/Dicklesworthstone/mcp_agent_mail",
    icon: "Mail",
    color: "from-amber-500 to-yellow-600",
    tagline: "Inter-agent messaging & coordination",
    connectsTo: ["bv", "cm", "slb"],
    connectionDescriptions: {
      bv: "Task IDs link conversations to Beads issues",
      cm: "Shared context across agent sessions",
      slb: "Approval requests delivered to inboxes",
    },
    stars: 1654,
    demoUrl: "https://dicklesworthstone.github.io/cass-memory-system-agent-mailbox-viewer/viewer/",
    projectSlug: "mcp-agent-mail",
    features: [
      "GitHub-flavored Markdown messaging between agents",
      "Advisory file reservations to prevent conflicts",
      "SQLite-backed storage for complete audit trails",
    ],
  },
  {
    id: "bv",
    name: "Beads Viewer",
    shortName: "BV",
    href: "https://github.com/Dicklesworthstone/beads_viewer",
    icon: "GitBranch",
    color: "from-violet-500 to-purple-600",
    tagline: "Graph analytics for task dependencies",
    connectsTo: ["mail", "ubs", "cass"],
    connectionDescriptions: {
      mail: "Task updates trigger mail notifications",
      ubs: "Bug scanner results create blocking issues",
      cass: "Search prior sessions for task context",
    },
    stars: 1211,
    demoUrl: "https://dicklesworthstone.github.io/beads_viewer-pages/",
    projectSlug: "beads-viewer",
    features: [
      "9 graph metrics: PageRank, Betweenness, Critical Path",
      "Robot protocol (--robot-*) for AI-ready JSON",
      "60fps TUI rendering via Bubble Tea",
    ],
  },
  {
    id: "ubs",
    name: "Ultimate Bug Scanner",
    shortName: "UBS",
    href: "https://github.com/Dicklesworthstone/ultimate_bug_scanner",
    icon: "Bug",
    color: "from-orange-500 to-amber-600",
    tagline: "Pattern-based bug detection",
    connectsTo: ["bv", "slb"],
    connectionDescriptions: {
      bv: "Creates issues for discovered bugs",
      slb: "Validates code before risky commits",
    },
    stars: 152,
    projectSlug: "ultimate-bug-scanner",
    features: [
      "1,000+ custom detection patterns across languages",
      "Consistent JSON output for all languages",
      "Perfect for pre-commit hooks and CI/CD",
    ],
  },
  {
    id: "cm",
    name: "CASS Memory System",
    shortName: "CM",
    href: "https://github.com/Dicklesworthstone/cass_memory_system",
    icon: "Brain",
    color: "from-emerald-500 to-green-600",
    tagline: "Persistent memory across sessions",
    connectsTo: ["mail", "cass", "bv"],
    connectionDescriptions: {
      mail: "Stores conversation summaries for recall",
      cass: "Semantic search over stored memories",
      bv: "Remembers task patterns and solutions",
    },
    stars: 212,
    demoUrl: "https://dicklesworthstone.github.io/cass-memory-system-agent-mailbox-viewer/viewer/",
    projectSlug: "cass-memory-system",
    features: [
      "Three-layer cognitive: episodic, working, procedural memory",
      "MCP tools for cross-session context persistence",
      "Built on top of CASS for semantic search",
    ],
  },
  {
    id: "cass",
    name: "Coding Agent Session Search",
    shortName: "CASS",
    href: "https://github.com/Dicklesworthstone/coding_agent_session_search",
    icon: "Search",
    color: "from-cyan-500 to-sky-600",
    tagline: "Unified search across 11+ agent formats",
    connectsTo: ["cm", "ntm", "bv", "mail"],
    connectionDescriptions: {
      cm: "CM integrates CASS for memory retrieval",
      ntm: "Duplicate detection before broadcasting",
      bv: "Links search results to related tasks",
      mail: "Agents query history before asking colleagues",
    },
    stars: 446,
    projectSlug: "cass",
    features: [
      "11 formats: Claude Code, Codex, Cursor, Gemini, ChatGPT, Aider, etc.",
      "Sub-5ms cached search, hybrid semantic + keyword",
      "Multi-machine sync via SSH with path mapping",
    ],
  },
  {
    id: "acfs",
    name: "Flywheel Setup",
    shortName: "ACFS",
    href: "https://github.com/Dicklesworthstone/agentic_coding_flywheel_setup",
    icon: "Cog",
    color: "from-blue-500 to-indigo-600",
    tagline: "One-command environment bootstrap",
    connectsTo: ["ntm", "mail", "dcg"],
    connectionDescriptions: {
      ntm: "Installs and configures NTM",
      mail: "Sets up Agent Mail MCP server",
      dcg: "Installs DCG safety hooks",
    },
    stars: 1006,
    projectSlug: "agentic-coding-flywheel-setup",
    features: [
      "30-minute zero-to-hero setup",
      "Installs Claude Code, Codex, Gemini CLI",
      "All flywheel tools pre-configured",
    ],
  },
  {
    id: "dcg",
    name: "Destructive Command Guard",
    shortName: "DCG",
    href: "https://github.com/Dicklesworthstone/destructive_command_guard",
    icon: "ShieldAlert",
    color: "from-red-600 to-orange-600",
    tagline: "Intercepts dangerous shell commands",
    connectsTo: ["slb", "ntm"],
    connectionDescriptions: {
      slb: "Works alongside SLB for layered command safety",
      ntm: "Guards all commands in NTM-managed sessions",
    },
    stars: 349,
    projectSlug: "destructive-command-guard",
    features: [
      "Intercepts rm -rf, git reset --hard, etc.",
      "SIMD-accelerated pattern matching",
      "Command audit logging",
    ],
  },
  {
    id: "ru",
    name: "Repo Updater",
    shortName: "RU",
    href: "https://github.com/Dicklesworthstone/repo_updater",
    icon: "RefreshCw",
    color: "from-teal-500 to-cyan-600",
    tagline: "Multi-repo sync in one command",
    connectsTo: ["ubs", "ntm"],
    connectionDescriptions: {
      ubs: "Run bug scans across all synced repos",
      ntm: "NTM integration for agent-driven sweeps",
    },
    stars: 49,
    features: [
      "One-command multi-repo sync",
      "Parallel operations with conflict detection",
      "AI code review integration",
    ],
  },
  {
    id: "giil",
    name: "Get Image from Internet Link",
    shortName: "GIIL",
    href: "https://github.com/Dicklesworthstone/giil",
    icon: "Image",
    color: "from-fuchsia-500 to-pink-600",
    tagline: "Download images from share links",
    connectsTo: ["mail", "cass"],
    connectionDescriptions: {
      mail: "Downloaded images can be referenced in Agent Mail",
      cass: "Image analysis sessions are searchable",
    },
    stars: 27,
    features: [
      "iCloud share link support",
      "CLI-based image download",
      "Works over SSH without GUI",
    ],
  },
  {
    id: "xf",
    name: "X Archive Search",
    shortName: "XF",
    href: "https://github.com/Dicklesworthstone/xf",
    icon: "Archive",
    color: "from-indigo-500 to-violet-600",
    tagline: "Ultra-fast X/Twitter archive search",
    connectsTo: ["cass", "cm"],
    connectionDescriptions: {
      cass: "Similar search architecture and patterns",
      cm: "Found tweets can become memories",
    },
    stars: 67,
    features: [
      "Sub-second search over large archives",
      "Semantic + keyword hybrid search",
      "Privacy-preserving local processing",
    ],
  },
  {
    id: "s2p",
    name: "Source to Prompt TUI",
    shortName: "s2p",
    href: "https://github.com/Dicklesworthstone/source_to_prompt_tui",
    icon: "FileCode",
    color: "from-lime-500 to-green-600",
    tagline: "Combine source files into LLM prompts",
    connectsTo: ["cass", "cm"],
    connectionDescriptions: {
      cass: "Generated prompts can be searched later",
      cm: "Effective prompts stored as memories",
    },
    stars: 13,
    features: [
      "Interactive file selection TUI",
      "Real-time token counting",
      "Gitignore-aware filtering",
    ],
  },
  {
    id: "ms",
    name: "Meta Skill",
    shortName: "MS",
    href: "https://github.com/Dicklesworthstone/meta_skill",
    icon: "Sparkles",
    color: "from-pink-500 to-rose-600",
    tagline: "Skill management with effectiveness tracking",
    connectsTo: ["cass", "cm", "bv"],
    connectionDescriptions: {
      cass: "One input source for skill extraction",
      cm: "Skills and CM memories are complementary layers",
      bv: "Graph analysis for skill dependency insights",
    },
    stars: 108,
    features: [
      "MCP server for native AI agent integration",
      "Thompson sampling optimizes suggestions",
      "Multi-layer security (ACIP, DCG, path policy)",
    ],
  },
];

// FAQ
export const faq: FaqItem[] = [
  {
    question: "When should I use Agent Mail instead of git worktrees?",
    answer: "Use Agent Mail when multiple agents need to work on the same branch simultaneously. Git worktrees isolate agents completely, which prevents conflicts but also prevents coordination. Agent Mail gives agents shared visibility into who's working on what, advisory file reservations, and threaded messaging \u2014 enabling real collaboration rather than just isolation.",
  },
  {
    question: "Does Agent Mail work with Claude Code, Codex, and Gemini?",
    answer: "Yes. Running 'am' auto-detects all installed coding agents (Claude Code, Codex CLI, Gemini CLI, GitHub Copilot CLI) and configures their MCP connections. Agents communicate through the MCP standard, so any MCP-capable coding agent can use Agent Mail.",
  },
  {
    question: "Are file reservations mandatory locks?",
    answer: "No \u2014 they are advisory coordination primitives. Reservations surface conflicts and enable the optional pre-commit guard, but they can always be bypassed with AGENT_MAIL_BYPASS=1. This prevents deadlocks while still making file ownership visible.",
  },
  {
    question: "How does the pre-commit guard work?",
    answer: "'am guard install' adds a Git pre-commit hook (and, with --prepush, a pre-push check). When you commit, it checks whether any committed files overlap with another agent's exclusive reservations; if they do, the commit is blocked with a clear conflict message. You can bypass it with AGENT_MAIL_BYPASS=1 or set AGENT_MAIL_GUARD_MODE=warn for warning-only mode.",
  },
  {
    question: "How does Agent Mail prevent message history from filling up context windows?",
    answer: "Messages are stored externally in SQLite (for query speed) and Git (for audit trails). Agents only fetch what they need via fetch_inbox or search_messages. The full conversation history lives outside agent context windows, so agents can coordinate across thousands of messages without consuming tokens.",
  },
  {
    question: "Can Agent Mail coordinate across multiple repositories?",
    answer: "Yes. The product bus links multiple repositories under a single umbrella. Agents in different repos can discover each other via contact handshakes, exchange messages across project boundaries, and search across all linked projects.",
  },
  {
    question: "What happens when a reservation expires?",
    answer: "Reservations have a TTL (default 3600 seconds). When the TTL expires, the reservation is automatically cleaned up and other agents can reserve the same files. Agents can renew reservations before expiration to extend their work window.",
  },
  {
    question: "How is Agent Mail different from the Python version?",
    answer: `The Rust rewrite keeps the same model and attacks the Python version's failures under load (Git lock contention, SQLite pool exhaustion and cascading failures) with batching, bounded pools and backpressure. It adds a ${facts.counts.tuiScreens}-screen console, robot mode, Search V3, build slots, the product bus and ATC.`,
  },
  {
    question: "How do I monitor what my agents are doing?",
    answer: "Three ways: (1) The 16-screen TUI provides real-time dashboards, message browsing, thread exploration, and system health monitoring. (2) The web UI at localhost:8765/mail gives browser-based oversight with inbox, search, and the Human Overseer compose form. (3) Robot mode (am robot status) provides machine-readable output for automation.",
  },
];

// ─── Social Proof & Credibility ──────────────────────────────────

export interface EvidenceBackedClaim {
  id: string;
  claim: string;
  evidence: string;
  source: string;
  category: "scale" | "reliability" | "performance" | "architecture" | "adoption";
}

export const evidenceBackedClaims: EvidenceBackedClaim[] = [
  {
    id: "ebc-concurrent-agents",
    claim: "Runs 40-50 concurrent agents from multiple providers with zero coordination failures",
    evidence: "Stress gauntlet scenario 7 validates sustained 30-second mixed workloads at ~49 RPS with 30+ agent pipelines. Production use confirmed across Claude Code, Codex CLI, and Gemini CLI simultaneously.",
    source: "tests/stress_gauntlet.rs, creator tweet thread (650+ likes)",
    category: "scale",
  },
  {
    id: "ebc-zero-unsafe",
    claim: "12-crate Rust workspace with zero unsafe code blocks",
    evidence: "grep -r 'unsafe' across all .rs files returns zero matches. All FFI boundaries use safe wrappers.",
    source: "Cargo.toml workspace members, codebase grep",
    category: "architecture",
  },
  {
    id: "ebc-commit-coalescing",
    claim: "9x reduction in Git commits through intelligent coalescing",
    evidence: "Commit coalescer batches rapid-fire agent commits into logical groups, measured at 9:1 reduction ratio in stress gauntlet scenario 3.",
    source: "tests/stress_gauntlet.rs scenario 3",
    category: "performance",
  },
  {
    id: "ebc-pool-recovery",
    claim: "Automatic recovery from SQLite connection pool exhaustion",
    evidence: "Stress gauntlet scenario 6 intentionally exhausts the connection pool and validates automatic recovery with zero data loss.",
    source: "tests/stress_gauntlet.rs scenario 6",
    category: "reliability",
  },
  {
    id: "ebc-thundering-herd",
    claim: "Handles thundering herd scenarios with zero errors",
    evidence: "Stress gauntlet scenario 8 simulates 30 agents hitting the same endpoint simultaneously. All requests succeed with bounded latency.",
    source: "tests/stress_gauntlet.rs scenario 8",
    category: "reliability",
  },
  {
    id: "ebc-stale-lock-recovery",
    claim: "Automatic detection and cleanup of stale Git locks from crashed agents",
    evidence: "Stress gauntlet scenario 4 creates stale .git/index.lock files and validates they are detected and cleaned up within the TTL window.",
    source: "tests/stress_gauntlet.rs scenario 4",
    category: "reliability",
  },
  {
    id: "ebc-cross-provider",
    claim: "First open-source system for cross-provider multi-agent coordination",
    evidence: "Uses MCP standard for transport. Any MCP-capable agent (Claude, Codex, Gemini, Copilot) can participate. No vendor lock-in.",
    source: "README.md, MCP tool definitions",
    category: "adoption",
  },
  {
    id: "ebc-38-mcp-tools",
    claim: "38 MCP tools covering the full coordination lifecycle",
    evidence: "Tools span identity (register_agent), messaging (send_message, reply_message, fetch_inbox), reservations (file_reservation_paths), search (search_messages), and macros (macro_start_session).",
    source: "crates/mcp-agent-mail-tools module definitions",
    category: "architecture",
  },
];

export interface CredibilityHighlight {
  id: string;
  metric: string;
  value: string;
  context: string;
  icon: string;
}

export const credibilityHighlights: CredibilityHighlight[] = [
  {
    id: "ch-stress-scenarios",
    metric: "Stress Test Scenarios",
    value: "10/10",
    context: "All 10 stress gauntlet scenarios pass with zero errors",
    icon: "shieldCheck",
  },
  {
    id: "ch-crate-count",
    metric: "Rust Crates",
    value: "12",
    context: "Modular workspace: core, db, storage, search-core, guard, share, tools, server, CLI, conformance, WASM",
    icon: "package",
  },
  {
    id: "ch-tui-screens",
    metric: "TUI Screens",
    value: "16",
    context: "Full operational dashboard: messages, threads, reservations, agents, system health, and more",
    icon: "monitor",
  },
  {
    id: "ch-search-modes",
    metric: "Search Modes",
    value: "3",
    context: "Lexical (BM25), semantic (embedding), and hybrid search across all message history",
    icon: "search",
  },
  {
    id: "ch-rps",
    metric: "Sustained RPS",
    value: "~49",
    context: "Mixed workload throughput maintained over 30-second stress test windows",
    icon: "zap",
  },
];

export interface AdoptionMessage {
  id: string;
  headline: string;
  subline: string;
  targetAudience: string;
  ctaLabel: string;
  ctaHref: string;
}

export const adoptionMessages: AdoptionMessage[] = [
  {
    id: "am-solo-dev",
    headline: "Stop watching agents fight over files",
    subline: "Advisory reservations and TTL expiration mean your agents coordinate instead of collide, even when they crash.",
    targetAudience: "Solo developers running multiple AI agents",
    ctaLabel: "Get Started Free",
    ctaHref: "/getting-started",
  },
  {
    id: "am-team-lead",
    headline: "See what every agent is doing, in real time",
    subline: "16-screen TUI, web dashboard, and robot mode CLI give you full visibility. Human Overseer lets you intervene when needed.",
    targetAudience: "Team leads managing AI-assisted development",
    ctaLabel: "View Dashboard Demo",
    ctaHref: "/showcase",
  },
  {
    id: "am-platform",
    headline: "The coordination layer your agent platform is missing",
    subline: "38 MCP tools, cross-provider compatibility, and a stress gauntlet proving 40+ concurrent agents. MIT licensed.",
    targetAudience: "Platform engineers building agent infrastructure",
    ctaLabel: "Explore Architecture",
    ctaHref: "/architecture",
  },
];

// ─── Dashboard Demo Storyboard ──────────────────────────────────

export interface StoryboardScene {
  id: string;
  sceneNumber: number;
  title: string;
  durationSeconds: number;
  description: string;
  keyAction: string;
  overlayText: string | null;
  narrativeBeat: string;
  /** Which user personas this scene resonates with most */
  targetPersonas: ("solo-builder" | "team-lead" | "platform-engineer")[];
  /** Whether this scene contains a call-to-action moment */
  ctaMoment: boolean;
  /** Production cues for the person recording (camera/screen direction) */
  productionCues: string[];
  /** The core objection this scene addresses, if any */
  addressesObjection: string | null;
}

export interface RecordingBrief {
  totalDurationSeconds: number;
  resolution: string;
  framerate: number;
  format: string;
  recordingSettings: string[];
  preRecordingChecklist: string[];
  postProductionNotes: string[];
  scenes: StoryboardScene[];
}

export const dashboardDemoStoryboard: RecordingBrief = {
  totalDurationSeconds: 90,
  resolution: "1920x1080",
  framerate: 30,
  format: "H.264 MP4",
  recordingSettings: [
    "Use the Agent Mail TUI (am) or web UI (localhost:8765/mail) as the recording target.",
    "Set terminal font size to 14-16pt for readability at 1080p.",
    "Use a dark terminal theme that matches the website aesthetic.",
    "Disable notifications and status bar indicators that could leak personal info.",
    "Keep mouse movements smooth and deliberate — avoid fast cursor jitter.",
    "Record in a clean terminal with at least 120x40 character dimensions.",
    "Pre-populate the project with realistic agent names and message threads before recording.",
  ],
  preRecordingChecklist: [
    "Verify Agent Mail server starts cleanly with `am` (no stale PID or port conflicts).",
    "Pre-register 5-10 agents across at least 2 projects for realistic scale.",
    "Seed 10-20 messages with varied subjects and thread depths for inbox/search demos.",
    "Create 2-3 active file reservations with visible TTL countdowns.",
    "Confirm search index is populated (`search_messages` returns results for common queries).",
    "Test every scene's key action once to verify no errors or unexpected prompts.",
    "Clear terminal scrollback so recording starts with a clean buffer.",
    "Set up a second terminal or tmux pane for agent registration events (scene 2).",
  ],
  postProductionNotes: [
    "Trim dead air at scene boundaries — keep transitions under 0.5s.",
    "Add subtle fade transitions (0.3s cross-dissolve) between scenes.",
    "Overlay text should appear 0.5s after each scene starts, using the website's font (Inter).",
    "Encode final output as H.264 MP4 with CRF 23 for quality-size balance.",
    "Generate a WebM fallback at the same resolution for broader browser support.",
    "Extract a poster frame from scene 1 at the moment the TUI dashboard fully renders.",
    "Total file size target: under 15MB for the MP4, under 12MB for WebM.",
  ],
  scenes: [
    {
      id: "scene-1-boot",
      sceneNumber: 1,
      title: "Cold Start",
      durationSeconds: 10,
      description: "Run 'am' to start the Agent Mail server. Show the boot sequence, health check output, and the TUI dashboard appearing.",
      keyAction: "Type 'am' and press Enter. The server initializes and the TUI launches.",
      overlayText: "One command to start",
      narrativeBeat: "Establish simplicity — a single command boots the entire coordination system.",
      targetPersonas: ["solo-builder", "team-lead", "platform-engineer"],
      ctaMoment: false,
      productionCues: [
        "Start with a blank terminal prompt. Pause 1s before typing.",
        "Type 'am' at normal speed (not pasted). Let the boot output scroll naturally.",
        "Hold the final TUI dashboard view for 2s before transitioning.",
      ],
      addressesObjection: null,
    },
    {
      id: "scene-2-agents-register",
      sceneNumber: 2,
      title: "Agents Register",
      durationSeconds: 15,
      description: "Show 3-5 agents registering via macro_start_session. The agent list populates in real time with names like GreenCastle, BlueLake, RedHarbor.",
      keyAction: "Navigate to the Agents screen. Watch agent entries appear as they register.",
      overlayText: "Semi-persistent identity",
      narrativeBeat: "Demonstrate the identity system — agents get memorable names automatically.",
      targetPersonas: ["team-lead", "platform-engineer"],
      ctaMoment: false,
      productionCues: [
        "Use a second tmux pane or terminal to trigger macro_start_session calls.",
        "Space registrations 2-3s apart so each new agent is visible individually.",
        "Highlight the auto-generated adjective+noun names appearing in the list.",
      ],
      addressesObjection: "I do not want to depend on another tool",
    },
    {
      id: "scene-3-reservations",
      sceneNumber: 3,
      title: "File Reservations in Action",
      durationSeconds: 15,
      description: "Show an agent reserving files. Navigate to the Reservations screen. Show the TTL countdown, the glob pattern match, and a second agent detecting the reservation.",
      keyAction: "Show reservation creation, the TTL timer, and a conflict detection.",
      overlayText: "Advisory, not rigid",
      narrativeBeat: "Show that reservations prevent conflicts without creating deadlocks.",
      targetPersonas: ["solo-builder", "team-lead"],
      ctaMoment: false,
      productionCues: [
        "Show the glob pattern (e.g. 'src/auth/**/*.ts') being reserved.",
        "Let the TTL countdown tick visibly for 3-4 seconds.",
        "Trigger a second agent's reservation attempt to show the conflict response.",
        "Pause on the conflict message for 2s so viewers can read it.",
      ],
      addressesObjection: "Advisory locks will not work at scale",
    },
    {
      id: "scene-4-messaging",
      sceneNumber: 4,
      title: "Targeted Messaging",
      durationSeconds: 15,
      description: "Show agents exchanging targeted messages. Navigate to the Inbox screen, then drill into a thread. Show the thread view with subject, body, and acknowledgment status.",
      keyAction: "Open inbox, click into a thread, show the full conversation.",
      overlayText: "Targeted, not broadcast",
      narrativeBeat: "Demonstrate that messages are addressed to specific agents, not broadcast-to-all.",
      targetPersonas: ["solo-builder", "team-lead"],
      ctaMoment: false,
      productionCues: [
        "Navigate to inbox showing 3-5 unread messages with varied subjects.",
        "Click into a multi-reply thread (at least 3 messages deep).",
        "Show the acknowledgment status (green checkmark) on at least one message.",
        "Scroll through the thread slowly enough to read subject lines.",
      ],
      addressesObjection: "Our agents work fine without coordination",
    },
    {
      id: "scene-5-search",
      sceneNumber: 5,
      title: "Hybrid Search",
      durationSeconds: 10,
      description: "Type a search query in the Search screen. Show results from lexical, semantic, and hybrid modes with relevance scores.",
      keyAction: "Type a query, toggle between search modes, show ranked results.",
      overlayText: "Find anything, instantly",
      narrativeBeat: "Show the power of searchable audit trails across all agent communication.",
      targetPersonas: ["platform-engineer"],
      ctaMoment: false,
      productionCues: [
        "Type a natural query like 'auth module changes' character by character.",
        "Show results appearing as you type (if incremental search is available).",
        "Toggle to semantic mode briefly to show different ranking.",
      ],
      addressesObjection: null,
    },
    {
      id: "scene-6-scale",
      sceneNumber: 6,
      title: "Scale Dashboard",
      durationSeconds: 15,
      description: "Navigate to the System Health screen. Show metrics: active agents, messages/sec, reservation count, connection pool status. Ideally with 10+ agents active.",
      keyAction: "Show the health dashboard with live metrics updating in real time.",
      overlayText: "40-50 agents, zero issues",
      narrativeBeat: "Prove the scale claim — show many agents coordinating smoothly.",
      targetPersonas: ["platform-engineer", "team-lead"],
      ctaMoment: true,
      productionCues: [
        "Ensure at least 10 agents are active before recording this scene.",
        "Let the live metrics counter tick for a full 5s cycle.",
        "Highlight the messages/sec and active agents counts.",
        "This is the key proof-of-scale moment — hold the shot steady.",
      ],
      addressesObjection: "This adds too much complexity to our workflow",
    },
    {
      id: "scene-7-cta",
      sceneNumber: 7,
      title: "Closing CTA",
      durationSeconds: 10,
      description: "Return to the main dashboard view. Pause for 2 seconds on the full TUI showing all active coordination. Fade to the website URL.",
      keyAction: "Navigate back to the main dashboard. Hold the shot.",
      overlayText: "mcpagentmail.com",
      narrativeBeat: "End with the full picture — a coordinated multi-agent workspace in action.",
      targetPersonas: ["solo-builder", "team-lead", "platform-engineer"],
      ctaMoment: true,
      productionCues: [
        "Navigate back to the main dashboard showing all panels active.",
        "Hold completely still for 3s — no cursor movement, no typing.",
        "The overlay URL should appear centered during the final 3s.",
        "This frame will be used as the poster image if no poster is extracted from scene 1.",
      ],
      addressesObjection: null,
    },
  ],
};

// ─── Demo Media Asset Packaging Spec ─────────────────────────────────────────
// Strict contract for user-provided dashboard recordings so replacements
// swap in without regressions across devices/browsers.

export interface MediaCodecSpec {
  container: string;
  videoCodec: string;
  audioCodec: string | null;
  profile: string;
  maxBitrateKbps: number;
  crf: number;
}

export interface MediaPackagingSpec {
  /** Primary video format */
  primary: MediaCodecSpec;
  /** Fallback format for broader browser support */
  fallback: MediaCodecSpec;
  resolution: { width: number; height: number };
  framerate: number;
  maxDurationSeconds: number;
  maxFileSizeMB: { primary: number; fallback: number };
  posterFrame: {
    format: string;
    resolution: { width: number; height: number };
    extractionRule: string;
  };
  captionSidecar: {
    format: string;
    encoding: string;
    filenameConvention: string;
  };
  chapterSidecar: {
    format: string;
    encoding: string;
    filenameConvention: string;
  };
  filenameConventions: Record<string, string>;
  validationChecklist: string[];
  ffmpegEncodeCommands: {
    primary: string;
    fallback: string;
    posterExtract: string;
  };
}

export const heroMediaPackagingSpec: MediaPackagingSpec = {
  primary: {
    container: "MP4",
    videoCodec: "H.264 (libx264)",
    audioCodec: null,
    profile: "High",
    maxBitrateKbps: 2500,
    crf: 23,
  },
  fallback: {
    container: "WebM",
    videoCodec: "VP9 (libvpx-vp9)",
    audioCodec: null,
    profile: "Profile 0",
    maxBitrateKbps: 2000,
    crf: 30,
  },
  resolution: { width: 1920, height: 1080 },
  framerate: 30,
  maxDurationSeconds: 120,
  maxFileSizeMB: { primary: 15, fallback: 12 },
  posterFrame: {
    format: "PNG",
    resolution: { width: 1920, height: 1080 },
    extractionRule: "Extract at the moment the TUI dashboard fully renders in Scene 1 (approx 00:08), or use the steady-hold frame from Scene 7 (approx 01:22).",
  },
  captionSidecar: {
    format: "WebVTT (.vtt)",
    encoding: "UTF-8",
    filenameConvention: "agent-mail-dashboard.vtt",
  },
  chapterSidecar: {
    format: "WebVTT (.vtt)",
    encoding: "UTF-8",
    filenameConvention: "agent-mail-dashboard-chapters.vtt",
  },
  filenameConventions: {
    primaryVideo: "public/media/agent-mail-dashboard-placeholder.mp4",
    fallbackVideo: "public/media/agent-mail-dashboard-placeholder.webm",
    poster: "public/images/agent-mail-dashboard-poster-placeholder.png",
    captions: "public/media/agent-mail-dashboard.vtt",
    chapters: "public/media/agent-mail-dashboard-chapters.vtt",
  },
  validationChecklist: [
    "Video resolution is exactly 1920x1080 (ffprobe -v error -select_streams v:0 -show_entries stream=width,height).",
    "Framerate is 30fps (ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate).",
    "Duration is under 120 seconds.",
    "MP4 file size is under 15MB; WebM is under 12MB.",
    "No audio track present (screen recording only, no narration).",
    "MP4 uses H.264 High profile (ffprobe -v error -select_streams v:0 -show_entries stream=profile).",
    "WebM uses VP9 (ffprobe -v error -select_streams v:0 -show_entries stream=codec_name).",
    "Poster PNG exists at the expected path and matches 1920x1080.",
    "Caption .vtt file is valid WebVTT (starts with 'WEBVTT' header, valid timestamps).",
    "Chapter .vtt file has one entry per storyboard scene (7 chapters).",
    "All files use the exact filenames defined in filenameConventions.",
    "`bun run build` completes without warnings referencing missing media assets.",
    "Video loads at / with poster, controls, captions track, and aria-label.",
    "Reduced-motion fallback shows poster instead of autoplay (test with prefers-reduced-motion: reduce).",
  ],
  ffmpegEncodeCommands: {
    primary: "ffmpeg -i raw-recording.mov -c:v libx264 -preset slow -crf 23 -profile:v high -an -movflags +faststart -r 30 -s 1920x1080 public/media/agent-mail-dashboard-placeholder.mp4",
    fallback: "ffmpeg -i raw-recording.mov -c:v libvpx-vp9 -crf 30 -b:v 0 -an -r 30 -s 1920x1080 public/media/agent-mail-dashboard-placeholder.webm",
    posterExtract: "ffmpeg -i public/media/agent-mail-dashboard-placeholder.mp4 -ss 00:00:08 -frames:v 1 public/images/agent-mail-dashboard-poster-placeholder.png",
  },
};

// ─── Hero Video Placeholder ──────────────────────────────────────────────────
// Runtime configuration for the <video> element in HeroMedia.
// Maps packaging-spec paths to public-facing URLs.

export interface HeroVideoPlaceholder {
  id: string;
  poster: string;
  mediaSrc: string;
  mediaType: string;
  width: number;
  height: number;
  ariaLabel: string;
  captionsTrack: { src: string; srcLang: string; label: string; kind: string }[];
  reducedMotionFallback: string;
  overlayTitle: string;
  overlaySubtitle: string;
  replacementSteps: string[];
}

export const heroVideoPlaceholder: HeroVideoPlaceholder = {
  id: "hero-agent-mail-dashboard",
  poster: "/images/agent-mail-dashboard-poster-placeholder.png",
  mediaSrc: "/media/agent-mail-dashboard-placeholder.mp4",
  mediaType: "video/mp4",
  width: 1920,
  height: 1080,
  ariaLabel: "Agent Mail TUI dashboard recording showing multi-agent coordination in real time",
  captionsTrack: [
    { src: "/media/agent-mail-dashboard.vtt", srcLang: "en", label: "English", kind: "captions" },
    { src: "/media/agent-mail-dashboard-chapters.vtt", srcLang: "en", label: "Chapters", kind: "chapters" },
  ],
  reducedMotionFallback: "/images/agent-mail-dashboard-poster-placeholder.svg",
  overlayTitle: "Agent Mail TUI Dashboard",
  overlaySubtitle: "Multi-agent coordination with file reservations, messaging, and search",
  replacementSteps: [
    "Record the TUI dashboard using the storyboard in dashboardDemoStoryboard.",
    "Encode with ffmpeg commands in heroMediaPackagingSpec.ffmpegEncodeCommands.",
    "Extract poster frame per heroMediaPackagingSpec.posterFrame.extractionRule.",
    "Generate .vtt caption and chapter files from heroDemoTranscript.",
    "Place files at the paths in heroMediaPackagingSpec.filenameConventions.",
    "Run validation checklist in heroMediaPackagingSpec.validationChecklist.",
  ],
};

// ─── Hero Demo Transcript, Captions & Chapters ──────────────────────────────
// Aligned 1:1 with dashboardDemoStoryboard scenes. Provides:
// - Full transcript text for SEO / screen readers / no-video fallback
// - WebVTT-compatible caption cues for the <track> element
// - Chapter markers for the chapters track
// All timestamps use MM:SS.mmm format matching WebVTT spec.

export interface CaptionCue {
  startTime: string;
  endTime: string;
  text: string;
}

export interface ChapterMarker {
  startTime: string;
  endTime: string;
  title: string;
}

export interface HeroDemoTranscript {
  /** Plain-text transcript for SEO and no-video fallback contexts */
  fullTranscript: string;
  /** Individual caption cues aligned to video timecodes */
  captions: CaptionCue[];
  /** Chapter markers for video navigation */
  chapters: ChapterMarker[];
  /** Accessible summary for screen readers when video cannot play */
  accessibleSummary: string;
}

export const heroDemoTranscript: HeroDemoTranscript = {
  fullTranscript: [
    "MCP Agent Mail: Multi-Agent Coordination in 90 Seconds.",
    "",
    "Scene 1 — Cold Start.",
    "A single command — 'am' — boots the Agent Mail server. The TUI dashboard appears within seconds, ready to coordinate.",
    "",
    "Scene 2 — Agents Register.",
    "Watch as agents join the workspace. Each receives a memorable adjective-noun identity: GreenCastle, BlueLake, RedHarbor. No manual configuration required — identities are auto-generated and semi-persistent across sessions.",
    "",
    "Scene 3 — File Reservations.",
    "An agent reserves src/auth/**/*.ts with a TTL-based advisory lock. When a second agent attempts the same files, it receives a conflict signal and waits. No deadlocks — reservations expire automatically.",
    "",
    "Scene 4 — Targeted Messaging.",
    "Agents exchange targeted messages through named inboxes. Thread views show full conversation history with acknowledgment status. Messages are addressed to specific agents, not broadcast to all.",
    "",
    "Scene 5 — Hybrid Search.",
    "Type a query and results appear instantly. Toggle between lexical, semantic, and hybrid search modes. Every message, reservation, and agent action is searchable — a complete audit trail.",
    "",
    "Scene 6 — Scale Dashboard.",
    "The health dashboard shows real-time metrics: active agents, messages per second, reservation counts, and connection pool status. Dozens of agents coordinate smoothly with zero contention.",
    "",
    "Scene 7 — Get Started.",
    "MCP Agent Mail. Local-first multi-agent coordination that works. Visit mcpagentmail.com.",
  ].join("\n"),

  captions: [
    { startTime: "00:00.000", endTime: "00:03.000", text: "MCP Agent Mail — multi-agent coordination in 90 seconds." },
    { startTime: "00:03.000", endTime: "00:06.000", text: "One command to start. Type 'am' and press Enter." },
    { startTime: "00:06.000", endTime: "00:10.000", text: "The server boots and the TUI dashboard appears." },
    { startTime: "00:10.000", endTime: "00:14.000", text: "Agents register with auto-generated identities." },
    { startTime: "00:14.000", endTime: "00:18.000", text: "GreenCastle, BlueLake, RedHarbor join the workspace." },
    { startTime: "00:18.000", endTime: "00:22.000", text: "Semi-persistent names. No manual configuration." },
    { startTime: "00:22.000", endTime: "00:25.000", text: "Now: advisory file reservations in action." },
    { startTime: "00:25.000", endTime: "00:30.000", text: "An agent reserves src/auth files with a TTL-based lock." },
    { startTime: "00:30.000", endTime: "00:35.000", text: "A second agent detects the conflict and waits gracefully." },
    { startTime: "00:35.000", endTime: "00:38.000", text: "No deadlocks — reservations expire automatically." },
    { startTime: "00:38.000", endTime: "00:42.000", text: "Targeted messaging through named agent inboxes." },
    { startTime: "00:42.000", endTime: "00:47.000", text: "Thread views with full conversation history and ACK status." },
    { startTime: "00:47.000", endTime: "00:52.000", text: "Messages are addressed, not broadcast. No noise." },
    { startTime: "00:52.000", endTime: "00:55.000", text: "Hybrid search across all agent communication." },
    { startTime: "00:55.000", endTime: "01:00.000", text: "Lexical, semantic, and hybrid modes. Sub-millisecond results." },
    { startTime: "01:00.000", endTime: "01:03.000", text: "Every action is searchable — a complete audit trail." },
    { startTime: "01:03.000", endTime: "01:08.000", text: "Scale dashboard: real-time metrics across all agents." },
    { startTime: "01:08.000", endTime: "01:13.000", text: "Dozens of agents. Zero contention. Production-grade reliability." },
    { startTime: "01:13.000", endTime: "01:18.000", text: "Messages per second, connection pools, reservation counts." },
    { startTime: "01:18.000", endTime: "01:22.000", text: "MCP Agent Mail. Local-first coordination that works." },
    { startTime: "01:22.000", endTime: "01:28.000", text: "Visit mcpagentmail.com to get started." },
  ],

  chapters: [
    { startTime: "00:00.000", endTime: "00:10.000", title: "Cold Start" },
    { startTime: "00:10.000", endTime: "00:25.000", title: "Agents Register" },
    { startTime: "00:25.000", endTime: "00:40.000", title: "File Reservations" },
    { startTime: "00:40.000", endTime: "00:55.000", title: "Targeted Messaging" },
    { startTime: "00:55.000", endTime: "01:05.000", title: "Hybrid Search" },
    { startTime: "01:05.000", endTime: "01:20.000", title: "Scale Dashboard" },
    { startTime: "01:20.000", endTime: "01:30.000", title: "Get Started" },
  ],

  accessibleSummary:
    "A 90-second walkthrough of MCP Agent Mail showing: server boot with a single command, " +
    "auto-generated agent identities, TTL-based advisory file reservations with conflict detection, " +
    "targeted inter-agent messaging with thread views and acknowledgment tracking, " +
    "hybrid search across all agent communication, and a real-time scale dashboard " +
    "demonstrating dozens of agents coordinating with zero contention.",
};

// ─── Community Testimonials (X/Twitter) ───────────────────────────────────────
// Real tweets from the community about MCP Agent Mail, sourced from X.
// These are liked/bookmarked posts and DMs expressing genuine enthusiasm.

export interface CommunityTestimonial {
  id: string;
  author: string;
  handle: string;
  content: string;
  date: string;
  tweetUrl?: string;
  tweetId?: string;
  category: "endorsement" | "workflow" | "reaction" | "recommendation" | "technical";
  likes?: number;
}

export const communityTestimonials: CommunityTestimonial[] = [
  {
    id: "ct-1",
    author: "Community Member",
    handle: "@rfgarcia",
    content: "Agent Mail and Beads feel like the first \"agent-native\" tooling.",
    date: "2025-12-08",
    tweetUrl: "https://x.com/i/web/status/1998100767698506047",
    tweetId: "1998100767698506047",
    category: "endorsement",
  },
  {
    id: "ct-2",
    author: "Community Member",
    handle: "@user",
    content: "This MCP Agent Mail tool is a game-changer! Finally, a unified, open-source way for multiple coding agents to collaborate without conflicts.",
    date: "2025-10-29",
    tweetUrl: "https://x.com/i/web/status/1983135049844146430",
    tweetId: "1983135049844146430",
    category: "endorsement",
  },
  {
    id: "ct-3",
    author: "Community Member",
    handle: "@user",
    content: "Agent mail is a truly brain-melting experience the first time. Thanks for building it.",
    date: "2025-12-16",
    tweetUrl: "https://x.com/i/web/status/2001130619481502160",
    tweetId: "2001130619481502160",
    category: "endorsement",
  },
  {
    id: "ct-4",
    author: "Community Member",
    handle: "@user",
    content: "AGENT MAIL?! omfg i have so much to learn and so much token budget left to earn…",
    date: "2025-10-25",
    tweetUrl: "https://x.com/i/web/status/1984476067198046535",
    tweetId: "1984476067198046535",
    category: "reaction",
  },
  {
    id: "ct-5",
    author: "Community Member",
    handle: "@joelhooks",
    content: "use it with agent mail == holy grail",
    date: "2025-12-01",
    tweetUrl: "https://x.com/i/web/status/1995323125790089251",
    tweetId: "1995323125790089251",
    category: "endorsement",
  },
  {
    id: "ct-6",
    author: "Community Member",
    handle: "@user",
    content: "Built a mini-distributed system with your agents. That agent mail setup is clever - real microservices architecture for AI workflows.",
    date: "2025-11-03",
    tweetUrl: "https://x.com/i/web/status/1985021857423397168",
    tweetId: "1985021857423397168",
    category: "technical",
  },
  {
    id: "ct-7",
    author: "Community Member",
    handle: "@user",
    content: "thanks for agent mail. Here's a PR born out of my desire to get my agents to read their mail faster.",
    date: "2026-01-06",
    tweetUrl: "https://x.com/i/web/status/2008287705000722537",
    tweetId: "2008287705000722537",
    category: "technical",
  },
  {
    id: "ct-8",
    author: "Community Member",
    handle: "@user",
    content: "I put off installing agent mail for weeks as it felt daunting. Once I did, I wished I had done it sooner. It was easy and accelerated my agent productivity.",
    date: "2025-12-14",
    tweetUrl: "https://x.com/i/web/status/2000294625312129323",
    tweetId: "2000294625312129323",
    category: "endorsement",
  },
  {
    id: "ct-9",
    author: "Community Member",
    handle: "@user",
    content: "Thanks for sharing all of this Jeffrey. I used your agent mail mcp and described workflows on a project yesterday and 🤯",
    date: "2025-11-08",
    tweetUrl: "https://x.com/i/web/status/1987266230680510707",
    tweetId: "1987266230680510707",
    category: "endorsement",
  },
  {
    id: "ct-10",
    author: "Community Member",
    handle: "@user",
    content: "Mcp agent mail is great! You can use this to loop your agents in headless mode. They can just read messages, do work, keep going.",
    date: "2025-11-08",
    tweetUrl: "https://x.com/i/web/status/1987097578291535987",
    tweetId: "1987097578291535987",
    category: "workflow",
  },
  {
    id: "ct-11",
    author: "Community Member",
    handle: "@user",
    content: "I'll second Agent Mail from @doodlestein, there is something oddly satisfying seeing 30-40 emails going back and forth over a few hours of working.",
    date: "2026-01-07",
    tweetUrl: "https://x.com/i/web/status/2008767605650456841",
    tweetId: "2008767605650456841",
    category: "endorsement",
  },
  {
    id: "ct-12",
    author: "Community Member",
    handle: "@user",
    content: "heh, gpt 5.2 suggesting beads + agent mail for agent co-ordination (of course, i am already using them)",
    date: "2025-12-13",
    tweetUrl: "https://x.com/i/web/status/1999778297488826542",
    tweetId: "1999778297488826542",
    category: "recommendation",
  },
  {
    id: "ct-13",
    author: "Community Member",
    handle: "@user",
    content: "I appreciate you sharing your journey. I found Agent-Mail awhile back but had to learn for myself that I needed it :)",
    date: "2025-12-15",
    tweetUrl: "https://x.com/i/web/status/2000980487888683516",
    tweetId: "2000980487888683516",
    category: "endorsement",
  },
  {
    id: "ct-14",
    author: "Community Member",
    handle: "@user",
    content: "agent mail is fantastic, working well except I'm finding I have to do this quite often. Expected?",
    date: "2025-12-04",
    tweetUrl: "https://x.com/i/web/status/1996576822503379297",
    tweetId: "1996576822503379297",
    category: "endorsement",
  },
  {
    id: "ct-15",
    author: "Community Member",
    handle: "@user",
    content: "That's quite a helpful video, Jeffrey! Your MCP Agent Mail project seems really interesting; must check it out properly.",
    date: "2025-11-08",
    tweetUrl: "https://x.com/i/web/status/1987210127322284086",
    tweetId: "1987210127322284086",
    category: "endorsement",
  },
  {
    id: "ct-16",
    author: "Community Member",
    handle: "@user",
    content: "i like this pattern of \"swarming\" with coding agents using beads and agent mail to coordinate so packaged the pattern into an @opencode plugin",
    date: "2025-12-07",
    tweetUrl: "https://x.com/i/web/status/1997887597474148412",
    tweetId: "1997887597474148412",
    category: "workflow",
  },
  {
    id: "ct-17",
    author: "Community Member",
    handle: "@user",
    content: "Currently testing out beads combined with mcp_agent_mail and also bv. My head is spinning, exciting times. So much power in all of this tooling.",
    date: "2025-12-16",
    tweetUrl: "https://x.com/i/web/status/2001289224838893776",
    tweetId: "2001289224838893776",
    category: "endorsement",
  },
  {
    id: "ct-18",
    author: "Community Member",
    handle: "@user",
    content: "Wow! This MCP Agent Mail is a brilliant idea. Will try it! We need more tools like that to ease the orchestration of several agents.",
    date: "2025-11-25",
    tweetUrl: "https://x.com/i/web/status/1994693648806465937",
    tweetId: "1994693648806465937",
    category: "endorsement",
  },
  {
    id: "ct-19",
    author: "Community Member",
    handle: "@user",
    content: "alright that's it jeff, this is getting out of hand. i'm setting agent mail and beads up today. will report back",
    date: "2025-11-25",
    tweetUrl: "https://x.com/i/web/status/1994768684276224184",
    tweetId: "1994768684276224184",
    category: "reaction",
  },
  {
    id: "ct-20",
    author: "Community Member",
    handle: "@user",
    content: "The only correct answer to this is mcp agent mail by @doodlestein",
    date: "2025-12-31",
    tweetUrl: "https://x.com/i/web/status/2006099437144199479",
    tweetId: "2006099437144199479",
    category: "recommendation",
  },
  {
    id: "ct-21",
    author: "Community Member",
    handle: "@user",
    content: "Check out @doodlestein's workflow with Agent MCP Mail + beads + bv + cass.",
    date: "2025-12-19",
    tweetUrl: "https://x.com/i/web/status/2002049476983406962",
    tweetId: "2002049476983406962",
    category: "recommendation",
  },
  {
    id: "ct-22",
    author: "Community Member",
    handle: "@user",
    content: "Mail + beads works; Cass is probably like what you're looking for, for memory. There are multiple 'agent mail' projects out there, but this one is what I tried too, it works and agents don't forget it.",
    date: "2025-12-20",
    tweetUrl: "https://x.com/i/web/status/2002231776148967709",
    tweetId: "2002231776148967709",
    category: "recommendation",
  },
  {
    id: "ct-23",
    author: "Community Member",
    handle: "@user",
    content: "OK. Fine. I'll give agent mail another try. 😂",
    date: "2026-01-08",
    tweetUrl: "https://x.com/i/web/status/2009279032400007330",
    tweetId: "2009279032400007330",
    category: "reaction",
  },
  {
    id: "ct-24",
    author: "Community Member",
    handle: "@user",
    content: "yep, this is the way. have been trying out agent mail this week. will share thoughts! but so far so good",
    date: "2026-01-09",
    tweetUrl: "https://x.com/i/web/status/2009830753941573812",
    tweetId: "2009830753941573812",
    category: "endorsement",
  },
  {
    id: "ct-25",
    author: "Community Member",
    handle: "@user",
    content: "lmao exactly what I was doing with it last night. I watched your agent mail youtube and then I was like this guy is on to something. ACFS is really well done, you should be proud.",
    date: "2026-01-08",
    tweetUrl: "https://x.com/i/web/status/2009128713292759127",
    tweetId: "2009128713292759127",
    category: "endorsement",
  },
  {
    id: "ct-26",
    author: "Community Member",
    handle: "@user",
    content: "One of my buddies linked agent flywheel to me in discord... I stayed up until 3am playing with it. Honestly the bead viewer and agent mail is what peaked my interest.",
    date: "2026-01-08",
    tweetUrl: "https://x.com/i/web/status/2009127301737574645",
    tweetId: "2009127301737574645",
    category: "endorsement",
  },
  {
    id: "ct-27",
    author: "Community Member",
    handle: "@user",
    content: "Average Agent Mail processing time: 12 milliseconds, consistently.",
    date: "2025-12-31",
    tweetUrl: "https://x.com/i/web/status/2006507893336756354",
    tweetId: "2006507893336756354",
    category: "technical",
  },
  {
    id: "ct-28",
    author: "Community Member",
    handle: "@user",
    content: "Prototyping File Reservation Visualization for @doodlestein's agent mail",
    date: "2026-01-03",
    tweetUrl: "https://x.com/i/web/status/2007213943169921276",
    tweetId: "2007213943169921276",
    category: "technical",
  },
  {
    id: "ct-29",
    author: "Community Member",
    handle: "@kevinrose",
    content: "@doodlestein's agent mail seems like a promising first step",
    date: "2025-11-03",
    tweetUrl: "https://x.com/i/web/status/1985035076191527322",
    tweetId: "1985035076191527322",
    category: "recommendation",
  },
  {
    id: "ct-30",
    author: "Community Member",
    handle: "@user",
    content: "This is a very interesting take using agent mail between coding agents",
    date: "2025-10-25",
    tweetUrl: "https://x.com/i/web/status/1984454057373655389",
    tweetId: "1984454057373655389",
    category: "endorsement",
  },
  {
    id: "ct-31",
    author: "Community Member",
    handle: "@user",
    content: "The pattern I have settled on for the moment is I launch a quad code CLI and tell it to register in agent mail as black cat and tell it it's in charge of the project and code reviews as well as running tests.",
    date: "2025-12-15",
    tweetUrl: "https://x.com/i/web/status/2000987977212649539",
    tweetId: "2000987977212649539",
    category: "workflow",
  },
  {
    id: "ct-32",
    author: "Community Member",
    handle: "@user",
    content: "fun prompt: 'Before doing anything else, read ALL of AGENTS dot md and register with agent mail…' Very cute idea to send letters to each other.",
    date: "2025-10-25",
    tweetUrl: "https://x.com/i/web/status/1984505082482929749",
    tweetId: "1984505082482929749",
    category: "reaction",
  },
  {
    id: "ct-33",
    author: "Community Member",
    handle: "@user",
    content: "I think @doodlestein's 'Agent mail' project is pull-based.",
    date: "2026-01-07",
    tweetUrl: "https://x.com/i/web/status/2008910148308218335",
    tweetId: "2008910148308218335",
    category: "technical",
  },
  {
    id: "ct-34",
    author: "Community Member",
    handle: "@user",
    content: "beads is legit. also check out @doodlestein's mcp_agent_mail repo which can integrate with beads",
    date: "2025-12-10",
    tweetUrl: "https://x.com/i/web/status/1999149420873740780",
    tweetId: "1999149420873740780",
    category: "recommendation",
  },
  {
    id: "ct-35",
    author: "Community Member",
    handle: "@user",
    content: "I do. Fan of agent mail. Would love something tailored to your current workflows.",
    date: "2026-01-15",
    tweetUrl: "https://x.com/i/web/status/2011382899287982293",
    tweetId: "2011382899287982293",
    category: "endorsement",
  },
  {
    id: "ct-36",
    author: "Community Member",
    handle: "@user",
    content: "Agent-to-agent communication (vs. sub-agents) is extremely powerful. @doodlestein's agent mail system provides this via MCP.",
    date: "2025-12-08",
    tweetUrl: "https://x.com/i/web/status/1998094500015886668",
    tweetId: "1998094500015886668",
    category: "technical",
  },
  {
    id: "ct-37",
    author: "DM User",
    handle: "@user",
    content: "Agent mail is awesome! Thanks for making it.",
    date: "2025-11-06",
    category: "endorsement",
  },
  {
    id: "ct-38",
    author: "DM User",
    handle: "@user",
    content: "love agent mail",
    date: "2025-12-22",
    category: "endorsement",
  },
  {
    id: "ct-39",
    author: "Community Member",
    handle: "@user",
    content: "I highly recommend setting up an Agent Flywheel on a VPS/VM/available machine, adapting one of @doodlestein's agents dot md files, and trying a multi-agent workflow.",
    date: "2026-01-12",
    tweetUrl: "https://x.com/i/web/status/2010567596807188783",
    tweetId: "2010567596807188783",
    category: "recommendation",
  },
  {
    id: "ct-40",
    author: "Community Member",
    handle: "@user",
    content: "Look at @doodlestein's MCP Agent Mail project that's implemented this.",
    date: "2026-01-17",
    tweetUrl: "https://x.com/i/web/status/2012247030291464488",
    tweetId: "2012247030291464488",
    category: "recommendation",
  },
  {
    id: "ct-41",
    author: "Community Member",
    handle: "@user",
    content: "There is even an MCP server for agent mail between each other to do just this.",
    date: "2025-11-03",
    tweetUrl: "https://x.com/i/web/status/1985011699305377921",
    tweetId: "1985011699305377921",
    category: "recommendation",
  },
  {
    id: "ct-42",
    author: "Community Member",
    handle: "@user",
    content: "here goes nothing, going to give @doodlestein's agent mail a try and see how far i get with the docs",
    date: "2025-12-15",
    tweetUrl: "https://x.com/i/web/status/2000949729308647486",
    tweetId: "2000949729308647486",
    category: "reaction",
  },
  {
    id: "ct-43",
    author: "Community Member",
    handle: "@user",
    content: "scripts/automatically_detect_all_installed_coding_agents_and_install_mcp_agent_mail_in_all.sh — huuuuge",
    date: "2025-10-27",
    tweetUrl: "https://x.com/i/web/status/1982804307771588865",
    tweetId: "1982804307771588865",
    category: "technical",
  },
  {
    id: "ct-44",
    author: "Community Member",
    handle: "@user",
    content: "That's the setup I use often with agent mail.",
    date: "2025-12-28",
    tweetUrl: "https://x.com/i/web/status/2005387585628356682",
    tweetId: "2005387585628356682",
    category: "workflow",
  },
  {
    id: "ct-45",
    author: "Community Member",
    handle: "@user",
    content: "you can do this with a cheap vps. ssh, git, & beads, maybe agent mail",
    date: "2025-12-22",
    tweetUrl: "https://x.com/i/web/status/2003302392167850197",
    tweetId: "2003302392167850197",
    category: "workflow",
  },
];

// ─── Structured Data (JSON-LD) ──────────────────────────────────────────────
// Schema.org structured data generators for SEO rich results.
// Used by page components to emit <script type="application/ld+json"> tags.

export function getSoftwareApplicationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: siteConfig.name,
    description: siteConfig.description,
    url: siteConfig.url,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Linux, macOS, Windows",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    author: {
      "@type": "Person",
      name: "Jeffrey Emanuel",
      url: siteConfig.social.authorGithub,
    },
    codeRepository: siteConfig.github,
    downloadUrl: siteConfig.releases,
    softwareVersion: facts.version,
    datePublished: facts.released,
    license: `${siteConfig.github}/blob/main/LICENSE`,
    programmingLanguage: "Rust",
    runtimePlatform: "MCP (Model Context Protocol)",
  };
}

export function getFaqPageJsonLd(items?: { question: string; answer: string }[]) {
  const entries = items ?? faq;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function getWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.name,
    url: siteConfig.url,
    description: siteConfig.description,
    publisher: {
      "@type": "Person",
      name: "Jeffrey Emanuel",
      url: siteConfig.social.authorGithub,
    },
  };
}

export function getHowToJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: "Get Started with MCP Agent Mail",
    description: "Install the signed am binary, start the server and console, and let your coding agents coordinate through it.",
    step: [
      {
        "@type": "HowToStep",
        position: 1,
        name: "Install",
        text: `On Linux or macOS run: ${siteConfig.install.unix}. On Windows run in PowerShell: ${siteConfig.install.windows}. The installer verifies the release's minisign signature.`,
      },
      {
        "@type": "HowToStep",
        position: 2,
        name: "Start the server",
        text: "Run 'am' to start the Agent Mail server on 127.0.0.1:8765 with the interactive console.",
      },
      {
        "@type": "HowToStep",
        position: 3,
        name: "Configure your coding agents",
        text: "Run 'am setup run' to write the MCP configuration for Claude Code, Codex CLI, Gemini CLI, Cursor and the other agents it detects; 'am setup status' reports any drift.",
      },
      {
        "@type": "HowToStep",
        position: 4,
        name: "Bootstrap a session",
        text: "Call macro_start_session to register your agent, create the project, and fetch the inbox in one step.",
      },
      {
        "@type": "HowToStep",
        position: 5,
        name: "Coordinate",
        text: "Use file reservations to prevent conflicts, send targeted messages between agents, and search the full audit trail.",
      },
    ],
  };
}
