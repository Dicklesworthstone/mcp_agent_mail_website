# Development, Performance and Diagnostics

## Development

```bash
# Quality gates
cargo fmt --check
cargo clippy --workspace --all-targets -- -D warnings
cargo check --workspace --all-targets
cargo test --workspace

# Compatibility and Rust-native conformance tests
cargo test -p mcp-agent-mail-conformance

# Run specific crate tests
cargo test -p mcp-agent-mail-db
cargo test -p mcp-agent-mail-tools
cargo test -p mcp-agent-mail-server

# E2E tests
tests/e2e/test_stdio.sh         # MCP stdio transport
tests/e2e/test_http.sh           # HTTP transport
tests/e2e/test_guard.sh          # Pre-commit guard
tests/e2e/test_macros.sh         # Macro tools
tests/e2e/test_share.sh          # Share/export
tests/e2e/test_dual_mode.sh      # Mode switching
scripts/e2e_cli.sh               # CLI integration (99 assertions)

# Native E2E runner (authoritative path)
am e2e list
am e2e run --project .                 # all suites
am e2e run --project . stdio http      # selected suites
am e2e run --project . --include tui_  # pattern include
am e2e run --project . tui_full_traversal  # traversal + flash + soak regression gate
am e2e run --project . --tag reliability --release-scorecard  # reliability release gate
#   ^ runs every @tags: reliability suite (incl. the incident_corpus harness) and writes
#     tests/artifacts/release_scorecard/<ts>/release_scorecard.json (per-suite rows +
#     per-incident-class rows with anchors + a combined release_ready verdict)

# Legacy compatibility shim (deprecated primary path)
./scripts/e2e_test.sh stdio
# rollback guard: AM_E2E_FORCE_LEGACY=1 ./scripts/e2e_test.sh stdio

# Benchmarks
cargo bench -p mcp-agent-mail

# Multi-agent builds: offload heavy cargo work through rch
rch exec -- cargo check --workspace --all-targets

# Shared-checkout verification lanes: acquire a build slot, run through rch, preserve logs
am verify cargo-check --path . --agent AgentName --block-on-conflicts
am verify cargo-clippy --path . --agent AgentName --block-on-conflicts
am verify cargo-test --path . --agent AgentName --block-on-conflicts
am verify e2e-stdio --path . --agent AgentName --block-on-conflicts
am verify bench-quick --path . --agent AgentName --block-on-conflicts
```

`am verify` is a thin `am-run` lane mapper. It always shows the exact command, uses a `verify-*` build slot even when `WORKTREES_ENABLED` is not set in the shell, routes cargo-heavy work through `rch exec -- ...`, and writes `command.json`, `stdout.log`, `stderr.log`, `exit_code.txt`, and `result.json` under `STORAGE_ROOT/artifacts/verify/<timestamp>-<lane>/` unless `--artifact-dir` is supplied.

`result.json` includes `rch_proof.status`, `child_exit_code`, and the final proof `exit_code`. For `rch exec` lanes, a zero-exit child is only green when the captured output includes a positive remote-execution marker. Local fallback or missing remote proof fails closed, writes `rch_proof_failure.txt`, and best-effort captures `rch_status_workers.json` plus `rch_queue.json` so operators can distinguish a remote test failure from transport/sync/fleet degradation.

Release evidence for robot/doctor fields must prove the installed `am` binary, not only the source-built test binary. For parity-sensitive fields such as `forensic_timeline`, search-index health, recovery status, artifact links, next actions, and redaction, run the installed-binary parity gate against the release candidate installed on the same host or remote worker:

```bash
AM_INSTALLED_BINARY_PARITY_BIN=/path/to/installed/am \
  rch exec -- cargo test -p mcp-agent-mail-cli --test it \
  integration_runs::installed_binary_parity_probe_compares_source_and_installed_am -- --ignored --nocapture
```

The gate writes `tests/artifacts/installed_binary_parity/<run>/parity_report.json` with one pass/fail row per required JSON path, redacted source/installed values, value-mismatch status, and redacted command metadata. If the candidate lacks fields that source tests rely on, or returns different required values, the report is red and the release is not closed. A local direct `am doctor check --json` or `am robot ... --format json` probe is useful for quick inspection, but it is not sufficient release evidence unless paired with this parity report and an `rch exec -- ...` cargo proof.

Use `--dry-run` to inspect the lane without running it. Use `--no-block-on-conflicts` only when the slot conflict is understood and you intentionally want advisory behavior.

