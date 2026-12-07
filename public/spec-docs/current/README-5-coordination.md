# File Reservations and Coordination

## File Reservations for Multi-Agent Editing

Before editing, agents reserve file paths to avoid conflicts:

```
file_reservation_paths(project_key, agent_name, paths=["src/**"], ttl_seconds=3600, exclusive=true)
```

The pre-commit guard (`mcp-agent-mail-guard`) installs as a Git hook and blocks commits that touch files reserved by other agents. Reservations are advisory, TTL-based, and support glob patterns.

New reservation artifacts are named
`id-<reservation-id>-g<db-generation>.json` and carry the same generation in
their JSON. This prevents a re-created SQLite database from overwriting an
older generation's row-id artifact. Readers still recognize legacy
`id-<reservation-id>.json` artifacts; parity reports stamped artifacts from a
different live generation as foreign-generation debris rather than current
reservation drift.

The guard has narrow operational exemptions: `.beads/**` metadata is always
exempt so shared task-state commits cannot be stranded, and an agent's own
reservation does not conflict with its commit. Source files reserved by another
agent remain protected. When no matching mailbox archive can be found (including
a proven slug collision), the hook emits a warning and allows the commit rather
than turning stale/missing mailbox state into a universal commit gate.

The pre-push hook lists the paths a push touches with one streamed
`git rev-list | git diff-tree --stdin` pipeline per pushed ref, so its cost no
longer grows with a git process per commit. The scan is bounded by
`AGENT_MAIL_GUARD_PUSH_MAX_COMMITS` (default 2000 commits per ref, newest
first), `AGENT_MAIL_GUARD_PUSH_MAX_PATHS` (default 100000 path records per
ref) and `AGENT_MAIL_GUARD_PUSH_TIMEOUT_SECS` (default 120 seconds for the
whole push); `0` removes a bound. Reaching a bound truncates the scan: the
paths already read are still checked, and if none of them conflicts while
another agent holds an active lease, the hook fails closed (exit 2) naming what
was skipped and which variable to raise, the same way every other unfinished
inspection does. `AGENT_MAIL_GUARD_MODE=warn` turns that into a warning.

Installing with `am guard install <project> <repo> --prepush` also installs a
composed post-commit hook. It independently checks the exact committed snapshot
against active reservations, including both rename endpoints and every merge
parent. A complete check in block mode records a private, signed admission in
the repository's Git metadata. A later editing lease can then protect the next
editor's work without vetoing publication of that already admitted commit.
The pre-commit guard still checks staged changes; publishing never modifies
the index or working tree.

Pre-push skips only individually admitted commit objects. It still checks
unadmitted ancestors and commits created without a successful admission, using
the same scan bounds. Commit timestamps, branch names, replacement refs and
grafts do not establish admission. Receipts are bound to the canonical
repository, project and archive authority and the generated guard policy;
copying receipts to another repository or changing that authority cannot reuse
them. A failed or incomplete post-commit check leaves the commit unadmitted
and prints a warning, since Git cannot veto a commit from that hook.
Explicit bypass, disabled enforcement and warn mode never record admission.
Ambiguous or malformed reservation evidence cannot record it either. Existing
user hooks remain composed and are restored when the guard is uninstalled.
Reinstall with `--prepush` to enable admission in repositories with older hooks.
Shallow repositories, and platforms without directory-relative no-follow file
operations, retain the ordinary pre-push reservation check without admission.

| Area | Reserve glob |
|------|-------------|
| Core types/config | `crates/mcp-agent-mail-core/src/**` |
| SQLite layer | `crates/mcp-agent-mail-db/src/**` |
| Git archive | `crates/mcp-agent-mail-storage/src/**` |
| Tool implementations | `crates/mcp-agent-mail-tools/src/**` |
| TUI | `crates/mcp-agent-mail-server/src/tui_*.rs` |
| CLI/launcher | `crates/mcp-agent-mail-cli/src/**` |

### Message and Thread Context Through the Server

Use `--server` when the running daemon can answer but a new local database
connection cannot be admitted:

```bash
am robot message 1234 --project /abs/path --server --format json
am robot thread 1234 --project /abs/path --server --limit 200 --format md
am thread TKT-123 --project /abs/path --server --since 2026-01-01T00:00:00Z
```

These commands preserve the normal message/thread output, including sender
program/model, acknowledgement counts, message neighbours, whole-thread
participants, and the newest `--limit` messages in chronological order with
their full-thread positions. `--since` filters the count and displayed window;
the subject and participants still describe the whole conversation. They pin
the configured endpoint and bearer token, verify stored project identity, and
never open a local mailbox or fall back to an archive. Older servers without
complete context support are rejected explicitly. As with other MCP resources,
BCC identities are redacted and excluded from the participant list.

