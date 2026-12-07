# Server Modes and the am CLI

## Server Modes

### MCP Server (default)

```bash
mcp-agent-mail                          # stdio transport (for MCP client integration)
mcp-agent-mail serve                    # HTTP server with TUI (default 127.0.0.1:8765)
mcp-agent-mail serve --no-tui           # Headless server (CI/daemon mode)
mcp-agent-mail serve --reuse-running    # Reuse existing server on same port
```

### CLI Operator Tool

```bash
am                                      # Start server + TUI (non-interactive: robot status)
am serve-http --port 9000               # Different port
am serve-http --setup                   # Explicitly update detected MCP clients before serving
am serve-http --host 0.0.0.0            # Bind to all interfaces
am serve-http --no-auth                 # Skip authentication (local dev)
am serve-http --path api                # Use /api/ transport instead of /mcp/
am --help                               # Full operator CLI
```

Server startup preserves existing MCP client configuration by default, including
project and user-level URLs. Use `am setup run` to configure clients separately,
or `am serve-http --setup` to update detected clients to that launch's endpoint.
The setup flag can rewrite existing entries; omit it for temporary test servers.

`am agents register` and `am agents create` save the registration token privately
for subsequent `am mail send` calls. Their table, JSON, and TOON output omits the
token by default; structured output includes `registration_token_returned: false`.
Use `--show-token` only when intentionally exporting the credential, for example
`am agents register --project /abs/path --name BlueLake --program codex-cli --model gpt-5 --json --show-token`.
Re-registering the same identity rotates its token and updates the CLI's saved
credential without printing either token. The previous token stops authorizing
sends. This CLI output policy does not change MCP tool responses or the
`am macros start-session` response.

Use the explicit lifecycle commands to replace or revoke only an existing
agent's sender credential, preserving its profile, activity timestamps, and mail:

```bash
am agents rotate-token --project /abs/path --agent BlueLake --json
am agents revoke-token --project /abs/path --agent BlueLake --json
```

Both commands require the current token. They reuse private identity state,
or accept `--sender-token-file /private/path` or `AGENT_MAIL_SENDER_TOKEN`.
Rotation saves the replacement privately before reporting success; add
`--show-token` only for intentional export in table, JSON, or TOON output.
Revocation clears the saved token without deleting the identity record. A
private-state write failure reports that the server-side change already happened
and prints no credential. Repair the private-state path and re-register under
the existing registration policy when a replacement is needed.

The commands delegate to the running server; offline execution retains mailbox
ownership checks. Existing MCP session bindings and trusted-local tokenless
access retain their configured behavior. Supplied stale or revoked credentials
are rejected even when tokenless sending is permitted.

For CLI deployments that require an explicitly supplied sending credential, set
`AGENT_MAIL_REQUIRE_EXPLICIT_SENDER_TOKEN=1`. `am mail send` then requires
`--sender-token`, `--sender-token-file`, or `AGENT_MAIL_SENDER_TOKEN`; it refuses
to borrow a token from persisted agent identity state. The same resolver applies
to queued-send replay, token rotation/revocation, and contact handshakes (use the
environment variable where the command has no token flag). The default retains
automatic token reuse.
This controls CLI token selection; it does not establish MCP session ownership
or isolate hostile processes sharing the same OS account. Server-side verified
send enforcement remains `MESSAGING_FAIL_CLOSED_SEND_PROFILE=true`.

#### Session-bound agent identity (opt-in)

Available since v0.3.39 (see [CHANGELOG.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/CHANGELOG.md)).
Set `MESSAGING_SESSION_IDENTITY=true` on the server to let an MCP session act as
the identities it established without a registration token in the model-visible
transcript:

- **The session.** Over stdio, the session is the client's server process. Over
  Streamable HTTP, a successful `initialize` returns an `Mcp-Session-Id` header;
  requests that send it back (over any connection) share the session, and
  `DELETE` on the MCP endpoint with the header ends it. A session is tied to the
  `Authorization` it was created under: another credential, an unknown id or an
  expired id (24 h idle) receives HTTP 404 before any tool runs. Sessions live in
  memory, so a restart ends them. On 404, initialize again without the old session
  header, then establish the identities the new session will act as. Failed
  initialization never creates a session or evicts a live one. Requests without
  a session header retain the default stateless behavior. Bearer/JWT authorization
  is still checked on every request:
  this is identity context inside an authorized connection, not authentication.
