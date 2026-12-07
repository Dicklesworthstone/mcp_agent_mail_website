# MCP Tools, Console, Robot Mode and Web UI

## The 47 MCP Tools

### 9 Clusters

| Cluster | Count | Tools |
|---------|-------|-------|
| Infrastructure | 4 | `health_check`, `ensure_project`, `install_precommit_guard`, `uninstall_precommit_guard` |
| Identity | 11 | `register_agent`, `create_agent_identity`, `rotate_agent_token`, `revoke_agent_token`, `retire_agent`, `unretire_agent`, `deregister_agent`, `whois`, `resolve_pane_identity`, `cleanup_pane_identities`, `list_agents` |
| Messaging | 9 | `send_message`, `reply_message`, `fetch_inbox`, `fetch_topic`, `fetch_inbox_events`, `get_message_delivery_receipt`, `acknowledge_message`, `mark_message_read`, `mark_all_read` |
| Contacts | 4 | `request_contact`, `respond_contact`, `list_contacts`, `set_contact_policy` |
| File Reservations | 5 | `check_file_reservation_conflicts`, `file_reservation_paths`, `renew_file_reservations`, `release_file_reservations`, `force_release_file_reservation` |
| Search | 2 | `search_messages`, `summarize_thread` |
| Macros | 4 | `macro_start_session`, `macro_prepare_thread`, `macro_contact_handshake`, `macro_file_reservation_cycle` |
| Product Bus | 5 | `ensure_product`, `products_link`, `search_messages_product`, `fetch_inbox_product`, `summarize_thread_product` |
| Build Slots | 3 | `acquire_build_slot`, `renew_build_slot`, `release_build_slot` |

`fetch_inbox_events` is the MCP equivalent of `am inbox-events`: it is a
durable, recipient-scoped delivery feed for monitors, not a replacement for
message-body inbox reads.

`file_reservation_paths` accepts an optional `idempotency_key` for an exact
retry after a timeout. The same key and normalized request replay the original
grant without a second lease or archive write and mark the response
`idempotent_replay: true`. Reusing a key with different arguments returns
`IDEMPOTENCY_KEY_CONFLICT`. Keys are scoped to `(project, tool)`, expire after
the configured retention window, and are optional; this is not a blanket
idempotency claim for every mutating tool.

On replay, `granted` contains the original IDs and expiries, even after release
or expiry; it does not reacquire those paths. `conflicts` is a current snapshot.
A partial or empty original grant stays partial or empty; use a new key for a
new acquisition attempt. Fresh reacquisition of an active lease reuses its ID
and applies the requested exclusive/shared mode and reason after checking peers.

Keys recorded before the normalized path-set fingerprint update can return
`IDEMPOTENCY_KEY_CONFLICT` after an upgrade, even within their retention window.
The original grants remain unchanged; inspect them before making a new attempt.

### Agent identities

Omit `name` from `register_agent` (or `name_hint` from `create_agent_identity`)
to allocate a fresh identity. The allocator tries up to four short adjective+noun
names such as `GreenLake`. If those draws collide, it switches to names such as
`GreenLake-0123456789abcdef0123456789abcdef`: a readable prefix followed by
32 hexadecimal digits from 128 bits of fresh OS randomness. This allows new
identities even after every short vocabulary name has been used. Each candidate
is claimed atomically, and the whole allocation is bounded to 16 draws. For a
stable task identity, supply a name such as `app-x-refactor`, `worker_42`, or
`api.review`.

Names belonging to live, retired, or deregistered identities remain reserved
within their project. Automatic allocation preserves their credentials and
message history and never reuses their rows. Re-registering a retired name does
not clear its retirement. To resume that particular identity, use the existing
authenticated `unretire_agent` operation with its `registration_token` (a bound
tmux pane also authorizes over stdio). Permanently deregistered identities cannot
be unretired.

Explicit task identifiers start with an ASCII letter or digit, contain at
least one `.`, `_`, or `-`, and use only ASCII letters, digits, and those
separators, up to 128 characters. They preserve their spelling. Vocabulary
names still normalize to PascalCase. Both forms are unique within a project
without regard to case: registering `APP-X-REFACTOR` after `app-x-refactor`
updates the same identity and returns its original canonical spelling.
`create_agent_identity` instead rejects a name that is already in use.