MCP clients can request these envelopes using
`resource://message/<id>?project=<slug>&context=true&format=json` or
`resource://thread/<id>?project=<slug>&context=true&limit=200&include_bodies=true&format=json`.
Thread context accepts `since_ts` as an ISO-8601 timestamp. The versioned
envelope includes stored project identity, a capture time and `complete=true`.
All context fields come from one read snapshot. The server refuses conversations
with more than 10,000 messages or receipt rows, more than 1,000 displayed
messages, or more than 4 MiB of context; it never silently truncates those
bounds. Resources without `context=true` keep their existing response formats.

### Complete Reservation Reads Through the Server

Ordinary `resource://file_reservations/<slug>` pages include optional activity
hints. Filesystem and Git enrichment share a 100 ms cooperative time budget;
Git history is also capped at 1,000 commits per page and diffs are restricted
to the reserved paths. `last_git_activity_ts` reports a recent touch found
within `FILE_RESERVATION_ACTIVITY_GRACE_SECONDS`, not an exhaustive historical
last-touch lookup. It is null if no recent touch was established. When the
scan is incomplete, `stale_reasons` includes `git_activity_unknown`
and `stale` remains false. Cancelling or abandoning a read stops its worker
at the next checkpoint; a single filesystem or libgit2 call cannot be
interrupted. Bounded reads always use libgit2, independently of the legacy
`AM_GIT_LS_FILES_SHELL` and `AM_GIT_RESERVATION_ACTIVITY_SHELL` escape hatches
for the single-pattern force-release probe. Snapshot modes omit activity
enrichment entirely.

Use `--server` to read reservations through the configured authenticated MCP
endpoint while the server owns the mailbox:

```bash
am reservations --project /abs/path --all --json --server
am file_reservations active /abs/path --server
am file_reservations list /abs/path --all --server
```

These reads now use a complete database snapshot and can return more than the
resource's normal 250-row page. Project identity, holder identities, lease rows,
and the active-lease cutoff come from the same read snapshot. Historical leases
retain their holder names even when those agents have retired. Navigation still
applies the requested ordering and page after obtaining the complete set.

MCP clients can request the same envelope with
`resource://file_reservations/<slug>?snapshot=true&active_only=true&format=json`.
It includes `schema_version`, `complete`, `project`, `agents`, `captured_ts`,
`active_only`, `count`, and `reservations`. Set `active_only=false` to include
released and expired leases. Snapshot mode accepts no `limit` or `offset` and
refuses results exceeding 10,000 reservations, 10,000 holder identities, or
4 MiB of JSON. For history reads (`active_only=false`), a CLI receiving this
specific capacity refusal negotiates `snapshot_pages=true` with the same
authenticated server. The server captures a larger bounded set once, then
returns immutable pages of at most 250 rows and 4 MiB each. This supports
`am file_reservations list <project> --all` beyond the single-response limits
without opening another database connection in the CLI.

Paged snapshots allow at most 100,000 reservations and holder identities and
64 MiB of serialized pages, including repeated identity metadata. All rows,
holder names, release states, and ordering (`created_ts`, then `id`) come from
one database read snapshot. Changes after capture appear only in a new read.
Each page includes `consistency: "materialized_snapshot"`, `snapshot_token`,
`captured_ts`, `total_count`, `offset`, `count`, and an explicit `next_offset`
(null on the terminal page), alongside `project`, `agents`, `active_only`, and
`reservations`. `captured_ts` marks capture start, not an exact historical query
timestamp. Continue with the same URI plus `snapshot_token=<token>` and
`offset=<next_offset>`; do not supply `snapshot` or `limit` in paged mode.

Tokens expire 300 seconds after publication, do not survive server restart,
and remain bound to the mailbox engine generation, project identity, and
active/history scope. Every continuation requires normal server authentication.
New pages advertise `supports_release: true`. Once a client finishes or abandons
the read, it can free the snapshot using the same URI with its `snapshot_token`
and `snapshot_release=true`, omitting `offset`. Release is authenticated, scoped,
and idempotent; page retries remain valid until release or expiry. The CLI makes
this best-effort cleanup request after success or a pagination failure, with a
two-second request timeout. Cleanup failure does not replace the listing or its
original error; expiry handles crashes, lost connectivity, and older paged servers
that do not advertise release.
The server retains at most four snapshots within a 128 MiB serialized cache
budget; in-progress captures reserve capacity too. A full cache, expired token,
oversized individual row/identity metadata, or exceeded aggregate bound is an
explicit error. The CLI validates every page, permits at most 1,024 requests
within a 300-second history-read budget, and displays nothing until the entire
set and final project identity checks succeed. Retry a failed read from the
beginning; partial results are never reported as complete.