### E2E Entrypoint Policy (T9.9)

- Native `am e2e` is authoritative for operator and CI invocation.
- `scripts/e2e_test.sh` remains compatibility-only and emits deprecation guidance.
- Rollback condition: set `AM_E2E_FORCE_LEGACY=1` only if native runner regression is confirmed.

Verification checklist:
- `am e2e list` and `am e2e run --project . <suite>` succeed for targeted suites.
- Artifact repro commands reference `am e2e run` (not script-first commands).
- CI/release docs and runbooks do not present `scripts/e2e_test.sh` as the primary command.

### Verification Realism Policy

The canonical realism and closure policy lives in [docs/VERIFICATION_COVERAGE_LEDGER.md](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/docs/VERIFICATION_COVERAGE_LEDGER.md).

- `R0` and `R1` are the lanes that carry closure weight.
- `R2` and `R3` substitutes are second-best evidence and must name their compensating real-path coverage.
- Stub-only lanes do not close transport, persistence, install/update, search-quality, LLM-quality, crypto/share, or operator-surface claims by themselves.

### Key Dependencies

| Crate | Purpose |
|-------|---------|
| `asupersync` | Structured async runtime (channels, sync, regions, HTTP, testing) |
| `fastmcp-rust` / `fastmcp` | MCP protocol implementation (JSON-RPC, stdio, HTTP transport) |
| `sqlmodel_rust` / `sqlmodel` | SQLite ORM (schema, queries, migrations, pool) |
| `frankentui` | TUI rendering (widgets, themes, accessibility, markdown, syntax highlighting) |
| `frankensearch` | Hybrid search engine (lexical + semantic, two-tier fusion, reranking) |
| `br` (external CLI) | Issue tracking integration |
| `toon` | Token-efficient compact encoding for robot mode output |

---

## Performance and Benchmarking

The repository carries both stress tests and reproducible benchmark baselines. The two serve different purposes:

- **Stress suites** answer “does the system stay correct under ugly concurrency?”
- **Bench suites** answer “how fast is the operator and mailbox path right now?”

### Native `am bench`

The native CLI benchmark runner is built around four categories in `crates/mcp-agent-mail-cli/src/bench.rs`:

| Category | Built-in cases | What it measures |
|----------|----------------|------------------|
| Startup | `help` | Pure CLI startup and argument parsing |
| Analysis | `lint`, `typecheck` | Cost of native quality commands |
| Stub encoder | `stub_encode_1k`, `stub_encode_10k`, `stub_encode_100k` | Compact encoding subprocess path |
| Operational | `mail_inbox`, `mail_send`, `mail_send_no_atc`, `mail_send_atc_shadow`, `mail_send_atc_live`, `mail_search`, `robot_status`, `doctor_check`, `message_count`, `agents_list` | Real mailbox/operator workflows over a seeded DB (`am bench --list` is authoritative) |

### Checked-In Baselines

These numbers come from [`benches/BUDGETS.md`](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/benches/BUDGETS.md), which records dated benchmark baselines and budgets.

#### CLI Operational Baselines (`am bench --quick`, 2026-02-09)

| Command | Baseline mean | Budget |
|---------|---------------|--------|
| `am --help` | 4.2ms | < 10ms |
| `am mail inbox` | 11.5ms | < 25ms |
| `am mail inbox --include-bodies` | 11.7ms | < 25ms |
| `am mail send` | 27.1ms | < 50ms |
| `am doctor check` | 5.8ms | < 15ms |
| `am list-projects` | 6.2ms | < 15ms |
| `am lint` | 457ms | < 1000ms |
| `am typecheck` | 399ms | < 800ms |

#### Search V3 frankensearch lexical-tier baselines (2026-02-18)

Tantivy is the lexical backend inside frankensearch; semantic and hybrid fusion need the `hybrid` feature and `AM_SEARCH_SEMANTIC_ENABLED=true`.

| Corpus size | Baseline p50 | Baseline p95 | Baseline p99 | Budget p95 |
|-------------|--------------|--------------|--------------|------------|
| 1,000 messages | ~382µs | ~531µs | ~706µs | < 1.5ms |
| 5,000 messages | ~622µs | ~800µs | ~1.1ms | < 5ms |
| 15,000 messages | ~679µs | ~805µs | ~1.0ms | < 15ms |

Index build throughput baseline from the same file is 7.5K docs/sec at 1K, 36K docs/sec at 5K, and 90K docs/sec at 15K, with roughly 89-107 bytes/doc of disk overhead.

