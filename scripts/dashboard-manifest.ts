/**
 * Writes (or checks) public/agent-mail-dashboard/manifest.v1.json.
 *
 * Hashes the six digest-gated dashboard artifacts (bytes + SHA-256), records
 * the build time and the three 40-hex source revisions, and validates the
 * result with the same validators the browser loader uses before writing.
 *
 *   bun scripts/dashboard-manifest.ts \
 *     --runner-rev <40-hex mcp_agent_mail_rust commit the runner and pack were built from> \
 *     --runner-ftui-rev <40-hex frankentui commit the runner was built against> \
 *     --renderer-rev <40-hex frankentui commit FrankenTerm was built from> \
 *     [--built-at <ISO-8601>]     # default: now, UTC, whole seconds
 *
 *   bun scripts/dashboard-manifest.ts --check
 *     Re-hashes the artifacts and fails if the checked-in manifest is stale.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DASHBOARD_POSTER_URL,
  validateDashboardDemoPack,
  validateDashboardManifest,
  type DashboardArtifactManifest,
} from "../lib/agent-mail-wasm";

const ROOT = join(__dirname, "..");
const PUBLIC = join(ROOT, "public");
const MANIFEST_PATH = join(PUBLIC, "agent-mail-dashboard/manifest.v1.json");

// Same keys, order and URLs as the loader's DashboardArtifactManifest.
const ARTIFACT_URLS = {
  demo_pack: "/agent-mail-dashboard/demo_pack.v1.json",
  dashboard_runner_js: "/agent-mail-dashboard/runner/agent_mail_dashboard.js",
  dashboard_runner_wasm: "/agent-mail-dashboard/runner/agent_mail_dashboard_bg.wasm",
  renderer_js: "/agent-mail-dashboard/renderer/FrankenTerm.js",
  renderer_wasm: "/agent-mail-dashboard/renderer/FrankenTerm_bg.wasm",
  terminal_font: "/agent-mail-dashboard/fonts/pragmasevka-nf-subset.woff2",
} as const;

function fail(message: string): never {
  console.error(`dashboard-manifest: ${message}`);
  process.exit(1);
}

function parseArgs(argv: string[]): Map<string, string | true> {
  const args = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) fail(`unexpected argument ${key}`);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      args.set(key.slice(2), true);
    } else {
      args.set(key.slice(2), next);
      i += 1;
    }
  }
  return args;
}

function hashArtifact(url: string): { url: string; bytes: number; sha256: string } {
  const bytes = readFileSync(join(PUBLIC, url));
  return { url, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
}

function buildManifest(fields: {
  built_at: string;
  runner_source_revision: string;
  runner_ftui_source_revision: string;
  renderer_source_revision: string;
}): DashboardArtifactManifest {
  const artifacts = Object.fromEntries(
    Object.entries(ARTIFACT_URLS).map(([key, url]) => [key, hashArtifact(url)]),
  );
  const manifest = validateDashboardManifest({
    schema: "agent_mail.dashboard_artifacts.v1",
    ...fields,
    artifacts: { ...artifacts, poster: { url: DASHBOARD_POSTER_URL } },
  });
  // The pack's provenance must name the runner's source revision, or the
  // browser rejects it before it reaches WASM.
  const pack: unknown = JSON.parse(readFileSync(join(PUBLIC, ARTIFACT_URLS.demo_pack), "utf8"));
  validateDashboardDemoPack(pack, manifest.runner_source_revision);
  return manifest;
}

function serialize(manifest: DashboardArtifactManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (args.get("check") === true) {
    const current = validateDashboardManifest(JSON.parse(readFileSync(MANIFEST_PATH, "utf8")));
    const rebuilt = buildManifest(current);
    if (serialize(rebuilt) !== serialize(current)) {
      fail("manifest.v1.json does not match the artifacts on disk; regenerate it");
    }
    console.log("dashboard-manifest: manifest.v1.json matches all six artifacts");
    return;
  }

  const revision = (name: string): string => {
    const value = args.get(name);
    if (typeof value !== "string" || !/^[a-f0-9]{40}$/.test(value)) {
      fail(`--${name} must be a full 40-hex lowercase commit id`);
    }
    return value;
  };
  const builtAtArg = args.get("built-at");
  const builtAt =
    typeof builtAtArg === "string" ? builtAtArg : new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  if (!Number.isFinite(Date.parse(builtAt))) fail("--built-at must be an ISO-8601 timestamp");

  const manifest = buildManifest({
    built_at: builtAt,
    runner_source_revision: revision("runner-rev"),
    runner_ftui_source_revision: revision("runner-ftui-rev"),
    renderer_source_revision: revision("renderer-rev"),
  });
  writeFileSync(MANIFEST_PATH, serialize(manifest));
  for (const [key, artifact] of Object.entries(manifest.artifacts)) {
    if ("sha256" in artifact) {
      console.log(`${artifact.sha256}  ${String(artifact.bytes).padStart(9)}  ${key}`);
    }
  }
  console.log(`dashboard-manifest: wrote ${MANIFEST_PATH}`);
}

main();