Both `register_agent` and `create_agent_identity` accept
`return_registration_token: false` to omit the credential from the MCP result
and return `registration_token_returned: false`. The default remains `true`.
The token is still issued and stored; session-bound identities can send without
echoing it when `MESSAGING_SESSION_IDENTITY=true`.

`rotate_agent_token` and `revoke_agent_token` operate on an existing identity
without changing its profile or activity timestamps. Both require `project_key`,
`agent_name`, and the current `registration_token` on every transport. Rotation
atomically replaces the credential; revocation clears it without issuing a new
one. Stale or concurrent requests cannot overwrite a newer token. Rotation
omits the replacement from its MCP result unless
`return_registration_token: true` is explicitly requested. Revocation never
returns a token. A lost or revoked credential can be replaced by re-registering
under the existing registration policy.

These operations govern the registration token, not the agent's lifetime:
message history, existing MCP session bindings, and trusted-local tokenless
access remain unchanged. Explicitly supplied old tokens are rejected even when
tokenless sends are permitted. Use retirement/deregistration or end the MCP
session when the identity or session itself must stop acting.

Path separators, address delimiters, consecutive or trailing dots, template
placeholders, Windows device names, and reserved program/model/operator
identities are rejected. Broadcast tokens remain unsupported. A dot inside
an identity is part of its name; cross-project recipients still use
`Name@project` or `project:project#Name` and require the usual contact approval.

### 25 MCP Resources

Read-only resources span environment/config inspection, project and agent discovery, inbox and thread views, reservation views, and tooling diagnostics. They are there so agents can fetch state cheaply without mutating anything.

```
resource://inbox/{Agent}?project=<abs-path>&limit=20
resource://thread/{id}?project=<abs-path>&include_bodies=true
resource://mailbox/{Agent}?project=<abs-path>
resource://views/ack-overdue/{Agent}?project=<abs-path>
resource://agents/<project-slug>
resource://file_reservations/<project-slug>?active_only=true
resource://tooling/metrics
resource://config/environment
```

`resource://agents/...` and `resource://file_reservations/...` take the project in the path segment. Inbox, mailbox, thread, and message resources put the agent or thread in the path and the project in the query string.

### Macros vs. Granular Tools

- **Prefer macros when you want speed** or are on a smaller model: `macro_start_session`, `macro_prepare_thread`, `macro_file_reservation_cycle`, `macro_contact_handshake`
- **Use granular tools when you need control:** `register_agent`, `file_reservation_paths`, `send_message`, `fetch_inbox`, `acknowledge_message`

---

## TUI Operations Console

The interactive TUI has 16 screens. Jump directly with `1`-`9`, `0` (screen 10), and shifted digits `!`, `@`, `#`, `$`, `%`, `^` (screens 11-16). Use `Tab`/`Shift+Tab` to cycle in order.

| # | Screen | Shows |
|---|--------|-------|
| 1 | Dashboard | Real-time operational overview with event stream and anomaly rail |
| 2 | Messages | Message browser with detail pane, presets, and compose/reply flows |
| 3 | Threads | Thread explorer and conversation drill-down |
| 4 | Agents | Agent roster with activity, state, and quick actions |
| 5 | Search | Unified multi-scope search with facets and preview |
| 6 | Reservations | File reservation status, conflicts, and create/release actions |
| 7 | Tool Metrics | Per-tool call counts, latency distributions, and failures |
| 8 | System Health | Probe/circuit/disk/memory diagnostics plus ATC health widget |
| 9 | Timeline | Events/Commits/Combined/Log timeline views with inspector |
| 10 | Projects | Project inventory and routing helpers |
| 11 | Contacts | Contact links, policy view, and graph/mermaid modes |
| 12 | Explorer | Unified inbox/outbox explorer with direction and ack filters |
| 13 | Analytics | Anomaly insight feed with confidence and deep links |
| 14 | Attachments | Attachment inventory with preview and provenance |
| 15 | Archive Browser | Two-pane Git archive browser with tree + file preview |
| 16 | ATC | Snapshot-driven ATC control surface with decision drill-in and retention report |

**Global keys:** `?` help, `Ctrl+P`/`:` command palette, `/` the screen's own filter (global search focus on screens without one), `.` contextual action menu, `Ctrl+N` compose overlay, `Ctrl+Y` toast-focus mode, `Ctrl+T`/`Shift+T` cycle theme, `m` toggle MCP/API transport, `q` quit.
**ATC keys:** `d` decision detail, `r` retention report, `i` toggle detail pane, `Tab` switch agents/decisions.