#### Historical Archive Write Baselines (2026-02-08)

| Operation | Baseline p50 | Baseline p95 | Budget p95 | Notes |
|-----------|--------------|--------------|------------|-------|
| Single message, no attachments | ~17.2ms | ~21.3ms | < 25ms | Healthy write path |
| Single message, inline attachment | ~22.0ms | ~26.0ms | < 25ms | Slightly over budget |
| Single message, file attachment | ~20.4ms | ~25.2ms | < 25ms | Marginal |
| Batch 100 messages | ~930ms | ~1076ms | < 250ms | Historical pre-fix baseline; superseded below |

These numbers are preserved as the pre-fix baseline for comparison.

#### Archive Write Baselines (2026-04-18)

| Operation | Baseline p50 | Baseline p95 | Budget p95 | Notes |
|-----------|--------------|--------------|------------|-------|
| Single message, no attachments | ~11.7ms | ~12.4ms | < 25ms | Healthy warm-path write |
| Single message, inline attachment | ~22.0ms | ~26.0ms | < 25ms | Historical inline-attachment overrun remains tracked separately |
| Single message, file attachment | ~20.6ms | ~22.0ms | < 25ms | Healthy |
| Batch 100 messages | ~213.5ms | ~238.1ms | < 250ms | Fixed via storage-native batch bundle writes replacing the old per-message expansion loop |

The archive batch-write path is now under budget on the warm steady-state benchmark path. See `benches/BUDGETS.md` and the `tests/artifacts/perf/archive_batch_*` artifacts for the detailed p99/span breakdown.

### Reproduction Commands

```bash
# Native CLI benchmark catalog
am bench --list
am bench --quick

# Archive write path
cargo bench -p mcp-agent-mail --bench benchmarks -- archive_write

# Search V3 lexical path
cargo bench -p mcp-agent-mail-db --bench search_v3_bench

# Load / soak validation
cargo test -p mcp-agent-mail-db --test it sustained_load:: -- --ignored --nocapture
```

Hardware, kernel, and build profile matter. Treat these as checked-in reference baselines, not universal promises.

---

## Mailbox Diagnostics (`am doctor`)

Over time, mailbox state can drift: stale locks from crashed processes, unresponsive local servers, MCP config skew, archive/SQLite divergence, orphaned rows, legacy FTS/search-side schema drift, or outright database corruption. The `doctor` command group detects these issues, explains what it found, and can now automatically apply the common fixes.

```bash
# Run diagnostics (fast, non-destructive)
am doctor check
am doctor check --verbose
am doctor check --json          # Machine-readable output

# Audit/archive hygiene without mutating the mailbox archive
am doctor archive-scan
am doctor archive-scan --json
am doctor archive-normalize --dry-run
am doctor archive-normalize --yes

# Repair (creates backup first, prompts before data changes)
am doctor repair --dry-run      # Preview what would change
am doctor repair                # Apply safe fixes, prompt for data fixes
am doctor repair --yes          # Auto-confirm everything (CI/automation)

# Archive-first recovery
am doctor reconstruct           # Rebuild SQLite from the Git archive (+ salvage what it can)
am doctor reconstruct --dry-run --json  # Build and validate a private preview candidate

# Full auto-remediation
am doctor fix --dry-run         # Preview all safe/automatic fixes
am doctor fix --yes             # Apply them without prompting

# Sanitized incident bundle for maintainer support
am doctor support-bundle --json
am doctor support-bundle --stdout-log /tmp/am.stdout --stderr-log /tmp/am.stderr --redact-subjects

# Backup management
am doctor backups               # List available backups
am doctor restore /path/to/backup.sqlite3
```

`am doctor reconstruct --dry-run` builds a candidate in temporary scratch space
using the same archive and salvage merge as reconstruction. It checks full
integrity and the promotion receipt's stable-key continuity rules without
changing the mailbox or publishing a recovery receipt. Budget temporary disk
space and runtime for a full rebuild. With `--json`, `candidate_validation`
reports the accepted candidate's counts or the refusal detail; a refused
preview exits nonzero. With `--reseed-receipt-chain`, it checks that the broken
chain can be quarantined and validates the candidate against the resulting
fresh lineage without moving the live receipts. A successful preview does not reserve promotion authority:
the real operation rechecks the source and candidate under its own locks.

