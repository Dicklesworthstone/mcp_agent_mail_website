# Appendix and AGENTS.md Blurb

## Appendix: Protocol Transcript

This is what a realistic agent-to-agent coordination flow looks like on the wire. Agents do not need to memorize JSON-RPC; the value of this appendix is that it shows the explicit, auditable contract the system exposes.

### 1. Boot a session

```json
{"jsonrpc":"2.0","id":"1","method":"tools/call","params":{"name":"macro_start_session","arguments":{
  "human_key":"/data/projects/acme-api",
  "program":"codex-cli",
  "model":"gpt-5",
  "agent_name":"BlueLake",
  "task_description":"Auth refactor",
  "file_reservation_paths":["src/auth/**"],
  "file_reservation_reason":"br-123",
  "inbox_limit":10
}}}
```

Representative response shape:

```json
{
  "project":{"slug":"data-projects-acme-api","human_key":"/data/projects/acme-api"},
  "agent":{"name":"BlueLake","program":"codex-cli","model":"gpt-5"},
  "file_reservations":{"granted":[{"path_pattern":"src/auth/**","exclusive":true}]},
  "inbox":[]
}
```

### 2. Notify another agent

```json
{"jsonrpc":"2.0","id":"2","method":"tools/call","params":{"name":"send_message","arguments":{
  "project_key":"/data/projects/acme-api",
  "sender_name":"BlueLake",
  "to":["GreenCastle"],
  "subject":"[br-123] Starting auth refactor",
  "body_md":"I have `src/auth/**` reserved. Please keep your edits in `src/http/**` for now.",
  "thread_id":"br-123",
  "ack_required":true,
  "importance":"high"
}}}
```

### 3. Peer fetches inbox and acknowledges

```json
{"jsonrpc":"2.0","id":"3","method":"tools/call","params":{"name":"fetch_inbox","arguments":{
  "project_key":"/data/projects/acme-api",
  "agent_name":"GreenCastle",
  "limit":20,
  "include_bodies":true
}}}
```

```json
{"jsonrpc":"2.0","id":"4","method":"tools/call","params":{"name":"acknowledge_message","arguments":{
  "project_key":"/data/projects/acme-api",
  "agent_name":"GreenCastle",
  "message_id":1482
}}}
```

### 4. Reply in-thread

```json
{"jsonrpc":"2.0","id":"5","method":"tools/call","params":{"name":"reply_message","arguments":{
  "project_key":"/data/projects/acme-api",
  "message_id":1482,
  "sender_name":"GreenCastle",
  "body_md":"Understood. I am staying in `src/http/**`. Ping me before changing token parsing."
}}}
```

### 5. Release the reservation when done

```json
{"jsonrpc":"2.0","id":"6","method":"tools/call","params":{"name":"release_file_reservations","arguments":{
  "project_key":"/data/projects/acme-api",
  "agent_name":"BlueLake",
  "paths":["src/auth/**"]
}}}
```

One deliberate non-feature: `broadcast=true` on `send_message` is intentionally rejected. The system wants explicit routing, not default spam.

---

## Appendix: TUI vs. Web vs. Robot

The project exposes the same underlying state through three different surfaces. They are optimized for different operators, not different data.

| Surface | Best for | Output style |
|---------|----------|--------------|
| TUI | Live human operations and triage | Dense interactive cockpit |
| Web UI | Browser-based review and overseer intervention | Server-rendered HTML routes under `/mail/` |
| Robot CLI | Agent loops, hooks, and machine-readable snapshots | `toon`, `json`, and `md` |

### Representative TUI Shape

```text
┌ Dashboard ───────────────────────────────────────────────────────────────┐
│ unread: 12   urgent: 2   ack_overdue: 1   reservations: 5              │
│ top threads: br-123, br-140, infra-cutover                             │
│ anomalies: 2 acks overdue | 1 reservation expiring < 15m               │
├ Screens ────────────────────────────────────────────────────────────────┤
│ 1 Dashboard  2 Messages  3 Threads  4 Agents  5 Search  6 Reservations │
│ 7 Tool Metrics  8 System Health  9 Timeline  0 Projects                │
│ ! Contacts  @ Explorer  # Analytics  $ Attachments  % Archive Browser  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Representative Web Shape

```text
/mail/
  Unified Inbox
  Filter: importance=high
  Project: acme-api

  [high][ack required] #1482  [br-123] Starting auth refactor
  From: BlueLake   To: GreenCastle   Thread: br-123
  Quick links: thread | attachments | project overview | reservations
```

### Representative Robot Shape

```json
{
  "_meta": {
    "command": "robot status",
    "format": "json",
    "project": "acme-api",
    "agent": "BlueLake",
    "version": "1.0"
  },
  "_alerts": [
    {
      "severity": "warn",
      "summary": "2 acks overdue",
      "action": "am robot inbox --ack-overdue"
    }
  ],
  "_actions": [
    "am robot reservations --conflicts"
  ],
  "health": { "status": "ok" },
  "inbox_summary": { "total": 12, "urgent": 2, "ack_overdue": 1 }
}
```

The reason the three surfaces coexist is pragmatic. Humans need a cockpit and a browser view. Agents need compact, deterministic snapshots. All three ride on the same mailbox state.

---

## Ready-Made Blurb for Your AGENTS.md

Add this to your project's `AGENTS.md` or `CLAUDE.md` to help agents use Agent Mail effectively:

```
## MCP Agent Mail: coordination for multi-agent workflows

What it is
- A mail-like layer that lets coding agents coordinate asynchronously via MCP tools and resources.
- Provides identities, inbox/outbox, searchable threads, and advisory file reservations,
  with human-auditable artifacts in Git.

Why it's useful
- Prevents agents from stepping on each other with explicit file reservations (leases).
- Keeps communication out of your token budget by storing messages in a per-project archive.
- Offers quick reads (`resource://inbox/{Agent}?project=<abs-path>`, `resource://thread/{id}?project=<abs-path>`) and macros that bundle common flows.

How to use effectively
1) Register an identity: call ensure_project with this repo's absolute path as
   `human_key`, then call register_agent using that same absolute path as `project_key`.
2) Reserve files before you edit: file_reservation_paths(project_key, agent_name,
   paths=["src/**"], ttl_seconds=3600, exclusive=true)
3) Communicate with threads: use send_message(..., thread_id="FEAT-123"); check inbox
   with fetch_inbox and acknowledge with acknowledge_message.
4) Quick reads: resource://inbox/{Agent}?project=<abs-path>&limit=20

Macros vs granular tools
- Prefer macros for speed: macro_start_session, macro_prepare_thread,
  macro_file_reservation_cycle, macro_contact_handshake.
- Use granular tools for control: register_agent, file_reservation_paths, send_message,
  fetch_inbox, acknowledge_message.

Common pitfalls
- "sender or recipients not registered": register the sender first and verify recipient names in the correct project_key.
- "FILE_RESERVATION_CONFLICT": adjust patterns, wait for expiry, or use non-exclusive.
```

---

## Documentation

| Document | Purpose |
|----------|---------|
| [INDEX.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/INDEX.md) | Navigation map for the docs tree |
| [OPERATOR_COOKBOOK.md](./OPERATOR_COOKBOOK.md) | Canonical copy-paste operator recipes for setup, triage, reservations, messaging, share/export, and diagnostics |
| [OPERATOR_RUNBOOK.md](./OPERATOR_RUNBOOK.md) | Deployment, troubleshooting, diagnostics |
| [DEVELOPER_GUIDE.md](./DEVELOPER_GUIDE.md) | Dev setup, debugging, testing |
| [MIGRATION_GUIDE.md](./MIGRATION_GUIDE.md) | Python to Rust migration |
| [DUAL_MODE_ROLLOUT_PLAYBOOK.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/DUAL_MODE_ROLLOUT_PLAYBOOK.md) | Operational rollout notes for the dual-mode interface |
| [RUNBOOK_LEGACY_PYTHON_TO_RUST_IMPORT.md](./RUNBOOK_LEGACY_PYTHON_TO_RUST_IMPORT.md) | `am legacy` / `am upgrade` migration operations |
| [RELEASE_CHECKLIST.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/RELEASE_CHECKLIST.md) | Pre-release validation |
| [ROLLOUT_PLAYBOOK.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/ROLLOUT_PLAYBOOK.md) | Staged rollout strategy |
| [SPEC-browser-parity-contract-deferred.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/SPEC-browser-parity-contract-deferred.md) | Shipped public WASM replay boundary and deferred live browser-parity contract |
| [SPEC-threat-model.md](./SPEC-threat-model.md) | Consolidated threat model covering assets, adversaries, attack surfaces, and mitigations |
| [Search queries and pages](./OPERATOR_COOKBOOK.md#search-messages-and-continue-a-result-page) | Current query grammar, filters, routing, and pagination |
| [SPEC-search-v3-query-contract.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/SPEC-search-v3-query-contract.md) | Historical Search V3 design proposal |
| [SPEC-web-ui-parity-contract.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/SPEC-web-ui-parity-contract.md) | Web UI parity and route contract |
| [SPEC-verify-live-contract.md](./SPEC-verify-live-contract.md) | Static bundle live-verification rules |
| [TUI_V2_CONTRACT.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/TUI_V2_CONTRACT.md) | TUI surface contract and parity expectations |
| [TEMPLATE_OLD_REPO_RUST_CUTOVER_PR_CHECKLIST.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/TEMPLATE_OLD_REPO_RUST_CUTOVER_PR_CHECKLIST.md) | Canonical old-repo cutover PR checklist |
| [TEMPLATE_OLD_REPO_RUST_CUTOVER_RELEASE_NOTES.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/TEMPLATE_OLD_REPO_RUST_CUTOVER_RELEASE_NOTES.md) | Release-notes template for Rust cutover |
| [ADR-001](./ADR-001-dual-mode-invariants.md) | Dual-mode interface design |
| [ADR-002](./ADR-002-single-binary-cli-opt-in.md) | Single binary with mode switch |
| [ADR-003](./ADR-003-search-v3-architecture.md) | Search v3 implementation |

---

## About Contributions

Please don't take this the wrong way, but I do not accept outside contributions for any of my projects. I simply don't have the mental bandwidth to review anything, and it's my name on the thing, so I'm responsible for any problems it causes; thus, the risk-reward is highly asymmetric from my perspective. I'd also have to worry about other "stakeholders," which seems unwise for tools I mostly make for myself for free. Feel free to submit issues, and even PRs if you want to illustrate a proposed fix, but know I won't merge them directly. Instead, I'll have Claude or Codex review submissions via `gh` and independently decide whether and how to address them. Bug reports in particular are welcome. Sorry if this offends, but I want to avoid wasted time and hurt feelings. I understand this isn't in sync with the prevailing open-source ethos that seeks community contributions, but it's the only way I can move at this velocity and keep my sanity.

---

## License

MIT License (with OpenAI/Anthropic Rider). See `LICENSE`.
