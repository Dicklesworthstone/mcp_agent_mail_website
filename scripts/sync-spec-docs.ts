#!/usr/bin/env bun
/**
 * sync-spec-docs.ts
 *
 * Copies the documents registered in lib/spec-docs.ts from the MCP Agent Mail Rust repo into
 * public/spec-docs/current/, where the /spec-explorer reader loads them. Run it by hand when the
 * product's docs move:
 *
 *   AM_REPO=../mcp_agent_mail_rust bun scripts/sync-spec-docs.ts
 *
 * Rules this script keeps:
 * - Read-only in the Rust repo. Everything is read from the HEAD commit (`git show HEAD:path`),
 *   so a dirty working tree does not leak into the copies.
 * - It writes only under public/spec-docs/current/ and never deletes. A copy whose entry has
 *   left the registry is reported, not removed.
 * - Deterministic. The same HEAD gives byte-identical files.
 * - The README is split into the parts the registry lists, each part carrying whole `##`
 *   sections. It fails if the README has a `##` heading no part claims (apart from its table of
 *   contents) or if a part names a heading the README no longer has.
 * - The text is copied as is, except links. A relative link to another registered document
 *   becomes a link to its copy, so the reader opens it in place; any other relative link or image
 *   becomes an absolute GitHub URL at the copied commit; anchors are rewritten to the ids the
 *   reader gives headings.
 * - It writes sync.json beside the copies: the commit, and each copy's source, size and SHA-256.
 *
 * Env:
 *   AM_REPO  path to mcp_agent_mail_rust (default ../mcp_agent_mail_rust)
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPEC_DOCS_DIR, specDocs, specHeadingId, type SpecDoc } from "../lib/spec-docs";

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = process.env.AM_REPO
  ? path.resolve(process.cwd(), process.env.AM_REPO)
  : path.resolve(WEB_ROOT, "..", "mcp_agent_mail_rust");
const OUT_DIR = path.join(WEB_ROOT, "public", "spec-docs", SPEC_DOCS_DIR);
const GITHUB = "https://github.com/Dicklesworthstone/mcp_agent_mail_rust";
const RAW = "https://raw.githubusercontent.com/Dicklesworthstone/mcp_agent_mail_rust";
/** README sections no part carries: the reader draws its own table of contents. */
const README_SKIPPED = new Set(["Table of Contents"]);