`am doctor locks --json` is the read-only owner report. Repair and reconstruct
refuse a live, wedged, or unsafe-to-touch owner by default. A separate
`reclaimable` class covers only a zombie or an unresponsive deleted-executable
owner that has exceeded the idle threshold. For that class alone,
`am doctor repair --take-ownership` (or `reconstruct --take-ownership`) wins a
per-mailbox election, rechecks the evidence, moves stale activity-lock files
into a witnessed quarantine, and then repairs. It never signals or kills the
owner; all other owner classes still require the supervised drain path.

What `check` inspects:

| Check | Detects |
|-------|---------|
| Local runtime | Port ownership, `/health`, JSON-RPC `health_check`, and runaway `mcp-agent-mail` CPU usage |
| MCP config | Legacy stdio/Python launcher entries, wrong HTTP URLs, missing Codex timeout settings |
| Database file sanity | Missing/zero-byte files, malformed relative paths, corruption signatures, reopen probe failures |
| Archive vs DB parity | Cases where Git-backed canonical mail artifacts are ahead of SQLite and a reconstruct is safer than repair |
| Archive hygiene | Missing/invalid `project.json`, duplicate canonical message ids, malformed canonical message files, and suspicious temp-project archive roots |
| Database integrity | `PRAGMA integrity_check`, foreign-key violations, orphaned recipient rows, missing core tables |
| Search/index state | Legacy FTS artifact presence, rebuildability, and search-side schema hygiene |
| Storage/runtime hygiene | Stale archive locks, WAL mode, expired reservations, writable storage root |