This path requires both the updated CLI and server. Older servers that return
only ordinary arrays cannot provide the paged snapshot guarantee; the CLI
retains the original size refusal and gives an upgrade/restart hint. Existing
small legacy reads still require a short explicit page to prove completeness.
Active-only safety reads retain the original single-snapshot limits. Ordinary
resource reads without either snapshot mode keep independent `limit`/`offset`
pagination and are not a consistent snapshot. Server rejection diagnostics
retain the numeric error code and sanitized reason; only actual HTTP
authentication failures receive authentication guidance.

---

## Multi-Agent Coordination Workflows

### How Agents Interact (Protocol Flow)

```mermaid
sequenceDiagram
    participant A as Agent A (GreenCastle)
    participant S as Agent Mail Server
    participant B as Agent B (BlueLake)

    A->>S: ensure_project(human_key="/abs/path")
    A->>S: register_agent(project_key="/abs/path", program="claude-code")
    S-->>A: identity: GreenCastle

    B->>S: register_agent(project_key="/abs/path", program="codex-cli")
    S-->>B: identity: BlueLake

    A->>S: file_reservation_paths(project_key="/abs/path", agent_name="GreenCastle", paths=["src/auth/**"], exclusive=true)
    S-->>A: reserved ✓

    B->>S: file_reservation_paths(project_key="/abs/path", agent_name="BlueLake", paths=["src/auth/**"], exclusive=true)
    S-->>B: CONFLICT — reserved by GreenCastle

    B->>S: file_reservation_paths(project_key="/abs/path", agent_name="BlueLake", paths=["tests/api/**"], exclusive=true)
    S-->>B: reserved ✓

    A->>S: send_message(project_key="/abs/path", sender_name="GreenCastle", to=["BlueLake"], thread_id="FEAT-123", ack_required=true)
    S-->>B: new message in inbox

    B->>S: fetch_inbox(project_key="/abs/path", agent_name="BlueLake")
    S-->>B: [message from GreenCastle]

    B->>S: acknowledge_message(project_key="/abs/path", agent_name="BlueLake", message_id=1482)
    S-->>A: ack received ✓

    A->>S: release_file_reservations(project_key="/abs/path", agent_name="GreenCastle", paths=["src/auth/**"])
    S-->>A: released ✓
```

### Same Repository

1. **Register identity:** `ensure_project(human_key=<abs-path>)` + `register_agent(project_key=<abs-path>, ...)`
2. **Reserve files before editing:** `file_reservation_paths(project_key, agent_name, paths=["src/**"], ttl_seconds=3600, exclusive=true)`
3. **Communicate with threads:** `send_message(..., thread_id="FEAT-123")`, check with `fetch_inbox`, acknowledge with `acknowledge_message`
4. **Quick reads:** `resource://inbox/{Agent}?project=<abs-path>&limit=20`
5. **Tell the whole project once:** address the project's shared mailbox as `project:<slug>` (or `project:<human_key>`). Available since v0.3.39 (see [CHANGELOG.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/CHANGELOG.md)):

   ```
   send_message(project_key="/abs/path", sender_name="GreenCastle",
                to=["project:abs-path"], subject="Schema freeze until 18:00",
                body_md="Do not touch migrations/ until the release is cut.", ack_required=true)
   ```

   - The message is stored **once**, with one project delivery: no per-agent copies, rows, signals or archive inbox files. This is not `broadcast` (which stays rejected).
   - Every other non-retired agent of the project that was registered when the message was sent sees it in `fetch_inbox` (and `resource://inbox/...`, `am robot inbox`) with `"via": "project"`. An agent that joins later is not handed the backlog; project history stays readable through threads, `fetch_topic` and search. An agent whose `contact_policy` is `block_all` opts out, and a direct to/cc/bcc delivery to the same agent takes precedence so nothing appears twice.
   - Read and acknowledgement state is per agent and recorded lazily: `fetch_inbox` read receipts, `mark_message_read`, `acknowledge_message` and `mark_all_read` record only the calling agent's state. `get_message_delivery_receipt` reports the delivery under `project_mailbox` with each visible agent's read/ack state.
   - It can be combined with named recipients in `to`/`cc`, cannot be `bcc`, and can only name the sender's own project. Replies may address it too.
   - Retention treats a project message as settled only after every agent that can see it has read it (and acknowledged it when required). Archive reconstruction restores the delivery from the canonical message's `to`/`cc` envelope, and salvage restores the per-agent receipts.
   - Restart-safe monitors see it too: a project delivery appends one event to the durable `fetch_inbox_events` / `am inbox-events` cursor ledger, and each visible agent's page includes it (`"kind": "project"`) under the same single cursor.
   - `am robot overview` and `am robot overview --counts` include each visible agent's unread, urgent-unread, and overdue acknowledgement obligations. One shared message can therefore count for several agents, while a named recipient is counted only once; generating the overview never creates receipts or marks mail read.

