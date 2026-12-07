#!/usr/bin/env bash
# Builds the site's engine, Agent Mail's own Rust compiled to a WASI preview1 command
# (engine/src/main.rs, engine/build.rs), into public/engine/am-engine.wasm, and records what it was
# built from in lib/engine-manifest.json (the page fetches the module with ?v=<sha256 prefix>).
#
#   bash engine/build.sh                  build from ../mcp_agent_mail_rust
#   AM_RUST_REPO=<dir> bash engine/build.sh   build from another checkout
#   NATIVE=1 bash engine/build.sh         also build engine/target/release/am-engine, which answers
#                                         one request on stdin from a shell:
#                                         echo '{"op":"engine.info"}' | engine/target/release/am-engine
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
site="$(cd "$here/.." && pwd)"
rust="${AM_RUST_REPO:-$site/../mcp_agent_mail_rust}"
rust="$(cd "$rust" && pwd)"
toolchain="$(sed -n 's/^channel *= *"\(.*\)"/\1/p' "$rust/rust-toolchain.toml")"
rustup target list --installed --toolchain "$toolchain" | grep -qx wasm32-wasip1 ||
  rustup target add wasm32-wasip1 --toolchain "$toolchain"

# Started from a neutral directory so that a build-offload hook keyed to a repository does not
# claim it (the wasm target is installed here, not on remote workers), with its wrapper told to
# stand aside. The product's toolchain compiles the product's code.
run_cargo() {
  (cd "${TMPDIR:-/tmp}" && env RCH_CARGO_WRAPPER_BYPASS=1 RCH_REQUIRE_REMOTE=0 \
    RUSTUP_TOOLCHAIN="$toolchain" AM_RUST_REPO="$rust" \
    cargo build --manifest-path "$here/Cargo.toml" --target-dir "$here/target" --release "$@")
}

run_cargo --target wasm32-wasip1
out="$site/public/engine/am-engine.wasm"
mkdir -p "$(dirname "$out")"
built="$here/target/wasm32-wasip1/release/am-engine.wasm"
if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -Os --enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int \
    --enable-mutable-globals "$built" -o "$out.new"
else
  cp "$built" "$out.new"
fi
mv -f "$out.new" "$out"

[ "${NATIVE:-0}" != 1 ] || run_cargo

bytes="$(wc -c <"$out" | tr -d ' ')"
gz="$(gzip -9c "$out" | wc -c | tr -d ' ')"
sha="$(shasum -a 256 "$out" | cut -c1-16)"
commit="$(git -C "$rust" rev-parse --short=12 HEAD)"
date="$(git -C "$rust" show -s --format=%cs HEAD)"
# Whether any file build.rs takes differs from that commit, in which case the module is not the
# commit's code and the manifest says so.
taken=(crates/mcp-agent-mail-core/src/pattern_overlap.rs crates/mcp-agent-mail-core/src/agent_health.rs
  crates/mcp-agent-mail-core/src/bocpd.rs crates/mcp-agent-mail-core/src/conformal.rs
  crates/mcp-agent-mail-core/src/models.rs crates/mcp-agent-mail-tools/src/reservation_index.rs
  crates/mcp-agent-mail-share/src/scrub.rs crates/mcp-agent-mail-server/src/atc_engine.rs
  crates/mcp-agent-mail-server/src/atc_outcomes.rs crates/mcp-agent-mail-db/src/models.rs)
dirty=false
[ -z "$(git -C "$rust" status --porcelain -- "${taken[@]}")" ] || dirty=true
cat >"$site/lib/engine-manifest.json" <<JSON
{
  "file": "/engine/am-engine.wasm",
  "version": "$sha",
  "bytes": $bytes,
  "gzipBytes": $gz,
  "rustCommit": "$commit",
  "rustCommitDate": "$date",
  "rustDirty": $dirty,
  "toolchain": "$toolchain",
  "target": "wasm32-wasip1"
}
JSON
printf 'am-engine.wasm %9d bytes, %d gzipped, from mcp_agent_mail_rust %s\n' "$bytes" "$gz" "$commit"