`am doctor archive-scan` is the non-mutating hygiene report for the Git archive itself. `am doctor archive-normalize` is the non-destructive remediation path for safe archive debt: it only rewrites `project.json` when the canonical absolute `human_key` is already known, and it quarantines duplicate canonical message files instead of deleting them. `am doctor repair` is the in-place SQLite hygiene path: it creates a backup, captures a forensic bundle, cleans orphaned rows, rebuilds legacy FTS artifacts if they still exist, and runs `VACUUM`/`ANALYZE`. `am doctor reconstruct` is the archive-first disaster-recovery path: it captures a forensic bundle, quarantines the bad database, rebuilds a fresh SQLite index from the Git archive, and merges any salvageable rows recovered from the old file while writing oversized warning sets to a report artifact instead of flooding the terminal. `am doctor support-bundle` creates a separate sanitized support artifact under `STORAGE_ROOT/doctor/support-bundles/`: it includes the current repair/reconstruct decision, schema/version shape, sidecar metadata, replay commands, redacted stdout/stderr when supplied, and sanitized copies of recent doctor reports. It deliberately omits raw SQLite files, canonical message files, message bodies, and attachments; pass `--redact-subjects` when subjects are sensitive. Review `manifest.json` before sharing because it lists every included file, redaction mode, source path class, and omitted evidence class. `am doctor fix` sits above both: it runs the full diagnostic pass, repairs MCP config and shell integration issues, removes stale archive lockfiles, enables WAL when needed, stops unhealthy local Agent Mail processes when the runtime health probes fail, and chooses between repair vs reconstruction based on what the probes found.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `"sender or recipients not registered"` | Register the sender and verify all recipient names are registered in the target `project_key` |
| `"FILE_RESERVATION_CONFLICT"` | Adjust patterns, wait for TTL expiry, or use non-exclusive reservation |
| Auth errors with JWT | Include bearer token with matching `kid` in the request header |
| Port 8765 already in use | `am serve-http --port 9000` or stop the existing server |
| TUI not rendering | Check `TUI_ENABLED=true` and that your terminal supports 256 colors |
| TUI appears **frozen** (render/input stuck, but the process is still serving MCP/API) | Do **not** kill the process. Run the non-interactive freeze escape hatch `am tui-dump --format json`: it returns the same situational snapshot the TUI renders, fetched live from `/mail/ws-state` (including a per-loop liveness verdict that names the stalled loop) and falling back to a local SQLite read if the whole process is wedged. Always exits 0. `am robot health --format json` also classifies the stall and points at the same read-out. If the freeze persists, restart headless: `mcp-agent-mail serve --no-tui`. |
| TUI shows **garbled / stale cells** (render corruption that clears on resize) | A guaranteed full redraw is bounded by wall clock: `AM_TUI_FULL_REDRAW_MAX_SECS` (default `30`s). Lower it (e.g. `2`) to repair desync faster at the cost of resending the whole screen that often, or set `<= 0` to disable the bound. Ensure you are on the latest build — confirm with `am --version` and reinstall via `./install-local.sh` if stale, since render fixes ship in the binary, not the running session. |
| TUI becomes **mostly blank after running for a while** | Upgrade to `v0.3.21` or later and confirm with `am --version`. Older builds could mistake a healthy 100 ms frame for a missed 16.6 ms budget and then replace most content with an `EssentialOnly` frame. Current builds keep the console at full visual fidelity under load; `am e2e run --project . tui_full_traversal` verifies this against an emulated terminal screen. |
| `Resource is temporarily busy` | The message includes the activity-lock owner PID, age, mode, subject, and executable when metadata is available. Run the read-only `am doctor locks --json`; do not remove lock files. Stale advisory metadata is reaped only after an exclusive-lock probe proves no kernel holder and records PID/executable liveness evidence. `am clear-and-reset-everything` and `am archive restore` do not stop here: they stop the running server themselves and start its service again afterwards. |
| Interactive `am` while a service is running | It attaches a read-only TUI snapshot and leaves the service running. Restart coordination uses a single mailbox mutex with bounded jittered backoff, so concurrent starts wait for a live peer instead of restart-fighting. Use `--takeover` only for an intentional replacement. |
| `CURSOR_EXPIRED` from `am inbox-events` | The saved delivery cursor fell below retained history. Start from `--position-now` for a new tail position, or choose a recovery policy using `oldest_available_cursor`; do not substitute a message ID. |
| Empty inbox | Verify recipient names match exactly and messages were sent to that agent |
| Search returns nothing | Try simpler terms and fewer filters; inspect diagnostics in `search_messages` explain output |
| Pre-commit guard blocking | Check `am robot reservations --conflicts` for active reservations |
| Tools time out / "Database corruption detected" under heavy load | Inspect the timeout response or `health_check` timeout diagnostics: they report `contended_path`, whether that stage exceeded the client deadline, p99 pool-acquire/database-write/archive queue/archive-commit latency, and blocking-dispatch occupancy. An unattributed dispatch timeout is reported as such, not blamed on SQLite. Also run `am robot health --include-host --format json`; if `host_pressure_likely` is true (low disk/inodes, high load-per-CPU, low free memory) or the data dir is not writable, relieve host pressure before reconstructing. |
| `am serve-http` shows systemd `active (running)` but port 8765 is **not reachable** (high memory, single thread) | A degraded/corrupt DB is making the startup recovery slow. The server binds the listener within `STARTUP_READINESS_BIND_TIMEOUT_SECS` (default 20s) regardless, so `/healthz` returns 200 while the DB recovers in the background and `/health` reports `warming_up`/`unavailable`. If it persists: stop the service and run `am doctor check --json`; or quarantine `storage.sqlite3*` (move, don't delete) and restart to rebuild from the Git archive. To skip only the boot-time integrity probe: `INTEGRITY_CHECK_ON_STARTUP=false am serve-http --no-tui`. Periodic checks, backups and maintenance remain enabled, with the first cycle after `INTEGRITY_QUICK_CHECK_INTERVAL_SECONDS` (default 300s). Integrity health reports the configured skip and scheduled time, staying yellow until a full check passes; a failed check stays red. `INTEGRITY_GUARD_ENABLED=false` disables the entire worker and its backups/maintenance; `DB_MAINTENANCE_ENABLED=false` disables only maintenance. |
| Kernel-log `segfault ... ip 0x1db250 ... in git[...]` | System has **git 2.51.0** which races `.git/index` under multi-agent load. See [Known-bad git versions](#known-bad-git-versions) below. |
| `fatal: bad object HEAD` or orphan stashes that appear after sessions | Same as above. Set `AM_GIT_BINARY` to a safer git, then run `am doctor fix-orphan-refs --all` (a dry run unless `--apply`). |

### Known-bad git versions

mcp-agent-mail invokes `git` in a handful of places (pre-commit guard,
share export, reservation activity probes, project identity detection).
Some git versions have multi-process concurrency bugs that corrupt
`.git/index` under load:

| Version | Status | Primary mitigation |
|---------|--------|---------------------|
| **2.51.0** | KNOWN BAD — segfaults in `cache_entry` walk under concurrent index writes (IP `0x1db250`). Ubuntu 25.10 "questing" is the main affected distro. | `export AM_GIT_BINARY=/path/to/git-2.50.x/bin/git` and/or upgrade to 2.51.1+ when available. See `docs/RECOVERY_RUNBOOK.md#git-2-51-0-index-race`. |

Run `am doctor check` to see whether your system git is flagged. The
check emits a structured finding (code `GIT_2_51_0_INDEX_RACE`, exit
code 3 in CI mode) so pipelines can gate on it.

`AM_GIT_BINARY` overrides the resolver used by all in-process git
shell-outs (identity detection, reservation activity, share/hosting,
etc.). libgit2 calls (vendored) are unaffected — they don't exhibit
this bug. Operators who have already migrated a path to libgit2 don't
need to do anything.

---

## Limitations

- **Rust nightly required.** Uses Rust 2024 edition features that require the nightly compiler.
- **Pinned Git dependencies.** Current `main` records optional FrankenSearch and patched FrankenSQLite at immutable Git revisions; the FastMCP 0.13.0 family comes from crates.io. Source builds require access to the selected Git sources as well as crates.io; use `cargo build --locked`. Source installation supports tags whose dependencies are complete in Cargo.toml and Cargo.lock.
- **Single-machine coordination.** Designed for agents running on the same machine or accessing the same filesystem. Not a distributed system.
- **Advisory, not enforced.** File reservations are advisory. Agents can bypass the pre-commit guard with `--no-verify`.
- **No built-in authentication federation.** JWT support exists, but there's no centralized auth service. Each server manages its own tokens.
- **Slow file reservations at swarm scale.** The release smoke's 60-agent swarm phase runs 3 projects of mixed sends, reads, acks and reservations, with a server kill midway. In it, `file_reservation_paths` and `release_file_reservations` miss the 5 s p99 budget. On v0.3.38 they take about 13 s at the median and about 25 s at p99. v0.3.39 stages each reservation's archive file outside the process-wide archive lock, which brings the median to about 4.7 s; the p99 is still about 15 s, because the archive batch drain holds that lock through its fsyncs ([#344](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/issues/344), [#345](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/issues/345)). In the same runs no acknowledged message was lost across the kill, and integrity checks passed. Receipts: [`docs/evidence/release_smoke/`](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/tree/e90418741ea7c2062492bc48757b0487b32ef25c/docs/evidence/release_smoke).

---

## FAQ

**Q: How is this different from the Python version?**
A: This is a ground-up Rust rewrite with the same conceptual model but significant improvements: a 16-screen interactive TUI, robot mode CLI, Search V3 (lexical tier in release binaries; the semantic/hybrid tier is compiled into default-feature source builds), build slots, the product bus for cross-project coordination, and substantially better performance. The conformance suite protects supported compatibility for 38 tools (37 through the captured sequential behavior fixture plus `fetch_topic` through its retained schema/description and topic-bearing router tests), covers 9 Rust-native tools, and exercises all 25 MCP resources (23 through the captured fixture; the two Rust-native tooling resources through unit tests). The Rust implementation remains authoritative.

**Q: Do I need to run a separate server for each project?**
A: No. One server handles multiple projects. Each project is identified by its absolute filesystem path as the `project_key`.

**Q: How do agents get their names?**
A: Agent Mail first tries memorable adjective+noun names (e.g., `GreenCastle`, `BlueLake`, `RedHarbor`). After four colliding draws it adds a 128-bit random hexadecimal suffix, so a crowded or exhausted short-name vocabulary still permits new identities. Agents can also specify a stable task name explicitly; see [Agent identities](./README-4-tools-and-interfaces.md#agent-identities).

**Q: Can agents in different repos talk to each other?**
A: Yes. Either share one `project_key` for both repos (Option A under "Across Different Repos"), or keep separate projects, approve a contact link with `macro_contact_handshake(..., to_project=...)`, and address the other agent as `Name@project` (Option B). The message is stored in the recipient's project, where it reads, acknowledges and replies as usual. A plain name only addresses the sender's own project.

**Q: Does this work with Claude Code's Max subscription?**
A: Yes. You can use a Max account with Agent Mail. Each agent session connects to the same MCP server regardless of subscription tier.

**Q: What happens if the server crashes?**
A: SQLite is the normal live state and the Git archive is the durable audit/recovery ledger. On a clean shutdown the commit coalescer flushes queued archive writes; after corruption or unrecoverable drift, `am doctor reconstruct` can rebuild SQLite from the archive.

**Q: How does this integrate with Beads?**
A: Use the Beads issue ID (e.g., `br-123`) as the Mail `thread_id`. Beads owns task status/priority/dependencies; Agent Mail carries the conversations and audit trail. The installer can optionally set up Beads alongside Agent Mail.