### Across Different Repos

- **Option A (single project bus):** Register both repos under the same `project_key`. Keep reservation patterns specific (`frontend/**` vs `backend/**`).
- **Option B (separate projects):** Each repo has its own `project_key`. Link two agents with a contact handshake, then address the other agent with a project-qualified name:

  ```
  macro_contact_handshake(project_key="/abs/path/frontend", requester="BlueLake",
                          target="GreenCastle", to_project="/abs/path/backend",
                          auto_accept=true)
  send_message(project_key="/abs/path/frontend", sender_name="BlueLake",
               to=["GreenCastle@/abs/path/backend"], subject="API change",
               body_md="Please bump /v2.", thread_id="br-124", ack_required=true)
  ```

  - `Name@project` takes the project's human key or its slug (as returned by `ensure_project` and listed by `resource://projects`), and so does the older `project:<project>#Name` form. The qualified name is resolved in that project only and is never auto-registered.
  - The message is delivered only while an approved, unexpired contact link exists between the two agents (in either direction). Without one the send fails with `CONTACT_REQUIRED` and a ready `macro_contact_handshake` call; a blocked link or a `block_all` recipient fails with `CONTACT_BLOCKED`. This holds even when the recipient's own contact policy is `open`.
  - The message is stored in the recipient's project, so the recipient reads it with its ordinary `fetch_inbox`, acknowledges it with `acknowledge_message`, and answers with `reply_message` in its own project. A default reply to a message from another project goes back to the original sender in that sender's project over the same link.
  - One message lives in one project: a send may address agents of one other project, or local agents, but not both (`INVALID_ARGUMENT`; send twice instead).
  - A plain name still addresses only the sender's project. Naming a contact from another project, or an agent registered in another project of the same product, is refused with `CROSS_PROJECT_RECIPIENT` (the error carries the qualified address to use); no same-name placeholder is created.

  The product bus (`fetch_inbox_product`, `search_messages_product`, `summarize_thread_product`) aggregates an agent's inboxes and threads across the linked projects.

### External Git Coordination (opt-in)

`mcp-agent-mail` serializes its own in-process git shell-outs via
per-repo `flock` on `<repo>/.git/am.git-serialize.lock`. External tools
(wrapper scripts, editor integrations, CI) can honor the same sentinel
by invoking git through `scripts/git-with-amlock.sh`:

```bash
# one-time: put the wrapper on PATH
install -m755 scripts/git-with-amlock.sh ~/.local/bin/git-with-amlock

# per-shell: resolve an "am-aware" git for automation
export GIT_BIN="$(command -v git-with-amlock || command -v git)"
alias gitam='"$GIT_BIN"'

# your automation invokes gitam instead of git:
gitam status
gitam commit -m 'synced'
```

**Scope of the mitigation:**

- mcp-agent-mail's own in-process calls → always coordinated
  (automatic).
- External tools that opt into the wrapper → coordinated.
- Your IDE running `git commit` directly, with no wrapper →
  **still races**. The only complete mitigation for that case is to
  set `AM_GIT_BINARY` to a safe git binary, or upgrade/downgrade the
  system git. See the
  [Known-bad git versions](./README-8-operations.md#known-bad-git-versions) section.

The wrapper honors `AM_GIT_BINARY` for binary selection and
`AM_GIT_FLOCK_TIMEOUT_SECS` (default 60s) for the bounded wait cap.
Exit code 75 (`EX_TEMPFAIL`) signals a flock timeout.

### With Beads Task Tracking

Agent Mail pairs with [Beads](https://github.com/Dicklesworthstone/beads_rust) (`br`) for dependency-aware task selection:

1. **Pick ready work:** `br ready --json` (choose highest priority, no blockers)
2. **Reserve edit surface:** `file_reservation_paths(..., reason="br-123")`
3. **Announce start:** `send_message(..., thread_id="br-123", subject="[br-123] Start: <title>", ack_required=true)`
4. **Work and update:** Reply in-thread with progress
5. **Complete and release:** `br close 123`, `release_file_reservations(...)`, final Mail reply

Use the Beads issue ID (`br-123`) as the Mail `thread_id` and prefix message subjects with `[br-123]` to keep everything linked.
