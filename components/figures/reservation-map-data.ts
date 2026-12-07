/*
 * The fixed scene of the reservation map: who holds which lease on the mcp_agent_mail_rust tree,
 * the paths in play, and the claims the reader can try. Shared by the figure (a client component)
 * and the build-time step that asks the engine which of these patterns overlap.
 */

export type AgentName = "PurpleBear" | "GreenCastle" | "BlueLake" | "RedStone" | "GoldFox";

export const AGENTS: { name: AgentName; colour: string; id: number }[] = [
  { name: "PurpleBear", colour: "var(--a-purple)", id: 5 },
  { name: "GreenCastle", colour: "var(--a-green)", id: 1 },
  { name: "BlueLake", colour: "var(--a-blue)", id: 2 },
  { name: "RedStone", colour: "var(--a-red)", id: 3 },
  { name: "GoldFox", colour: "var(--a-gold)", id: 4 },
];

export interface Lease {
  id: number;
  agent: AgentName;
  pattern: string;
  exclusive: boolean;
  /** A Beads issue in mcp_agent_mail_rust/.beads/issues.jsonl, open or in progress on 2026-12-07. */
  reason: string;
  ttl: number;
  /** Seconds left when the figure starts. */
  left: number;
}

export const LEASES: Lease[] = [
  { id: 4102, agent: "GreenCastle", pattern: "crates/mcp-agent-mail-db/src/**", exclusive: true, reason: "br-mmnyj", ttl: 3600, left: 38 * 60 },
  { id: 4107, agent: "BlueLake", pattern: "crates/mcp-agent-mail-tools/src/messaging.rs", exclusive: true, reason: "br-amhym", ttl: 1800, left: 9 * 60 },
  { id: 4111, agent: "RedStone", pattern: "docs/**", exclusive: false, reason: "br-kp1in", ttl: 7200, left: 85 * 60 },
  { id: 4115, agent: "GoldFox", pattern: "crates/mcp-agent-mail-storage/src/**", exclusive: true, reason: "br-8j6cb", ttl: 3600, left: 22 * 60 },
];

/** Paths from `git ls-tree -r --name-only HEAD` in mcp_agent_mail_rust, trimmed to the ones in play. */
export const ROWS: { path: string; label: string; depth: number; dir: boolean }[] = (
  [
    ["crates", "crates/", 0, true],
    ["crates/mcp-agent-mail-core/src", "mcp-agent-mail-core/src/", 1, true],
    ["crates/mcp-agent-mail-core/src/config.rs", "config.rs", 2],
    ["crates/mcp-agent-mail-core/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-core/src/pattern_overlap.rs", "pattern_overlap.rs", 2],
    ["crates/mcp-agent-mail-db/src", "mcp-agent-mail-db/src/", 1, true],
    ["crates/mcp-agent-mail-db/src/coalesce.rs", "coalesce.rs", 2],
    ["crates/mcp-agent-mail-db/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-db/src/queries.rs", "queries.rs", 2],
    ["crates/mcp-agent-mail-db/src/schema.rs", "schema.rs", 2],
    ["crates/mcp-agent-mail-guard/src", "mcp-agent-mail-guard/src/", 1, true],
    ["crates/mcp-agent-mail-guard/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-storage/src", "mcp-agent-mail-storage/src/", 1, true],
    ["crates/mcp-agent-mail-storage/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-storage/src/recovery.rs", "recovery.rs", 2],
    ["crates/mcp-agent-mail-tools/src", "mcp-agent-mail-tools/src/", 1, true],
    ["crates/mcp-agent-mail-tools/src/build_slots.rs", "build_slots.rs", 2],
    ["crates/mcp-agent-mail-tools/src/lib.rs", "lib.rs", 2],
    ["crates/mcp-agent-mail-tools/src/messaging.rs", "messaging.rs", 2],
    ["crates/mcp-agent-mail-tools/src/reservations.rs", "reservations.rs", 2],
    ["docs", "docs/", 0, true],
    ["docs/DEVELOPER_GUIDE.md", "DEVELOPER_GUIDE.md", 1],
    ["docs/OPERATOR_RUNBOOK.md", "OPERATOR_RUNBOOK.md", 1],
    ["docs/RECOVERY_RUNBOOK.md", "RECOVERY_RUNBOOK.md", 1],
    ["tests/e2e", "tests/e2e/", 0, true],
    ["tests/e2e/test_crash_restart.sh", "test_crash_restart.sh", 1],
    ["tests/e2e/test_guard.sh", "test_guard.sh", 1],
    ["tests/e2e/test_tools_reservations.sh", "test_tools_reservations.sh", 1],
    ["AGENTS.md", "AGENTS.md", 0],
    ["Cargo.toml", "Cargo.toml", 0],
    ["README.md", "README.md", 0],
  ] as [string, string, number, boolean?][]
).map(([path, label, depth, dir]) => ({ path, label, depth, dir: Boolean(dir) }));

/** The claims on offer: each one shows a different side of the rule. */
export const GLOBS = [
  "crates/mcp-agent-mail-db/src/queries.rs",
  "crates/mcp-agent-mail-tools/src/**",
  "docs/OPERATOR_RUNBOOK.md",
  "crates/**/src/lib.rs",
  "crates/mcp-agent-mail-core/src/lib.rs",
  "tests/e2e/*.sh",
];

/**
 * The engine's answers for this scene (pattern_overlap.rs via `claims.overlap`), computed while
 * the page is prerendered. Keyed by each claim glob and lease pattern.
 */
export interface OverlapTable {
  /** The patterns and file paths each one overlaps (`patterns_overlap`). */
  meets: Record<string, string[]>;
  /** Its normalized form and whether it is a glob (`CompiledPattern`). */
  info: Record<string, { norm: string; glob: boolean }>;
}