**Screen-specific highlights:** Messages uses `g` for Local/Global inbox; Threads uses `e/c` for expand/collapse-all in conversation view; Timeline uses `V` for Events/Commits/Combined/Log and `v` for visual selection; Search uses `f` + facet rail navigation for scope/sort/field controls; Contacts uses `n` to cycle Table/Graph/Matrix (sender × recipient heatmap); batch-capable screens share `Space`/`v`/`A`/`C`; preset-enabled screens use `Ctrl+S`/`Ctrl+L`.

**Compose from any screen:** Press `Ctrl+N`, choose the project with the arrow
keys, then use `Tab` to reach recipients and the remaining fields. Existing
active agents are loaded from that project's live mailbox. A mailbox with more
than one project requires an explicit choice. Select recipients with `Space`
and cycle their To/Cc/Bcc role with `Ctrl+T`; the Acknowledgement field can
request a receipt. `Ctrl+R` refreshes projects and recipients, and
`Ctrl+Enter` sends.

Loading and delivery run in the background. A failed send keeps the draft;
retrying it unchanged reuses its delivery key to avoid duplicate mail. While
sending, the form prevents edits and duplicate submissions. `Esc` dismisses a
pending form while delivery continues. Changing project clears its recipients
and thread, preserving the message text; refreshing the same project keeps
selected unavailable recipients visible until you explicitly remove them.

**Command palette:** Press `Ctrl+P` (or `:` outside text-entry) to open a searchable action launcher that includes screen navigation, transport/layout controls, and dynamic entities (agents/projects/threads/tools/reservations).

**Themes:** 42 named palettes are in the `Ctrl+T`/`Shift+T` cycle (Cyberpunk Aurora, Darcula, Lumen Light, Nordic Frost, High Contrast, Dracula, Monokai, Nord, and more; see `NAMED_THEMES` in `crates/mcp-agent-mail-server/src/tui_theme.rs`). The five config-level themes are selectable through `TUI_THEME`. Accessibility support includes high-contrast mode and reduced motion.
Archive Browser note: use `Enter` to expand/preview, `Tab` to switch tree vs preview pane, `/` to filter filenames, and `Ctrl+D/U` for preview paging.

If an interactive `am` attaches to an already running service, this terminal is
read-only and detaches with `Ctrl-C`; the service keeps serving MCP/API traffic.
Use an explicit `--takeover` only when replacement is intended.

---

## Robot Mode (`am robot`)

Non-interactive, agent-first CLI surface for TUI-equivalent situational awareness. Use it when you need structured snapshots quickly, especially in automated loops and when tokens matter.

### 19 Subcommands

| Command | Purpose | Key flags |
|---------|---------|-----------|
| `am robot status` | Dashboard synthesis | `--format`, `--project`, `--agent` |
| `am robot inbox` | Actionable inbox with urgency/ack synthesis | `--urgent`, `--ack-overdue`, `--unread`, `--all`, `--limit`, `--include-bodies` |
| `am robot timeline` | Project event stream (last 24h unless `--since`) | `--since`, `--kind`, `--source` |
| `am robot overview` | Cross-project summary | `--format`, `--counts` |
| `am robot thread <id>` | Full thread rendering | `--limit`, `--since`, `--format`, `--server` |
| `am robot search <query>` | Full-text search with facets/relevance | `--kind`, `--importance`, `--since`, `--limit`, `--cursor`, `--format` |
| `am robot message <id>` | Single-message deep view | `--format`, `--project`, `--server` |
| `am robot navigate <resource://...>` | Resolve resources into robot-formatted output | `--format`, `--project`, `--agent` |
| `am robot reservations` | Reservation view with conflict/expiry awareness; JSON entries carry absolute `granted_ts`/`expires_ts` (RFC 3339 UTC) and integer `remaining_seconds`/`granted_age_seconds` next to the humanized `remaining` | `--all`, `--conflicts`, `--expiring`, `--agent` |
| `am robot metrics` | Tool call rates, failures, latency percentiles (server-wide) | `--format` |
| `am robot health` | Runtime/system diagnostics (server-wide) | `--format`, `--include-host` |
| `am robot analytics` | Anomaly and remediation summary | `--format`, `--project`, `--agent` |
| `am robot agents` | Agent roster and activity overview | `--active`, `--sort` |
| `am robot contacts` | Contact graph (incoming cross-project requests included) and policy surface | `--format`, `--project`, `--agent` (links on either side) |
| `am robot projects` | Per-project aggregate stats (every project) | `--format` |
| `am robot attachments` | Attachment inventory | `--format`, `--project` |
| `am robot atc` | Live ATC snapshot with local DB fallback when the server is unavailable | `--since`, `--stratum`, `--summary-only`, `--limit` |
| `am robot handoff` | Read-only stale bead ownership and handoff dashboard | `--stale-minutes`, `--active-minutes`, `--fresh-comment-minutes`, `--include-fresh`, `--dry-run` |
| `am robot tui-dump` | TUI freeze escape hatch (alias of `am tui-dump`): the situational snapshot the TUI renders, fetched live or from local SQLite | `--format` |