function git(args: string[]): string {
  const r = spawnSync("git", args, {
    cwd: REPO,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", LC_ALL: "C", TZ: "UTC", GIT_PAGER: "cat" },
  });
  if (r.error || r.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed in ${REPO}: ${r.stderr ?? ""}${r.error ?? ""}`.trim());
  }
  return r.stdout;
}

function fail(message: string): never {
  console.error(`sync-spec-docs: ${message}`);
  process.exit(1);
}

// ─────────────────────────────────────────────────────────── markdown ──

interface Heading {
  depth: number;
  text: string;
  /** Index of the line it is on. */
  line: number;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** The ATX headings outside fenced code blocks. */
function headingsOf(lines: string[]): Heading[] {
  const out: Heading[] = [];
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const f = FENCE.exec(line);
    if (f) {
      if (!fence) fence = f[1]!;
      else if (f[1]![0] === fence[0] && f[1]!.length >= fence.length && line.trim() === f[1]) fence = null;
      return;
    }
    if (fence) return;
    const h = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) out.push({ depth: h[1]!.length, text: h[2]!, line: i });
  });
  return out;
}

/** GitHub's anchor for a heading (github-slugger), before de-duplication. */
function githubSlug(text: string): string {
  const rendered = text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .replace(/<[^>]+>/g, "");
  return rendered
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/** GitHub anchor → reader id, for every heading of a document, with GitHub's -1, -2 suffixes. */
function anchorMap(headings: Heading[]): Map<string, string> {
  const seen = new Map<string, number>();
  const map = new Map<string, string>();
  for (const h of headings) {
    const base = githubSlug(h.text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const anchor = n === 0 ? base : `${base}-${n}`;
    if (!map.has(anchor)) map.set(anchor, specHeadingId(h.text));
  }
  return map;
}

/**
 * Rewrites the link targets on lines outside fenced code, leaving inline code alone: Markdown
 * links and images, reference definitions, and href/src attributes in inline HTML.
 */
function rewriteLinks(lines: string[], rewrite: (target: string, image: boolean) => string): string[] {
  let fence: string | null = null;
  return lines.map((line) => {
    const f = FENCE.exec(line);
    if (f) {
      if (!fence) fence = f[1]!;
      else if (f[1]![0] === fence[0] && f[1]!.length >= fence.length && line.trim() === f[1]) fence = null;
      return line;
    }
    if (fence) return line;
    const def = /^( {0,3}\[[^\]]+\]:\s*)(\S+)(.*)$/.exec(line);
    if (def) return `${def[1]}${rewrite(def[2]!, false)}${def[3]}`;
    // Inline code is masked first, so a link whose text holds code still matches and no target
    // inside code is touched.
    const spans: string[] = [];
    const masked = line.replace(/(`+)[^`]*?\1/g, (span) => `\u0000${spans.push(span) - 1}\u0000`);
    return masked
      .replace(/(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?)\s*\)/g, (_m, bang: string, text: string, target: string, title: string) =>
        `${bang}[${text}](${rewrite(target, bang === "!")}${title})`,
      )
      .replace(/\b(href|src)="([^"]+)"/g, (_m, attr: string, target: string) => `${attr}="${rewrite(target, attr === "src")}"`)
      .replace(/\u0000(\d+)\u0000/g, (_m, i: string) => spans[Number(i)]!);
  });
}

// ─────────────────────────────────────────────────────────────── main ──

if (!existsSync(path.join(REPO, ".git"))) fail(`no git repository at ${REPO} (set AM_REPO)`);

const sha = git(["rev-parse", "HEAD"]).trim();
const committed = git(["show", "-s", "--format=%cI", "HEAD"]).trim();
const show = (p: string) => git(["show", `HEAD:${p}`]);
const objectType = (p: string): string | null => {
  const r = spawnSync("git", ["cat-file", "-t", `HEAD:${p}`], { cwd: REPO, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
};

// The sources, read once.
const sources = new Map<string, string[]>();
for (const d of specDocs) {
  if (sources.has(d.source)) continue;
  if (objectType(d.source) !== "blob") fail(`${d.source} is not a file at ${sha.slice(0, 8)}`);
  sources.set(d.source, show(d.source).split("\n"));
}

// The README's parts: which lines each carries, and which part each of its headings lands in.
const readme = sources.get("README.md");
const readmeParts = specDocs.filter((d) => d.source === "README.md");
const readmeAnchorPart = new Map<string, SpecDoc>();
const readmeLines = new Map<SpecDoc, string[]>();
if (readme) {
  const headings = headingsOf(readme);
  const h2 = headings.filter((h) => h.depth === 2);
  const claimed = new Map<string, SpecDoc>();
  for (const part of readmeParts) {
    for (const title of part.sections ?? []) {
      if (claimed.has(title)) fail(`README section "${title}" is claimed by ${claimed.get(title)!.slug} and ${part.slug}`);
      if (!h2.some((h) => h.text === title)) fail(`${part.slug} names README section "${title}", which README.md no longer has`);
      claimed.set(title, part);
    }
  }
  const unclaimed = h2.filter((h) => !claimed.has(h.text) && !README_SKIPPED.has(h.text));
  if (unclaimed.length) {
    fail(`README sections no part carries: ${unclaimed.map((h) => `"${h.text}"`).join(", ")}. Add them to a part in lib/spec-docs.ts.`);
  }

  // Line ranges: the preamble (after the title, before the first ##) opens the first part.
  const first = readmeParts[0]!;
  const ranges = new Map<SpecDoc, Array<[number, number]>>(readmeParts.map((p) => [p, []]));
  const titleLine = headings.find((h) => h.depth === 1)?.line ?? -1;
  ranges.get(first)!.push([titleLine + 1, h2[0]?.line ?? readme.length]);
  h2.forEach((h, i) => {
    const owner = claimed.get(h.text);
    if (owner) ranges.get(owner)!.push([h.line, h2[i + 1]?.line ?? readme.length]);
  });

  // Each heading's anchor goes to the part holding it (the preamble's to the first part).
  const anchors = anchorMap(headings);
  const seen = new Map<string, number>();
  let owner: SpecDoc = first;
  for (const h of headings) {
    if (h.depth === 2) owner = claimed.get(h.text) ?? owner;
    const base = githubSlug(h.text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const anchor = n === 0 ? base : `${base}-${n}`;
    if (!readmeAnchorPart.has(anchor) && anchors.has(anchor)) readmeAnchorPart.set(anchor, owner);
  }

  for (const part of readmeParts) {
    const body = ranges
      .get(part)!
      .sort((a, b) => a[0] - b[0])
      .flatMap(([a, b]) => readme.slice(a, b));
    while (body.length && !body.at(-1)!.trim()) body.pop();
    if (body.at(-1)?.trim() === "---") body.pop();
    while (body.length && !body.at(-1)!.trim()) body.pop();
    readmeLines.set(part, [`# ${part.title}`, "", ...body]);
  }
}

