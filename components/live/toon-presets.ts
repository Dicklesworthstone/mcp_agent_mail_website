/*
 * Replies `am robot` gives for one project (acme-api) at 21:14 UTC, in the shapes
 * crates/mcp-agent-mail-cli/src/robot_commands.rs serializes: RobotEnvelope (_meta, _alerts,
 * _actions, then the command's data flattened), with StatusData, RobotInboxData/InboxEntry,
 * ReservationsData/ReservationEntry/ReservationForecast and AgentsData/AgentRow/AgentHealthView.
 * Labels and strings follow the code that writes them: inbox priority buckets and ack states,
 * format_age, format_remaining's warning marks, the ack-overdue alert and its `am mail ack` actions,
 * the expiry-herd buckets, health badges ("A 93") and the active/idle/inactive cutoffs (15 min, 4 h).
 * _diagnostics (the tail-latency ledger) is left out of all four. The status reply is the one the
 * robot figure further down the page shows.
 */

export interface RobotPreset {
  id: string;
  /** The command, as an agent would type it. */
  cmd: string;
  /** Short label for the preset button. */
  label: string;
  /** The top-level key of the reply's main data; both panes open scrolled to it. */
  anchor: string;
  value: Record<string, unknown>;
}

const meta = (command: string, timestamp: string, agent?: string) => ({
  command,
  timestamp,
  format: "json",
  version: "1.0",
  project: "acme-api",
  ...(agent ? { agent } : {}),
});

const status: RobotPreset = {
  id: "status",
  cmd: "am robot status",
  label: "status",
  anchor: "my_reservations",
  value: {
    _meta: meta("robot status", "2026-12-06T21:14:03.512847+00:00", "BlueLake"),
    _alerts: [
      { severity: "warn", summary: "2 message(s) pending ack > 30 minutes", action: "am robot inbox --ack-overdue" },
      { severity: "warn", summary: "1 reservation(s) expiring within 5 minutes", action: "am robot reservations --expiring=5" },
    ],
    _actions: [
      "am robot inbox --project acme-api --agent BlueLake --ack-overdue",
      "am robot thread --project acme-api br-123",
      "am robot reservations --project acme-api --expiring 5",
      "am verify cargo-check --path . --agent BlueLake --block-on-conflicts",
    ],
    health: "degraded",
    unread: 7,
    urgent: 0,
    ack_required: 4,
    ack_overdue: 2,
    active_reservations: 5,
    reservations_expiring_soon: 1,
    active_agents: 4,
    recent_messages: 38,
    my_reservations: [
      {
        path: "crates/auth/tests/**",
        exclusive: true,
        remaining_seconds: 250,
        granted_ts: "2026-12-06T20:18:14.000000Z",
        expires_ts: "2026-12-06T21:18:14.000000Z",
        granted_age_seconds: 3349,
      },
      {
        path: "crates/auth/src/**",
        exclusive: true,
        remaining_seconds: 2839,
        granted_ts: "2026-12-06T20:20:03.000000Z",
        expires_ts: "2026-12-06T22:01:23.000000Z",
        granted_age_seconds: 3240,
      },
    ],
    top_threads: [
      { id: "br-123", subject: "[br-123] Starting auth refactor", participants: 3, messages: 14, last_activity: "4m ago" },
      { id: "br-140", subject: "[br-140] Flaky billing integration test", participants: 2, messages: 6, last_activity: "38m ago" },
      { id: "infra-cutover", subject: "Infra cutover checklist", participants: 4, messages: 9, last_activity: "2h ago" },
    ],
  },
};

const ack = (id: number) => `am mail ack --project acme-api --agent BlueLake ${id}`;
const inbox: RobotPreset = {
  id: "inbox",
  cmd: "am robot inbox",
  label: "inbox (7)",
  anchor: "inbox",
  value: {
    _meta: meta("robot inbox", "2026-12-06T21:14:09.118204+00:00", "BlueLake"),
    _alerts: [{ severity: "warn", summary: "2 message(s) ack overdue (>30m): #1251, #1249", action: ack(1251) }],
    _actions: [ack(1251), ack(1249), "am robot thread --project acme-api br-151"],
    count: 7,
    inbox: [
      ["1291", "urgent", "RedStone", "Migration 0042 fails on the replica", "br-151", "3m ago", "required", "urgent"],
      ["1288", "urgent", "GoldFox", "[br-123] Hold edits to crates/auth/src/session.rs", "br-123", "6m ago", "none", "high"],
      ["1251", "ack-overdue", "GreenCastle", "[br-123] Session refactor ready for review", "br-123", "47m ago", "overdue", "normal"],
      ["1249", "ack-overdue", "PurpleBear", "[br-140] Billing test flake root-caused", "br-140", "52m ago", "overdue", "normal"],
      ["1290", "ack-required", "GoldFox", "Release 0.9.2 checklist: sign off", "release-0.9.2", "4m ago", "required", "normal"],
      ["1284", "unread", "SilverOtter", "[br-140] Fixture seeds now pinned", "br-140", "9m ago", "none", "normal"],
      ["1279", "read-unacked", "GreenCastle", "Lease handoff: crates/auth/tests/**", "br-123", "21m ago", "pending", "normal"],
    ].map(([id, priority, from, subject, thread, age, ack_status, importance]) => ({
      id: Number(id),
      priority,
      from,
      subject,
      thread,
      age,
      ack_status,
      importance,
    })),
  },
};