### Output Formats

- **`toon`** (default at TTY): Token-efficient, compact, optimized for agent parsing
- **`json`** (default when piped): Machine-readable envelope with `_meta`, `_alerts`, `_actions`
- **`md`** (`thread` and `message` only, and their default even when piped): Human-readable narrative for deep context. Pass `--format json` to pipe them into `jq`.

### Search Pages

`am robot search` accepts `--limit` from 1 through 1000 (default 20) and
`--cursor` to continue from the response's `next_cursor`:

```bash
am robot search 'migration' --project /abs/path --limit 50 --format json
am robot search 'migration' --project /abs/path --limit 50 --cursor '<next_cursor>' --format json
```

Keep the query, project, and filters the same when resuming. Stop when
`next_cursor` is absent. Both the existing live-server route and the local
snapshot route carry the requested page size and cursor. Recipient-kind
filtering (`--kind to`, `cc`, or `bcc`) resumes after the last displayed match,
including when more matches remain inside a fetched backend page. Invalid
limits and malformed cursors fail before opening a mailbox. Search pages
reflect the current index; they do not freeze a changing corpus across calls.

`am robot overview` summarizes the whole mailbox; the global `--project` and
`--agent` flags do not scope this command. Message counts use one grouped query,
and active reservations use one candidate scan with release-ledger filtering.
`--counts` returns totals from the same aggregation. The snapshot cache is
process-local, so separate CLI invocations each read the database.

`am robot atc` reads the live ATC snapshot over `/mail/ws-state` when the local server is running and falls back to a local SQLite rollup/liveness view when that snapshot is unavailable. Use `--since` to trim recent decisions/executions, `--stratum` to focus open-stratum counts, and `--summary-only` for the compact health view.

`am robot handoff` correlates in-progress beads with Agent Mail activity, active file reservations, thread mail, and recent comments. It is always read-only: reopen/takeover rows contain proposed `br update ... --status open --json` commands, but agents must inspect reservations, peer dirty work, and the related thread before running them.

### Agent Workflow Recipes

```bash
# Startup triage
am robot status --project /abs/path --agent AgentName

# Immediate urgency pass
am robot inbox --project /abs/path --agent AgentName --urgent --format json

# Incremental monitoring loop
am robot timeline --project /abs/path --agent AgentName --since 2026-02-16T10:00:00Z

# Deep thread drill-down
am robot thread br-123 --project /abs/path --agent AgentName --format md

# Reservation safety check before edits
am robot reservations --project /abs/path --agent AgentName --conflicts --expiring 30

# Heavy verification recommendation with build-slot admission and rch
am robot status --project /abs/path --agent AgentName --format json \
  | jq '.recommendations[] | select(.category == "verification_lane")'
```

---

## Web UI

The server includes a lightweight, server-rendered web UI for humans at `/mail/`. Agents should continue using MCP tools and resources; the web UI is for human review and oversight. Use `/mail/*` for mailbox and task oversight. The authenticated live browser TUI mirror at `/web-dashboard` remains deferred and is not a supported surface.