- **Binding.** `create_agent_identity` (use `return_registration_token: false`
  to keep the token out of the transcript) binds the new agent, and so does a
  `register_agent` that creates its agent. Naming an existing agent never binds
  it.
- **Acting as a bound agent.** `send_message` / `reply_message` from the session
  as a bound agent are verified without `sender_token` (`"verified_sender": true,
  "sender_verification": "session"`), including under
  `MESSAGING_FAIL_CLOSED_SEND_PROFILE`.
- **No borrowed names.** A session that holds an identity in a project cannot,
  in that project, send/reply, read an inbox (`fetch_inbox`,
  `fetch_inbox_events`, or that project's view in `fetch_inbox_product`), mark
  read or acknowledge, reserve/renew/release files, manage build slots, request
  a forced reservation release, or re-register (rewriting the profile and
  rotating the token) as any other
  agent: those calls fail with `SESSION_IDENTITY_MISMATCH` (a send or reply that
  carries the other agent's own `sender_token` is still accepted). A session
  holding no identity in the project keeps the trusted-local behavior.
- **Database outages.** ACKs and reservation releases can be queued durably
  after the acting identity is authorized. If an outage prevents that check
  and the session holds a potentially relevant binding, the call returns the
  database error without queuing an intent, even for its own supplied name.
  Retry after database access recovers. Already authorized intents remain
  replayable when another session triggers recovery.
- **Lifecycle.** `retire_agent` / `deregister_agent` drop the identity from the
  calling session; lifecycle authorization itself is unchanged (registration
  token, or a bound tmux pane over stdio).

This does not authenticate the model, provider or OS process, and it cannot
isolate hostile clients that share one bearer credential and can read each
other's session ids.

When an interactive `am` finds a healthy Agent Mail service already serving the
configured endpoint, it defaults to an attach/takeover/quit prompt
(`AM_ATTACH_MODE=ask`). Enter chooses a read-only view of the service's
`/mail/ws-state` snapshot; that attachment does not stop or restart the service,
acquire a mutation lock, or run service-control commands. Set
`AM_ATTACH_MODE=attach` to select it without prompting. Choose takeover, pass
`--takeover`, or set `AM_ATTACH_MODE=takeover` for an explicit local replacement
through the supervised service-control path; a managed service is restored when
the local session ends. If this decision runs without interactive stdin, the
default is read-only attachment.

### Dual-Mode Interface

This project keeps MCP server and CLI command surfaces separate:

| Use case | Entry point | Notes |
|---------|-------------|-------|
| MCP server (default) | `mcp-agent-mail` | Default: MCP stdio transport. HTTP: `serve`. |
| CLI (operator + agent-first) | `am` | Recommended CLI entry point. |
| CLI via single binary | `AM_INTERFACE_MODE=cli mcp-agent-mail` | Same CLI surface, one binary. |

Running CLI-only commands via the MCP binary produces a deterministic denial on stderr with exit code `2`, and vice versa, preventing accidental mode confusion in automated workflows.

---

## Operator CLI Surface

`am` is more than a launcher. It is the operator surface for runtime control, diagnostics, migration, exports, benchmarking, and agent-facing non-interactive workflows. In non-interactive contexts, bare `am` automatically falls back to robot output instead of trying to launch a blocking TUI.

### Command Families

| Surface | Subcommands / form | What it is for |
|---------|--------------------|----------------|
| Runtime | `serve-http`, `serve-stdio`, `service install|status|logs|restart`, `check-inbox`, `inbox-events` | Start the server, run stdio MCP, manage a background service, poll inbox state, or resume a durable inbox monitor |
| Quality gates | `ci`, `verify`, `lint`, `typecheck`, `bench` | Run the native quality pipeline, build-slot-protected verification lanes, and CLI/perf baselines |
| E2E and determinism | `e2e list|run|show`, `golden capture|verify|list`, `flake-triage scan|reproduce|detect` | Test transports and workflows, guard CLI output contracts, and triage flaky failures |
| Share and deploy | `share export|update|preview|verify|decrypt|wizard|static-export`, `share deploy validate|tooling|verify|verify-live` | Build portable mailbox bundles, preview them, and validate live static deployments |
| Archive and recovery | `archive save|list|restore`, `doctor ...` (28 verbs: `check`, `health`, `triage`, `locks`, `drain`, `fix`, `undo`, `repair`, `reconstruct`, ...; see Family Detail) | Snapshot mailbox state, scan/archive hygiene, normalize safe archive debt, or repair/rebuild SQLite from the Git archive |
| Coordination data | `agents ...`, `mail ...`, `contacts ...`, `macros ...`, `file_reservations ...`, `acks ...`, `list-acks` | Operate directly on the same concepts the MCP tools expose |
| Project and product routing | `projects ...`, `products ...`, `list-projects`, `beads ...` | Manage project identity, cross-project product groupings, and task-tracker views |
| Platform and setup | `setup run|status`, `config set-port|show-port`, `amctl env`, `tooling ...`, `docs insert-blurbs` | Bootstrap connectors, inspect runtime config, introspect tool schemas/metrics/locks, and stamp docs |
| Migration and lifecycle | `legacy detect|import|status`, `upgrade`, `migrate`, `self-update`, `am-run`, `guard ...` | Migrate Python installs, perform DB-format upgrades, run slot-aware build commands, and manage guard hooks |
| Break-glass admin | `clear-and-reset-everything` | Fully reset local state after optional archival. A running server holding the mailbox is stopped for the wipe: a systemd user service or LaunchAgent through its manager (and started again afterwards), any other Agent Mail process with SIGTERM, then SIGKILL after a grace period. Use sparingly. |

### Managed service credentials

`am service install` stores the selected bearer token in
`$XDG_CONFIG_HOME/mcp-agent-mail/service-token` (default:
`~/.config/mcp-agent-mail/service-token`). It writes that file and the systemd
unit or launchd plist atomically with owner-only permissions (`0600`). Service
definitions contain only `HTTP_BEARER_TOKEN_FILE`, so inspecting the unit, plist,
or service-manager environment does not disclose the credential. The server
reads the file directly without copying its contents into the process environment.

Re-run `am service install` after upgrading to replace an older definition that
embeds the token. Reinstallation preserves the configured credential, migrates
an existing service's inline token when no newer token is configured, and repairs
file permissions. Installations using `--no-auth` do not create or reference a
credential file. Service installation does not rewrite your `config.env`.

`HTTP_BEARER_TOKEN_FILE` can also be set in the process environment or user-global
`config.env`. It takes precedence over `HTTP_BEARER_TOKEN` and must name an absolute
path to a regular, readable file without symlink traversal. The contents are the
literal UTF-8 token, without shell or dotenv quoting; one final LF or CRLF is
allowed. An explicitly selected missing, empty, malformed, or unsafe file blocks
startup instead of disabling authentication. Keep manually supplied files private
with `chmod 600`.

### Setup Drift Reports

`am setup status` is read-only. It inventories supported MCP clients, reports the
current redacted server entry beside the expected entry, and labels drift such
as `missing_file`, `legacy_stdio`, `stale_http_path`, `wrong_bearer_header`,
`wrong_startup_timeout`, `duplicate_server_entries`, and `unsupported_config`.

Use the reported remediation in two steps:

```bash
am setup status --format json
am setup run --dry-run --project-dir "$PWD" --format toon
am setup run --yes --project-dir "$PWD" --format toon
```

For bearer-header checks, pass `--token` to `am setup status` or configure the
expected token through `HTTP_BEARER_TOKEN_FILE` or `HTTP_BEARER_TOKEN` /
`config.env`; status output redacts token values. Setup uses the same selected
token-file credential as the server.

### Family Detail

| Family | Current subcommands / modes |
|--------|------------------------------|
| `share` | `export`, `update`, `preview`, `verify`, `decrypt`, `wizard`, `static-export`, `deploy validate`, `deploy tooling`, `deploy verify`, `deploy verify-live` |
| `archive` | `save`, `list`, `restore` |
| `guard` | `install`, `uninstall`, `status`, `check` |
| `file_reservations` | `list`, `active`, `soon`, `reserve`, `renew`, `release`, `conflicts` |
| `acks` | `pending`, `remind`, `overdue` |
| `projects` | `mark-identity`, `discovery-init`, `adopt` |
| `mail` | `status`, `send`, `reply`, `inbox`, `read`, `ack`, `search`, `summarize-thread`, `replay-queued`, `discard-queued` |
| `products` | `ensure`, `link`, `status`, `search`, `inbox`, `summarize-thread` |
| `doctor` (28 verbs) | `check`, `health`, `triage`, `locks`, `drain`, `fix`, `undo`, `ls`, `explain`, `fixers`, `capabilities`, `robot-docs`, `artifacts`, `reclaim`, `selftest`, `mcp-selftest`, `write-selftest`, `support-bundle`, `repair`, `reconstruct`, `backups`, `restore`, `archive-scan`, `archive-verify`, `archive-normalize`, `fix-orphan-refs`, `pack-archive`, `vacuum` |
| `agents` | `register`, `create`, `list`, `show`, `detect`, `reap`, `resolve-pane` |
| `tooling` | `directory`, `schemas`, `metrics`, `metrics-core`, `diagnostics`, `locks`, `decommission-fts` |
| `macros` | `start-session`, `prepare-thread`, `file-reservation-cycle`, `contact-handshake` |
| `contacts` | `request`, `respond`, `list`, `policy` |
| `beads` | `ready`, `list`, `show`, `status` |
| `setup` | `run`, `status` |
| `golden` | `capture`, `verify`, `list` |
| `flake-triage` | `scan`, `reproduce`, `detect` |
| `robot` | `status`, `inbox`, `timeline`, `overview`, `thread`, `search`, `message`, `navigate`, `reservations`, `metrics`, `health`, `analytics`, `agents`, `contacts`, `projects`, `attachments`, `atc`, `handoff`, `tui-dump` |
| `verify` | `cargo-fmt`, `cargo-check`, `cargo-clippy`, `cargo-test`, `e2e-list`, `e2e-stdio`, `bench-quick`, `reliability-coverage` |
| `legacy` | `detect`, `import`, `status` |
| `service` | `install`, `uninstall`, `status`, `logs`, `restart` |

### Durable Inbox Event Cursors

`am inbox-events` is the CLI for restart-safe inbox monitors. It reads
append-only, body-free delivery events oldest first; its `--after` value is a
delivery cursor, never a message ID. Persist `next_cursor` only after the
corresponding events have been processed.

```bash
# Establish a durable starting position without consuming events.
am inbox-events --project /abs/path --agent BlueLake --position-now --format json

# Resume from the last processed delivery cursor.
am inbox-events --project /abs/path --agent BlueLake --after 42 --limit 100 --format json
```

Each page includes `events`, `next_cursor`, `has_more`,
`oldest_available_cursor`, and `tail_cursor`. Retention records durable loss
markers for the affected recipient. Deleting another recipient's mail does
not expire your cursor, and deleting the newest or every retained event does
not move your durable tail backwards.

If retention removed a delivery after your saved position, the read fails
with code `cursor_expired` (the `fetch_inbox_events` tool reports
`CURSOR_EXPIRED`). This also detects holes inside retained history, even when
older events remain. The error's `oldest_available_cursor` identifies the first
position after the lost history; after handling the loss according to your
recovery policy, resume with `--after` set to that value minus one. The page's
`oldest_available_cursor` still describes its oldest retained event. To
intentionally start monitoring only future mail, use `--position-now`.

A cursor beyond the durable tail fails with `cursor_ahead` (`CURSOR_AHEAD`);
check that the cursor belongs to this mailbox and recipient before choosing a
new position. The migration preserves the database's existing issued-cursor
ceiling, including when all events were already deleted. It cannot reconstruct
which recipients lost events before durable retention markers were introduced.

---

## Deployment Validation

```bash
# Export a bundle
am share export -o /tmp/agent-mail-bundle --no-zip

# Verify a live deployment against the bundle
am share deploy verify-live https://example.github.io/agent-mail \
  --bundle /tmp/agent-mail-bundle \
  --json > /tmp/verify-live.json

# Inspect verdict
jq '.verdict, .summary, .config' /tmp/verify-live.json
```

Exit codes: `0` = pass, `1` = fail.