// Every registered document's anchors, so a link into another document lands on its heading.
const anchorsBySource = new Map<string, Map<string, string>>();
for (const [source, lines] of sources) anchorsBySource.set(source, anchorMap(headingsOf(lines)));
const docBySource = new Map(specDocs.filter((d) => d.source !== "README.md").map((d) => [d.source, d]));

const copyName = (d: SpecDoc) => d.filename.slice(SPEC_DOCS_DIR.length + 1);

function rewriterFor(d: SpecDoc) {
  const dir = path.posix.dirname(d.source);
  return (target: string, image: boolean): string => {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) return target;
    const hash = target.indexOf("#");
    const rawPath = hash >= 0 ? target.slice(0, hash) : target;
    const fragment = hash >= 0 ? target.slice(hash + 1) : "";

    // An anchor in this document.
    if (!rawPath) {
      if (d.source === "README.md") {
        const part = readmeAnchorPart.get(fragment);
        const id = anchorsBySource.get("README.md")!.get(fragment) ?? fragment;
        if (!part || part === d) return `#${id}`;
        return `./${copyName(part)}#${id}`;
      }
      return `#${anchorsBySource.get(d.source)?.get(fragment) ?? fragment}`;
    }

    let decoded: string;
    try {
      decoded = decodeURI(rawPath);
    } catch {
      return target;
    }
    // A few docs link through a maintainer's checkout path; read those as repository paths.
    const checkout = decoded.indexOf("/mcp_agent_mail_rust/");
    if (decoded.startsWith("/") && checkout >= 0) decoded = decoded.slice(checkout + "/mcp_agent_mail_rust/".length);
    const resolved = path.posix.normalize(path.posix.join(dir === "." ? "" : dir, decoded));
    if (resolved.startsWith("..") || path.posix.isAbsolute(resolved)) return target;

    if (!image) {
      if (resolved === "README.md" && readmeParts.length) {
        const part = (fragment && readmeAnchorPart.get(fragment)) || readmeParts[0]!;
        const id = fragment ? anchorsBySource.get("README.md")!.get(fragment) ?? fragment : "";
        return `./${copyName(part)}${id ? `#${id}` : ""}`;
      }
      const other = docBySource.get(resolved);
      if (other) {
        const id = fragment ? anchorsBySource.get(other.source)?.get(fragment) ?? fragment : "";
        return `./${copyName(other)}${id ? `#${id}` : ""}`;
      }
    }

    const type = objectType(resolved.replace(/\/$/, ""));
    if (!type) return target;
    if (image && type === "blob") return `${RAW}/${sha}/${resolved}`;
    return `${GITHUB}/${type === "tree" ? "tree" : "blob"}/${sha}/${resolved.replace(/\/$/, "")}${fragment ? `#${fragment}` : ""}`;
  };
}

mkdirSync(OUT_DIR, { recursive: true });
const written: Array<{ slug: string; filename: string; source: string; bytes: number; sha256: string }> = [];
for (const d of specDocs) {
  if (!d.filename.startsWith(`${SPEC_DOCS_DIR}/`)) fail(`${d.slug}: filename must start with ${SPEC_DOCS_DIR}/`);
  const lines = d.source === "README.md" ? readmeLines.get(d)! : sources.get(d.source)!;
  if (!lines.some((l, i) => i > 0 && l.trim())) fail(`${d.slug} would be empty`);
  let text = rewriteLinks(lines, rewriterFor(d)).join("\n");
  if (!text.endsWith("\n")) text += "\n";
  const bytes = Buffer.from(text, "utf8");
  writeFileSync(path.join(WEB_ROOT, "public", "spec-docs", d.filename), bytes);
  written.push({
    slug: d.slug,
    filename: d.filename,
    source: d.source,
    bytes: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

const record = {
  repository: GITHUB,
  commit: sha,
  committed,
  script: "scripts/sync-spec-docs.ts",
  docs: written,
};
writeFileSync(path.join(OUT_DIR, "sync.json"), `${JSON.stringify(record, null, 2)}\n`);

const kept = new Set(written.map((w) => path.basename(w.filename)));
const strays = readdirSync(OUT_DIR).filter((f) => f.endsWith(".md") && !kept.has(f));
console.log(`sync-spec-docs: wrote ${written.length} documents from ${sha.slice(0, 8)} (${committed}) to ${path.relative(WEB_ROOT, OUT_DIR)}/`);
for (const w of written) console.log(`  ${String(w.bytes).padStart(7)}  ${w.filename}  <-  ${w.source}`);
if (strays.length) {
  console.log(`  not in the registry, left in place: ${strays.join(", ")}`);
}