The project website separately embeds the real production `DashboardScreen` through
`crates/mcp-agent-mail-dashboard-wasm/` and FrankenTUI's browser renderer. That surface
is an interactive, read-only public replay: six SQLite aggregate counts are real, while
all names, paths, messages, and replay events are synthetic. It does not connect to a
visitor's mailbox or expose the deferred `/mail/ws-input` path. The deterministic opening
frame carries 192 synthetic history events, 500 agent rows, 41 project rows, and 200
contact rows so the production dashboard opens at the same busy visual density as a real
operator session without publishing mailbox content. See
[`docs/SPEC-browser-parity-contract-deferred.md`](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/SPEC-browser-parity-contract-deferred.md)
for the shipped replay boundary and the still-deferred live parity contract.

### Routes

| Route | What You See |
|-------|-------------|
| `/mail/` and `/mail/unified-inbox` | Unified inbox across all projects with importance filtering and related-project context |
| `/mail/projects` | Project inventory page for browsing into one mailbox at a time |
| `/mail/{project}` | Project overview with the six most recently active conversations, search, agent roster, and quick links |
| `/mail/{project}/threads` | All project conversations, with subjects, canonical IDs, message counts, timestamps, and older/newer navigation |
| `/mail/{project}/inbox/{agent}` | Reverse-chronological inbox for one agent with pagination and mark-read actions |
| `/mail/{project}/message/{id}` | Full message detail with metadata, recipients, thread preview, and attachments |
| `/mail/{project}/thread/{thread_id}` | Full thread rendering with chronological conversation context |
| `/mail/{project}/thread?thread_id=...` | Query-form conversation link, including dot-only identifiers that browsers normalize in URL paths |
| `/mail/{project}/search?q=...` | Search V3-powered query route with field filters (`subject:foo`, `body:"multi word"`) |
| `/mail/{project}/file_reservations` | Active and historical file reservations |
| `/mail/{project}/attachments` | Messages with attachments and provenance |
| `/mail/{project}/overseer/compose` | Human compose form for pushing high-priority instructions to agents |
| `/mail/api/unified-inbox` | JSON feed backing the unified inbox |
| `/mail/api/projects/{project}/agents` | JSON roster for one project |
| `/mail/archive/*` | Archive browser and time-travel routes |

Auth: HTTP authentication is off when neither `HTTP_BEARER_TOKEN` (including a
credential loaded through `HTTP_BEARER_TOKEN_FILE`) nor JWT auth
is configured; this supports the trusted-local deployment described in
[`SECURITY.md`](./SECURITY.md). Configure a bearer token or JWT before exposing the
server beyond loopback. With auth configured,
`HTTP_ALLOW_LOCALHOST_UNAUTHENTICATED=true` explicitly permits the guarded local
bypass; it is not needed for no-token operation. These transport controls do not
isolate hostile clients sharing the same OS account or bearer credential.

### Browsing conversations

Open **Threads** or **Browse all threads** from a project to browse its conversations
without searching first. The browser defaults to 50 conversations per page;
`?limit=...` accepts up to 200. Conversations are ordered by their latest message's
timestamp and message ID. Older/newer links retain a message watermark, so new
messages do not move conversations between pages during a browsing session. Use
**Latest conversations** to refresh that view.

Each nonblank explicit thread ID is preserved exactly. A message with no thread
ID uses its decimal message ID as its conversation key, joining replies with that
same key. Numeric keys never expand into an unrelated named conversation; `42`
and `0042` stay distinct. Thread links in search, message details, and inboxes use
the same identity rules and remain scoped to the message's project.

The conversation list reads indexed message metadata and hydrates only the selected
subjects. It does not load message bodies or change read/acknowledgement receipts.
The dynamic browser is omitted from static-export project pages.

### Human Overseer

Sometimes you need to redirect agents mid-session. The **Overseer** compose form at `/mail/{project}/overseer/compose` lets humans send high-priority messages directly to any combination of agents.

Overseer messages:

- Come from a special `HumanOverseer` agent (program: `WebUI`, model: `Human`)
- Are always marked **high importance** so they stand out in agent inboxes
- Bypass normal contact policies so you can always reach any agent
- Include a preamble instructing agents to pause current work, handle the request, then resume

Agents see overseer messages in their normal inbox via `fetch_inbox` or `resource://inbox/{name}?project=<abs-path>`. They can reply in-thread like any other message. The send writes the message to SQLite; the background DB-to-archive reconciler then writes its Git archive copy, in the same envelope as agent-to-agent mail, so it is auditable once reconciled.
