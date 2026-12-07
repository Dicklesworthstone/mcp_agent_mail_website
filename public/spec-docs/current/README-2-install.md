# Install and Connect Agents

## Installation

### One-Liner (recommended)

```bash
curl -fsSL "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust/main/install.sh?$(date +%s)" | bash
```

**Prerequisites:** the installer verifies the release with `minisign` and refuses to install without it, and minimal Linux images also lack `xz`. macOS: `brew install minisign`. Debian 12+ and Ubuntu 24.04+: `apt install minisign xz-utils`. Ubuntu 22.04 and Debian 10 have no `minisign` package: use the static binary from the [minisign releases](https://github.com/jedisct1/minisign/releases).

Downloads the right binary for your platform, installs to `~/.local/bin`, optionally updates your `PATH`, and auto-configures detected Codex CLI configs for HTTP MCP URL mode. Downloaded release archives are verified **before extraction by default**. The requested version is normalized to the release tag `vX.Y.Z` (or `vX.Y.Z-prerelease`), and the trust model depends on the release generation:

- **Releases v0.3.31 and later** (the current model): releases are built and published by the maintainer's own release infrastructure rather than GitHub Actions, and every release ships a `SHA256SUMS` manifest plus a detached **minisign** signature (`SHA256SUMS.minisig`) made with the maintainer-held release key (id `1BBD79B28BF718D0`; the public key is pinned inside the installer). The installer verifies the signature over the exact manifest bytes with `minisign`, then verifies the archive's SHA-256 against the authenticated manifest. A missing `minisign` executable, manifest, signature, or checksum entry aborts the install; `cosign` is not required or consulted for these releases. This replaced the earlier keyless GitHub-Actions Sigstore requirement, which had become unsatisfiable once releases stopped being built by Actions — the trust anchor is now a key the maintainer controls (the same model as the maintainer's other released tools), and verification remains fail-closed. `am self-update` applies the same model with a built-in minisign verifier (the release public key is embedded in the binary; no `minisign` executable is needed) and refuses unsigned or tampered manifests. See [SECURITY.md](./SECURITY.md#release-trust-model).
- **Releases before v0.3.31** (legacy): the installer requires a SHA-256 witness plus a non-empty modern Sigstore bundle that `cosign` validates against the literal workflow identity `https://github.com/Dicklesworthstone/mcp_agent_mail_rust/.github/workflows/dist.yml@refs/tags/<requested-tag>` and OIDC issuer `https://token.actions.githubusercontent.com`, so a valid archive and bundle from any other tag are rejected. A stable `cosign` **v3.1.3 or newer in the v3 line** must be on `PATH`; older versions are rejected because of [GHSA-fx35-mq7g-6g98](https://github.com/sigstore/cosign/security/advisories/GHSA-fx35-mq7g-6g98), and v4 is not accepted until its verifier contract is reviewed. Verification forces the modern bundle parser and ignores caller-supplied `SIGSTORE_ROOT_FILE`, `SIGSTORE_REKOR_PUBLIC_KEY`, and `SIGSTORE_CT_LOG_PUBLIC_KEY_FILE` overrides.

In both models, a missing checksum, SHA-256 implementation, signature witness, or required verifier executable—and any malformed or mismatched signature evidence—aborts the install.

Options: `--version vX.Y.Z`, `--dest DIR`, `--system` (installs to `/usr/local/bin`), `--from-source`, `--verify` (run an additional post-install self-test), `--no-verify` (**unsafe** explicit escape that skips the checksum and signature checks), `--easy-mode` (auto-update PATH), `--force`, `--no-service` (never install/modify/restart the background service; also implied automatically by a non-default `--dest`), `--uninstall`, `--yes`, `--purge`. **`--no-verify` allows unauthenticated downloaded binaries to execute during mandatory version probes before installation; malicious archive bytes can therefore run arbitrary code as the installer user.** Archive verification applies to downloaded release archives, not source builds. Every downloaded archive must contain the two expected flat, non-empty regular-file binaries and may also contain flat regular-file `README.md` and `LICENSE` entries; duplicate or other members are rejected. Both staged binaries and both installed binaries must report the exact requested version. Those member/version checks are mandatory even with `--no-verify`; the flag also does not disable the optional broader `--verify` post-install self-test. A failed archive download never silently changes into a source build. Explicit `--from-source` checks out the exact requested tag, uses its Cargo.lock for `cargo build --locked`, and subjects the staged and installed pair to the same exact-version and byte-preserving transactional replacement gates.

A successful source install prints the path of a mode-private `source-receipt` retained inside its committed transaction-history directory. The hash-witnessed receipt binds the normalized release tag, exact Agent Mail commit, Cargo.lock SHA-256, and both installed binary SHA-256 digests. Cargo resolves external dependencies from the tagged lockfile; the installer verifies that its digest stays unchanged through the locked build. Source installation does not fetch unused sibling repositories. Tags with external path dependencies are refused before compilation. Interrupted or rolled-back transactions retain their evidence under an explicitly non-committed history name and are never reported as installed source provenance.

Source builds also require working Python 3 or Perl with `JSON::PP` to verify dependency metadata. Every local path dependency must resolve inside the tagged checkout; an external path or symlink escape is refused before compilation. Registry and Git dependencies remain governed by Cargo.lock.

### Windows One-Liner (PowerShell)

```powershell
iwr -useb "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust/main/install.ps1?$(Get-Random)" | iex
```

PowerShell enforces the same per-release trust contract before `Expand-Archive`: for releases v0.3.31 and later it verifies the minisign-signed `SHA256SUMS` manifest with the same pinned maintainer key (a `minisign` executable on `PATH` is required; `cosign` is not consulted), and for older releases it requires the same stable `cosign` v3.1.3-or-newer-in-v3 verifier, forces modern-bundle parsing, and isolates verification from the three custom Sigstore trust environment variables named above. The ZIP must contain `am.exe` and `mcp-agent-mail.exe`, with optional `README.md` and `LICENSE` entries. Every member must be a flat, non-empty regular file; duplicate or other members are rejected. The binaries' staged and post-install version lines must exactly match the requested release. Both executables are replaced under one per-destination installer mutex and rollback domain; backups remain until byte-for-byte installed-digest and version checks pass. Options: `-Version vX.Y.Z`, `-Dest PATH`, `-Force`, `-Verify` (explicitly request the already-default cryptographic checks), and `-NoVerify` (the **unsafe** escape that skips only those checksum and signature checks). Archive-member and exact-version checks still run with `-NoVerify`, which means unauthenticated downloaded executables run during version probes and may execute arbitrary code as the installer user.

For a side-by-side installation, pass `-Portable` to the downloaded script to opt out of PATH registration and Python launcher migration.

```powershell
.\install.ps1 -Version v0.3.40 -Dest "C:\Tools\Agent Mail" -Portable
& "C:\Tools\Agent Mail\am.exe" --version
```

For automation that checks the installer's exit code, launch the downloaded
script with `pwsh -Command`. During binary replacement, Ctrl+C triggers
recovery. PowerShell reports that interruption as exit 1 with `-Command`
and exit 0 with `-File`. [PowerShell exit codes](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_pwsh?view=powershell-7.6#-file--f)

```powershell
pwsh -NoProfile -Command "& '.\install.ps1' -Version v0.3.40 -Dest 'C:\Tools\Agent Mail' -Portable"
```

### Container (Docker or Podman)

Each release also publishes a `linux/amd64` + `linux/arm64` image to GHCR, tagged `vX.Y.Z`, `X.Y.Z`, `0.3` and `latest`:

```bash
docker run -d --name agent-mail -p 127.0.0.1:8765:8765 \
  -e HTTP_BEARER_TOKEN="$(openssl rand -hex 32)" \
  -v agent-mail-data:/data/mailbox \
  ghcr.io/dicklesworthstone/mcp_agent_mail_rust:latest
```

The image runs `mcp-agent-mail serve --no-tui` as the non-root `appuser`, serving MCP on port 8765 at `/mcp/`, with the whole mailbox (Git archive and SQLite) under `/data/mailbox`. Mount a volume there so mail survives replacing the container. Every request needs the token (`Authorization: Bearer <token>`); clients connect to `http://127.0.0.1:8765/mcp/` with it. Keep the published port on loopback unless remote agents should reach it. Docker's healthcheck polls `/health/liveness`. The image packages the release's Linux glibc binaries unchanged ([`Dockerfile.release`](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/Dockerfile.release)).

Inside the container the server listens on all interfaces (`HTTP_HOST=0.0.0.0`), so the image's entrypoint refuses to start it without authentication: it exits with a one-line message unless `HTTP_BEARER_TOKEN`, `HTTP_BEARER_TOKEN_FILE` (for example a mounted secret) or JWT auth (`HTTP_JWT_ENABLED=true` with its settings) is configured, or `HTTP_HOST` is a loopback address. To run without authentication on purpose, for instance behind a reverse proxy that authenticates every request, set `-e AM_ALLOW_UNAUTHENTICATED_NETWORK=1`. This check belongs to the images only; `am serve-http` outside a container keeps its own startup behaviour.

For a local source image, resolve the revision before building and tag the
result by both the source commit and its image ID. A rebuild that produces
different bytes receives a different tag. Run these commands from the checkout
with Docker Buildx installed. The selected commit must be fetchable from the
project's GitHub repository.

```bash
revision=$(git rev-parse --verify 'HEAD^{commit}')
build_dir=$(mktemp -d)
BUILDX_METADATA_PROVENANCE=max docker buildx build \
  --file Dockerfile --build-arg "AM_REF=$revision" \
  --load --iidfile "$build_dir/image-id" \
  --metadata-file "$build_dir/build-metadata.json" "$build_dir" &&
image_id=$(cat "$build_dir/image-id") &&
docker image tag "$image_id" "mcp-agent-mail-rust:source-$revision-${image_id#sha256:}"
```

The resulting image exposes its commit in `org.opencontainers.image.revision`.
It also records the Cargo lockfile and Rust toolchain file digests in
`/usr/share/mcp-agent-mail/source-provenance`.
`build-metadata.json` records the Dockerfile bytes and image config digest.
[BuildKit metadata reference](https://docs.docker.com/reference/cli/docker/buildx/build/#metadata-file)

### From Source

```bash
git clone https://github.com/Dicklesworthstone/mcp_agent_mail_rust
cd mcp_agent_mail_rust
./install-local.sh          # builds release, installs to ~/.local/bin
# DEST=/usr/local/bin ./install-local.sh   # custom destination
```

The script resolves the correct Cargo target directory via `cargo metadata`, so the
installed binary always matches the freshly-built artifact regardless of
`CARGO_TARGET_DIR` overrides or workspace settings. Do **not** manually copy from
`target/release/am` -- if `CARGO_TARGET_DIR` is set, that path may be stale.

Requires Rust nightly (see `rust-toolchain.toml`). Current `main` records [FrankenSearch](https://github.com/Dicklesworthstone/frankensearch) 0.6.1 at revision `616c9a7a6bdada97d81f760808996911ba3be294` in `Cargo.toml` and `Cargo.lock`, aligned with `FRANKENSEARCH_COMMIT` in `.github/workflows/dist.yml`. This optional `hybrid` integration shares FastMCP's rustix 1.1.5 requirement and enables local Model2Vec and native reranking without FastEmbed or Tokio. Portable builds use the local Tantivy bridge for lexical Search V3 without enabling FrankenSearch integration.

A manual build, source installation, and the release build recipes need no FrankenSearch, fast_cmaes, or Beads sibling checkout. Use `cargo build --locked` to retain the checked-in dependency graph. Source-install receipts record that lockfile's digest alongside the exact source commit and binary pair.

The mailbox uses FrankenSQLite `=0.4.13` through SQLModel 0.5.1 on Asupersync 0.5.0. Only `fsqlite-core` is patched to [revision `e7ffeff4`](https://github.com/Dicklesworthstone/frankensqlite/commit/e7ffeff4eb1eda0a4d62d00bbe778d6103058e7f) to keep archive headers and rows on one transaction and recover bounded zero-filled WAL certificate tails, including false EOF boundaries; its package version is 0.4.14, while the other 19 engine packages remain registry 0.4.13.

SQLModel's pool, core and FrankenSQLite driver are pinned to [revision `ca959f89`](https://github.com/Dicklesworthstone/sqlmodel_rust/commit/ca959f899b98fbea7af19e942e687dae9b71f258) for cancellation-safe waiter cleanup, cooperative acquisition deadlines and synchronous SQLite connection retirement; published 0.5.1 lacks these fixes. Synchronous driver work must still yield for a deadline to interrupt it.

Asupersync is pinned to [revision `2946438a`](https://github.com/Dicklesworthstone/asupersync/commit/2946438a5d2bd164c9aee73a5ea079afe0c13907) so malformed HTTP request heads receive an error response before the connection closes; registry 0.5.0 silently drops those connections. This revision also includes the upstream resume-factory Send fix and keeps all consumers on one 0.5 runtime type graph. No sibling checkout is needed for these patches.

`Cargo.lock` selects the FastMCP 0.13.0 family from crates.io, with `fastmcp-rust` imported as `fastmcp`. Beads discovery and queries use the installed `br` CLI; discovery runs its database-free config-path command, and Agent Mail no longer embeds a second storage engine. See [`UPGRADE_LOG.md`](https://github.com/Dicklesworthstone/mcp_agent_mail_rust/blob/e90418741ea7c2062492bc48757b0487b32ef25c/UPGRADE_LOG.md) for engine qualification results. If persisted tool metrics have already bloated your mailbox, stop the server and follow the [offline recovery procedure](./RECOVERY_RUNBOOK.md) before running `am doctor vacuum --yes`; upgrading does not compact existing pages.

### Platforms

| Platform | Architecture | Binary |
|----------|-------------|--------|
| Linux | x86_64 (static; the installer's default) | `mcp-agent-mail-x86_64-unknown-linux-musl` |
| Linux | x86_64 (glibc 2.28+) | `mcp-agent-mail-x86_64-unknown-linux-gnu` |
| Linux | aarch64 | `mcp-agent-mail-aarch64-unknown-linux-gnu` |
| macOS | x86_64 | `mcp-agent-mail-x86_64-apple-darwin` |
| macOS | Apple Silicon | `mcp-agent-mail-aarch64-apple-darwin` |
| Windows | x86_64 | `mcp-agent-mail-x86_64-pc-windows-msvc.zip` |

---

## Quick Start

### 1. Start the server

```bash
am
```

Starts the HTTP server on `127.0.0.1:8765` with the interactive TUI. It leaves existing MCP client configuration untouched: the curl installer configures detected coding agents (Claude Code, Codex CLI, Gemini CLI, OMP, etc.), and `am setup run` (or `am serve-http --setup`) configures them explicitly afterwards.

### 2. Agents register and coordinate

Once the server is running, agents use MCP tools to coordinate:

Terminology note: `ensure_project` takes a `human_key`, which must be the absolute repo path. Most follow-on tools take `project_key`, which can be that same absolute path or the project's computed slug.

```
# Register identity
ensure_project(human_key="/abs/path/to/repo")
register_agent(project_key="/abs/path/to/repo", program="claude-code", model="opus-4.6")

# Reserve files before editing
file_reservation_paths(project_key="/abs/path/to/repo", agent_name="GreenCastle", paths=["src/**"], ttl_seconds=3600, exclusive=true)

# Send a message
send_message(project_key="/abs/path/to/repo", sender_name="GreenCastle", to=["BlueLake"],
             subject="Starting auth refactor", body_md="Taking src/auth/**",
             thread_id="FEAT-123", ack_required=true)

# Check inbox
fetch_inbox(project_key="/abs/path/to/repo", agent_name="BlueLake")
acknowledge_message(project_key="/abs/path/to/repo", agent_name="BlueLake", message_id=123)
```

### 3. Use macros for common flows

```
# Boot a full session (ensure project + register agent + reserve files + fetch inbox)
macro_start_session(human_key="/abs/path/to/repo", program="claude-code", model="opus-4.6")

# Prepare for a thread (fetch context + recent messages)
macro_prepare_thread(project_key="/abs/path/to/repo", thread_id="FEAT-123",
                     program="claude-code", model="opus-4.6")

# Reserve, work, release cycle
macro_file_reservation_cycle(project_key="/abs/path/to/repo", agent_name="GreenCastle",
                             paths=["src/auth/**"], ttl_seconds=3600, auto_release=true)

# Contact handshake between agents in different projects: approves the link and
# delivers the welcome into the target's project (without auto_accept the link
# stays pending, no welcome is sent, and the response says why; auto_accept never
# overrides a link the target has blocked)
macro_contact_handshake(project_key="/abs/path/to/repo", requester="GreenCastle",
                        target="BlueLake", to_project="/abs/path/to/other/repo",
                        auto_accept=true, welcome_subject="Coordination channel",
                        welcome_body="Use thread FEAT-123 for the cutover")
```

---

## Agent Configuration

The installer detects supported coding agents and configures their MCP connections in HTTP URL mode. Run `am setup run` to configure clients explicitly. In an interactive terminal, bare `am` starts or attaches to the server and opens the TUI while preserving existing client configuration. Use the examples below for manual setup.

### Claude Code

Add to your project's `.mcp.json` or `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "agent-mail": {
      "command": "mcp-agent-mail",
      "args": []
    }
  }
}
```

Or for HTTP transport (when the server is already running):

```json
{
  "mcpServers": {
    "agent-mail": {
      "type": "url",
      "url": "http://127.0.0.1:8765/mcp/"
    }
  }
}
```

### Codex CLI

The curl installer writes this automatically for detected Codex CLI installs. For source installs, manual setup, or custom endpoint overrides, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.mcp_agent_mail]
url = "http://127.0.0.1:8765/mcp/"
# Add this when HTTP bearer auth is enabled:
http_headers = { Authorization = "Bearer <HTTP_BEARER_TOKEN>" }
```

### Gemini CLI

Add to `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "agent-mail": {
      "command": "mcp-agent-mail",
      "args": []
    }
  }
}
```

For a project-local Gemini setup plus Agent Mail identity registration:

```bash
scripts/register_gemini.sh /abs/path/to/repo
AGENT_NAME=BlueLake AGENT_MODEL=gemini-2.5-pro scripts/register_gemini.sh /abs/path/to/repo
```

### Oh My Pi (OMP)

`am setup run --agent omp` writes OMP's native project config at `.omp/mcp.json`
and the active profile's user config. The default profile uses
`~/.omp/agent/mcp.json`; named profiles selected through `OMP_PROFILE` (or the
legacy `PI_PROFILE`) use `~/.omp/profiles/<name>/agent/mcp.json`. Profile names
must use OMP's lowercase `[a-z0-9][a-z0-9._-]{0,63}` syntax; an invalid
explicit profile fails closed instead of redirecting setup to the default.
Setup also honors OMP's `PI_CONFIG_DIR` and default-profile `PI_CODING_AGENT_DIR`
overrides, with a stricter path-safety contract: neither may contain `..`
components. `PI_CONFIG_DIR` is rooted beneath the user's home directory;
a relative `PI_CODING_AGENT_DIR` is resolved against the working directory,
and an absolute path is accepted. For example, use `agent` instead of
`foo/../agent`. Invalid overrides cause setup to fail before writing config
files; setup also refuses symlink traversal when accessing those files.
The project config is profile-independent and applies under every named OMP
profile.

`am setup run --agent omp --no-user-config` leaves active-user bytes untouched,
but setup and status still read the authorities that decide whether the
project entry can run. They check the active canonical `mcp.json`
`disabledServers` list against all three accepted Agent Mail aliases
(`mcp-agent-mail`, `mcp_agent_mail`, and `agent-mail`). OMP also discovers the
read-only `.mcp.json` sibling after `mcp.json` in both project and active-user
scopes. An exact repeated server name is shadowed by the earlier source, while a
different Agent Mail alias can survive as a separate MCP connection. Setup
status checks the sources that can contribute those aliases, including root
`mcp.json` and `.mcp.json`, imported harness configurations, and configured
or installed extension packages. It treats the imported sources as read-only.
`disabledProviders` removes a provider before discovery, and OMP uses
`enabledProviders` to opt into foreign user configuration. An active marketplace
registration with an empty plugin name can expose an unqualified alias. Setup
status reports the registry path as unsupported in that case.

Status evaluates `mcp.enableProjectConfig` and provider switches using OMP's
persistent settings precedence. It starts with the active profile's
`config.yml`, falling back to `config.yaml` only when the former is absent.
When both main YAML names are absent, an existing legacy `settings.json` or
`agent.db` remains a migration authority and setup fails closed until OMP has
migrated it or an operator has inspected it. Project settings providers then
merge in runtime order: `.omp/settings.json`,
`.omp/config.yml`, `.claude/settings.json`, `.codex/config.toml`,
`.gemini/settings.json`, project-root `opencode.json` and `opencode.jsonc`,
`.opencode/opencode.json` and `.opencode/opencode.jsonc`, and
`.cursor/settings.json`. Ordered ambient `PI_CONFIG_FILES` overlays apply last.
Foreign-provider parse failures are skipped as OMP skips them. Unsafe or
unreadable paths still fail closed: OMP may follow a symlink or otherwise read
bytes that Agent Mail deliberately refuses to trust, so treating that authority
as absent could produce a false-green verdict. The active-profile YAML, native
`.omp/config.yml`, and explicit overlays are also strict authorities. An
effective `false`, an unsupported authority, or a missing explicit overlay is
reported as runtime-relevant drift instead of success. OpenCode `{env:...}` and
`{file:...}` substitutions are also reported
unsupported because their external dependencies cannot be proven by a cache of
the config bytes alone. Remediation deliberately omits `--no-user-config`,
because a project-only write cannot overcome an authority that excludes every
project MCP source.

This check is bound to the persistent files and the `PI_CONFIG_FILES` value in
the `am` process environment. A one-shot OMP `--config` argument or a
programmatic runtime settings override is launch-specific and is outside this
static setup/status boundary; run `am setup status` under the same ambient
overlay environment used to launch OMP.

To configure it manually:

```json
{
  "mcpServers": {
    "mcp-agent-mail": {
      "type": "http",
      "url": "http://127.0.0.1:8765/mcp/"
    }
  }
}
```

When HTTP bearer authentication is enabled, add an `Authorization` entry under
`headers`; `am setup run` does this automatically and adds `.omp/mcp.json` to
the project `.gitignore` so the credential is not committed.

### Any MCP-Compatible Client

Agent Mail supports both stdio and HTTP transports:

- **stdio**: Run `mcp-agent-mail` as a subprocess (the default for most MCP clients)
- **HTTP**: Connect to `http://127.0.0.1:8765/mcp/` when the server is running via `am` or `mcp-agent-mail serve`

One server process owns a mailbox at a time. While `am` (or `mcp-agent-mail serve`) is serving a storage root, a stdio `mcp-agent-mail` started for the same root refuses to start ("another Agent Mail server is already serving this storage root") instead of contending for it, so configure clients with the HTTP URL whenever `am` runs; the installer and `am setup run` write HTTP URL entries.
- **Examples**: Token-free client templates live under `docs/examples/mcp/`