/** One active lease: holder, pattern, exclusive, seconds left, seconds since the grant. */
const NOW = Date.UTC(2026, 11, 6, 21, 14, 4);
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.(\d{3})Z$/, ".$1000Z");
const age = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`);
const lease = (agent: string, path: string, exclusive: boolean, remaining: number, granted: number) => ({
  agent,
  path,
  exclusive,
  remaining_seconds: remaining,
  remaining: age(remaining) + (remaining < 120 ? " ⚠⚠" : remaining < 600 ? " ⚠" : ""),
  granted_at: `${age(granted)} ago`,
  granted_ts: iso(NOW - granted * 1000),
  expires_ts: iso(NOW + remaining * 1000),
  granted_age_seconds: granted,
});
const LEASES = [
  lease("BlueLake", "crates/auth/tests/**", true, 250, 3349),
  lease("BlueLake", "crates/auth/src/**", true, 2839, 3240),
  lease("GreenCastle", "crates/billing/**", true, 1720, 1880),
  lease("RedStone", "migrations/0042_*.sql", true, 3410, 190),
  lease("PurpleBear", "web/src/components/**", true, 5120, 2080),
  lease("GoldFox", "docs/release-notes.md", false, 6950, 250),
];
const herd = (window: string, from: number, until: number, minutes: number) => {
  const hit = LEASES.filter((l) => l.remaining_seconds >= from && l.remaining_seconds < until);
  return {
    window,
    from_seconds: from,
    until_seconds: until,
    count: hit.length,
    agents: [...new Set(hit.map((l) => l.agent))].sort(),
    paths: [...new Set(hit.map((l) => l.path))].sort(),
    safe_command: `am robot reservations --project acme-api --expiring ${minutes} --all`,
    evidence: `robot://reservations/expiry-herd?project=acme-api&window=${window}&count=${hit.length}`,
  };
};
const reservations: RobotPreset = {
  id: "reservations",
  cmd: "am robot reservations",
  label: "reservations",
  anchor: "all_active",
  value: {
    _meta: meta("robot reservations", "2026-12-06T21:14:04.402771+00:00"),
    all_active: LEASES,
    expiring_soon: LEASES.filter((l) => l.remaining_seconds < 300),
    forecast: { expiry_herds: [herd("0-5m", 0, 300, 5), herd("15-60m", 900, 3600, 60)] },
    reservation_read_attestation: {
      state: "current",
      source: "local_config",
      database_matches_server: true,
      storage_root_matches_server: true,
      detail: "CLI reservation read targets the same database and archive as the reachable MCP server",
    },
  },
};

const agents: RobotPreset = {
  id: "agents",
  cmd: "am robot agents --health",
  label: "agents --health",
  anchor: "agents",
  value: {
    _meta: meta("robot agents", "2026-12-06T21:14:06.730915+00:00"),
    count: 6,
    agents: (
      [
        ["BlueLake", "claude-code", "opus-4.6", "1m ago", 38, "active", 93, 41],
        ["GreenCastle", "codex-cli", "gpt-5", "3m ago", 52, "active", 84, 57],
        ["RedStone", "claude-code", "opus-4.6", "6m ago", 21, "active", 77, 19],
        ["GoldFox", "gemini-cli", "gemini-2.5-pro", "12m ago", 17, "active", 66, 14],
        ["PurpleBear", "codex-cli", "gpt-5", "48m ago", 9, "idle", 52, 8],
        ["SilverOtter", "claude-code", "opus-4.6", "5h ago", 4, "inactive", 31, 3],
      ] as const
    ).map(([name, program, model, last_active, msg_count, status, score, decisions]) => {
      const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F";
      return {
        name,
        program,
        model,
        last_active,
        msg_count,
        status,
        health: { badge: `${grade} ${score}`, score, grade, needs_attention: score < 75, decision_count: decisions },
      };
    }),
  },
};

export const ROBOT_PRESETS: RobotPreset[] = [inbox, status, reservations, agents];

/**
 * The value with `_meta.format` set to `format`, as serialize_envelope_with_format writes it: the
 * TOON reply says "toon" there and the JSON reply "json". Other values pass through unchanged.
 */
export function withFormat(value: unknown, format: "json" | "toon"): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const meta = (value as { _meta?: unknown })._meta;
  if (!meta || typeof meta !== "object" || Array.isArray(meta) || typeof (meta as { format?: unknown }).format !== "string") {
    return value;
  }
  return { ...value, _meta: { ...meta, format } };
}
