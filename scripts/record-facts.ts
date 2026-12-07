#!/usr/bin/env bun
/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * record-facts.ts
 *
 * Reads the MCP Agent Mail Rust repo and writes the committed data files the
 * site imports at build time (data/*.json). Vercel builds never need the Rust
 * repo; run this by hand when the product moves:
 *
 *   AM_REPO=../mcp_agent_mail_rust bun scripts/record-facts.ts
 *
 * Rules this script keeps:
 * - Read-only. It runs git commands that read (rev-parse, log, show, ls-tree,
 *   grep, for-each-ref, rev-list, describe), reads files, and (only to print
 *   cross-checks) runs `tokei` and the installed `am capabilities`. It never
 *   checks out, builds, stashes or writes in the Rust repo or in frankentui.
 * - Rust code lines come from this script's own lexer with tokei's line rules.
 *   tokei itself misreads files containing the char literal '"' (it opens a
 *   string there), which undercounts this repo by about 55k lines, so it is
 *   only a printed cross-check. The CLI tree comes from the clap source, not
 *   from the installed `am`, which may predate HEAD.
 * - Everything is read from the HEAD commit (git show HEAD:path), so a dirty
 *   working tree does not leak into the output.
 * - Deterministic. The same HEAD gives byte-identical files: keys are sorted,
 *   and the only dates are commit, tag and evidence dates. No "now".
 * - Every number carries its source as "file:line" or a command string.
 *
 * Env:
 *   AM_REPO    path to mcp_agent_mail_rust (default ../mcp_agent_mail_rust)
 *   FTUI_REPO  path to frankentui, for theme palettes (default ../frankentui);
 *              falls back to the cargo registry copy of ftui-extras.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

type J = any;

// ───────────────────────────────────────────────────────────── setup ──

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = process.env.AM_REPO
  ? path.resolve(process.cwd(), process.env.AM_REPO)
  : path.resolve(WEB_ROOT, "..", "mcp_agent_mail_rust");
const FTUI_REPO = process.env.FTUI_REPO
  ? path.resolve(process.cwd(), process.env.FTUI_REPO)
  : path.resolve(WEB_ROOT, "..", "frankentui");
const DATA_DIR = path.join(WEB_ROOT, "data");
const SCRIPT = "scripts/record-facts.ts";

const warnings: string[] = [];
const notes: string[] = [];
const warn = (m: string) => {
  warnings.push(m);
};

interface RunResult {
  ok: boolean;
  out: string;
  err: string;
}

function run(cmd: string, args: string[], cwd?: string): RunResult {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 1 << 30,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", LC_ALL: "C", TZ: "UTC", GIT_PAGER: "cat" },
  });
  return {
    ok: !r.error && r.status === 0,
    out: r.stdout ?? "",
    err: `${r.stderr ?? ""}${r.error ? String(r.error) : ""}`,
  };
}

function git(args: string[], opts: { allowFail?: boolean; repo?: string } = {}): string {
  const r = run("git", ["-C", opts.repo ?? REPO, ...args]);
  if (!r.ok && !opts.allowFail) throw new Error(`git ${args.join(" ")} failed: ${r.err.trim()}`);
  return r.ok ? r.out : "";
}

if (!existsSync(path.join(REPO, "Cargo.toml"))) {
  console.error(`AM_REPO does not look like mcp_agent_mail_rust: ${REPO}`);
  process.exit(1);
}

const HEAD = git(["rev-parse", "HEAD"]).trim();
const HEAD_DATE = git(["show", "-s", "--format=%cI", HEAD]).trim();
const HEAD_DAY = HEAD_DATE.slice(0, 10);

// ─────────────────────────────────────────────────────── file access ──

const headCache = new Map<string, string | null>();
function readAt(rev: string, p: string): string | null {
  if (rev === HEAD && headCache.has(p)) return headCache.get(p) ?? null;
  const r = run("git", ["-C", REPO, "show", `${rev}:${p}`]);
  const v = r.ok ? r.out : null;
  if (rev === HEAD) headCache.set(p, v);
  return v;
}
const tryRead = (p: string) => readAt(HEAD, p);
function read(p: string): string {
  const t = tryRead(p);
  if (t === null) throw new Error(`missing at HEAD: ${p}`);
  return t;
}
function tryJson(p: string): J | null {
  const t = tryRead(p);
  if (t === null) {
    warn(`evidence file missing at HEAD, skipped: ${p}`);
    return null;
  }
  try {
    return JSON.parse(t);
  } catch {
    warn(`evidence file is not JSON, skipped: ${p}`);
    return null;
  }
}

const linesCache = new Map<string, string[]>();
function fileLines(p: string): string[] {
  let v = linesCache.get(p);
  if (!v) {
    v = read(p).split("\n");
    linesCache.set(p, v);
  }
  return v;
}
const startsCache = new Map<string, number[]>();
/** 1-based line of a character offset in a HEAD file. */
function lineOf(p: string, offset: number): number {
  let s = startsCache.get(p);
  if (!s) {
    s = [0];
    const t = read(p);
    for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) s.push(i + 1);
    startsCache.set(p, s);
  }
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}
/** 1-based line of the nth line (from `from`) matching; 0 when absent. */
function findLine(p: string, re: RegExp | string, from = 1, nth = 1): number {
  const ls = fileLines(p);
  let seen = 0;
  for (let i = Math.max(0, from - 1); i < ls.length; i++) {
    const hit = typeof re === "string" ? ls[i].includes(re) : re.test(ls[i]);
    if (hit && ++seen === nth) return i + 1;
  }
  return 0;
}
function at(p: string, a: number, b?: number): string {
  if (!a) return p;
  return b && b !== a ? `${p}:${a}-${b}` : `${p}:${a}`;
}

let trackedFiles: string[] | null = null;
function tracked(): string[] {
  if (!trackedFiles) trackedFiles = git(["ls-tree", "-r", "--name-only", HEAD]).split("\n").filter(Boolean);
  return trackedFiles;
}

// ─────────────────────────────────────────────── formatting helpers ──

function grp(n: number): string {
  const neg = n < 0;
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return neg ? `-${s}` : s;
}
function sig3(v: number): string {
  if (Math.abs(v) >= 1000) return grp(v);
  return String(Number(v.toPrecision(3)));
}
function dispUs(us: number): string {
  if (us >= 1e6) return `${sig3(us / 1e6)} s`;
  if (us >= 1e3) return `${sig3(us / 1e3)} ms`;
  return `${sig3(us)} µs`;
}
const dispMs = (ms: number) => dispUs(ms * 1e3);
const dispS = (s: number) => dispUs(s * 1e6);
function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
const round = (v: number, d: number) => Number(v.toFixed(d));

// ───────────────────────────────────────────────────── rust lexing ──

/** Character classes from lexRust. */
const K_CODE = 0;
const K_COMMENT = 1;
const K_STRING = 2; // contents of string and char literals (delimiters are code)

/**
 * One pass over Rust source that labels every character as code, comment or
 * string contents. Handles nested block comments, raw and byte strings, char
 * literals (including '"') and lifetimes. Masking and line counting share it.
 */
function lexRust(s: string): Uint8Array {
  const n = s.length;
  const k = new Uint8Array(n);
  const mark = (from: number, to: number, kind: number) => {
    for (let x = from; x < to && x < n; x++) k[x] = kind;
  };
  const isId = (c: string | undefined) => c !== undefined && /[A-Za-z0-9_]/.test(c);
  let i = 0;
  while (i < n) {
    const c = s[i];
    const d = s[i + 1];
    if (c === "/" && d === "/") {
      let j = s.indexOf("\n", i);
      if (j < 0) j = n;
      mark(i, j, K_COMMENT);
      i = j;
      continue;
    }
    if (c === "/" && d === "*") {
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (s[j] === "/" && s[j + 1] === "*") {
          depth++;
          j += 2;
        } else if (s[j] === "*" && s[j + 1] === "/") {
          depth--;
          j += 2;
        } else j++;
      }
      mark(i, j, K_COMMENT);
      i = j;
      continue;
    }
    if ((c === "r" || (c === "b" && d === "r")) && !isId(s[i - 1])) {
      let j = c === "b" ? i + 2 : i + 1;
      let hashes = 0;
      while (s[j] === "#") {
        hashes++;
        j++;
      }
      if (s[j] === '"') {
        const close = `"${"#".repeat(hashes)}`;
        const end = s.indexOf(close, j + 1);
        mark(j + 1, end < 0 ? n : end, K_STRING);
        i = end < 0 ? n : end + close.length;
        continue;
      }
    }
    if (c === '"' || (c === "b" && d === '"' && !isId(s[i - 1]))) {
      const open = c === "b" ? i + 1 : i;
      let j = open + 1;
      while (j < n && s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
      mark(open + 1, j, K_STRING);
      i = j + 1;
      continue;
    }
    if (c === "'") {
      if (d === "\\") {
        let j = i + 3;
        while (j < n && s[j] !== "'" && s[j] !== "\n") j++;
        if (s[j] === "'") {
          mark(i + 1, j, K_STRING);
          i = j + 1;
          continue;
        }
      } else if (s[i + 2] === "'" && d !== undefined && d !== "\n") {
        k[i + 1] = K_STRING;
        i += 3;
        continue;
      } else if (s[i + 3] === "'" && d !== undefined && /[\uD800-\uDBFF]/.test(d)) {
        mark(i + 1, i + 3, K_STRING);
        i += 4;
        continue;
      }
    }
    i++;
  }
  return k;
}

/** Same-length copy of Rust source with comments and string/char contents blanked. */
function maskRust(s: string): string {
  const k = lexRust(s);
  const o: string[] = new Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = k[i] !== K_CODE && s[i] !== "\n" ? " " : s[i];
  return o.join("");
}

const maskCache = new Map<string, string>();
function masked(p: string): string {
  let m = maskCache.get(p);
  if (m === undefined) {
    m = maskRust(read(p));
    maskCache.set(p, m);
  }
  return m;
}

/** Parse a Rust string literal ("…", r#"…"#, b"…") that starts at or after `i`. */
function rustString(s: string, i: number): { value: string; end: number } | null {
  let k = i;
  while (k < s.length && /\s/.test(s[k])) k++;
  let raw = false;
  let hashes = 0;
  if (s[k] === "b") k++;
  if (s[k] === "r") {
    raw = true;
    k++;
    while (s[k] === "#") {
      hashes++;
      k++;
    }
  }
  if (s[k] !== '"') return null;
  if (raw) {
    const close = `"${"#".repeat(hashes)}`;
    const end = s.indexOf(close, k + 1);
    if (end < 0) return null;
    return { value: s.slice(k + 1, end), end: end + close.length };
  }
  let out = "";
  let j = k + 1;
  while (j < s.length && s[j] !== '"') {
    if (s[j] !== "\\") {
      out += s[j++];
      continue;
    }
    const e = s[j + 1];
    if (e === "\n" || e === "\r") {
      j += 2;
      while (j < s.length && /\s/.test(s[j])) j++;
      continue;
    }
    if (e === "n") out += "\n";
    else if (e === "t") out += "\t";
    else if (e === "r") out += "\r";
    else if (e === "0") out += "\0";
    else if (e === "x") {
      out += String.fromCharCode(parseInt(s.slice(j + 2, j + 4), 16));
      j += 4;
      continue;
    } else if (e === "u") {
      const close = s.indexOf("}", j);
      out += String.fromCodePoint(parseInt(s.slice(j + 3, close), 16));
      j = close + 1;
      continue;
    } else out += e;
    j += 2;
  }
  return { value: out, end: j + 1 };
}

function matchClose(m: string, openIdx: number): number {
  const open = m[openIdx];
  const close = open === "(" ? ")" : open === "[" ? "]" : open === "{" ? "}" : "";
  let depth = 0;
  for (let i = openIdx; i < m.length; i++) {
    const c = m[i];
    if (c === open) depth++;
    else if (c === close && --depth === 0) return i;
  }
  return -1;
}

interface Item {
  file: string;
  start: number;
  open: number;
  close: number;
  line: number;
}

/** Find `enum|struct|fn|const NAME` with a braced (or bracketed, for const) body. */
function findItem(files: string[], kind: "enum" | "struct" | "fn" | "const", name: string): Item | null {
  const re = new RegExp(`\\b${kind}\\s+${name}\\b`, "g");
  for (const f of files) {
    if (tryRead(f) === null) continue;
    const m = masked(f);
    re.lastIndex = 0;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(m))) {
      let k = mm.index + mm[0].length;
      if (kind === "const") {
        // Skip the type annotation (which may itself contain brackets) up to the initializer.
        const eq = m.indexOf("=", k);
        const semi = m.indexOf(";", k);
        if (eq < 0 || (semi >= 0 && semi < eq)) continue;
        k = eq + 1;
      }
      let paren = 0;
      let open = -1;
      for (; k < m.length; k++) {
        const c = m[k];
        if (c === "(") paren++;
        else if (c === ")") paren--;
        else if (paren === 0 && c === ";") break;
        else if (paren === 0 && (c === "{" || (kind === "const" && c === "["))) {
          open = k;
          break;
        } else if (kind === "struct" && paren === 0 && c === "(") break;
      }
      if (open < 0) continue;
      const close = matchClose(m, open);
      if (close < 0) continue;
      return { file: f, start: mm.index, open, close, line: lineOf(f, mm.index) };
    }
  }
  return null;
}
const body = (it: Item) => read(it.file).slice(it.open + 1, it.close);

interface Variant {
  name: string;
  attrs: string[];
  docs: string[];
  kind: "unit" | "tuple" | "struct";
  payload: string;
  payloadOffset: number;
  line: number;
}

function enumVariants(it: Item): Variant[] {
  const t = read(it.file);
  const m = masked(it.file);
  const out: Variant[] = [];
  let i = it.open + 1;
  let attrs: string[] = [];
  let regionStart = i;
  while (i < it.close) {
    const c = m[i];
    if (/\s/.test(c) || c === ",") {
      i++;
      continue;
    }
    if (c === "#" && m[i + 1] === "[") {
      const e = matchClose(m, i + 1);
      attrs.push(t.slice(i, e + 1));
      i = e + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < it.close && /\w/.test(m[j])) j++;
      const name = t.slice(i, j);
      const docs = t
        .slice(regionStart, i)
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.startsWith("///") && !l.startsWith("////"))
        .map((l) => l.slice(3).replace(/^ /, ""));
      let k = j;
      while (/\s/.test(m[k])) k++;
      let kind: Variant["kind"] = "unit";
      let payload = "";
      let payloadOffset = -1;
      if (m[k] === "(" || m[k] === "{") {
        const e = matchClose(m, k);
        kind = m[k] === "(" ? "tuple" : "struct";
        payload = t.slice(k + 1, e);
        payloadOffset = k + 1;
        k = e + 1;
      }
      while (k < it.close && m[k] !== ",") k++;
      out.push({ name, attrs, docs, kind, payload, payloadOffset, line: lineOf(it.file, i) });
      attrs = [];
      i = k + 1;
      regionStart = i;
      continue;
    }
    i++;
  }
  return out;
}

// ───────────────────────────────────────────────── repo inventory ──

const CARGO = "Cargo.toml";
const versionLine = findLine(CARGO, /^version\s*=\s*"/, findLine(CARGO, "[workspace.package]"));
const VERSION = (fileLines(CARGO)[versionLine - 1].match(/"([^"]+)"/) ?? [])[1] ?? "unknown";
const membersStart = findLine(CARGO, /^members\s*=\s*\[/);
const membersEnd = findLine(CARGO, /^\]/, membersStart);
const MEMBERS = fileLines(CARGO)
  .slice(membersStart, membersEnd - 1)
  .map((l) => (l.match(/"([^"]+)"/) ?? [])[1])
  .filter((x): x is string => !!x);

// Tags reachable from HEAD only, so a release tagged after HEAD cannot change this HEAD's output.
interface Tag {
  name: string;
  date: string;
  day: string;
  type: string;
  commit: string;
  subject: string;
}
const TAGS: Tag[] = git([
  "for-each-ref",
  `--merged=${HEAD}`,
  "--sort=creatordate",
  "--format=%(refname:short)|%(creatordate:iso-strict)|%(objecttype)|%(*objectname)%(objectname)|%(contents:subject)",
  "refs/tags",
])
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const [name, date, type, obj, ...rest] = l.split("|");
    // For annotated tags %(*objectname) is the peeled commit and is printed before %(objectname).
    const commit = type === "tag" ? obj.slice(0, 40) : obj.slice(0, 40);
    return { name, date, day: date.slice(0, 10), type, commit, subject: rest.join("|") };
  })
  .filter((t) => /^v\d+\.\d+\.\d+$/.test(t.name));
const releaseTag = TAGS.find((t) => t.name === `v${VERSION}`) ?? TAGS[TAGS.length - 1];
if (releaseTag && releaseTag.name !== `v${VERSION}`) warn(`no tag v${VERSION}; released date uses ${releaseTag.name}`);
const commitsSinceRelease = releaseTag ? Number(git(["rev-list", "--count", `${releaseTag.name}..${HEAD}`]).trim()) : 0;

// ────────────────────────────────────────── crates, lines and tests ──

const RUST_FILES = tracked().filter((f) => f.startsWith("crates/") && f.endsWith(".rs"));
const TEST_RE = "^[[:space:]]*#\\[test\\]";

function grepCounts(rev: string, pattern: string, extended: boolean, pathspec: string): Map<string, number> {
  const args = ["grep", "-c", ...(extended ? ["-E"] : []), "-e", pattern, rev, "--", pathspec];
  const out = git(args, { allowFail: true });
  const res = new Map<string, number>();
  for (const l of out.split("\n")) {
    if (!l) continue;
    const s = l.startsWith(`${rev}:`) ? l.slice(rev.length + 1) : l;
    const k = s.lastIndexOf(":");
    res.set(s.slice(0, k), Number(s.slice(k + 1)));
  }
  return res;
}
const sumMap = (m: Map<string, number>, pred: (k: string) => boolean = () => true) => {
  let s = 0;
  for (const [k, v] of m) if (pred(k)) s += v;
  return s;
};

const lineCounts = grepCounts(HEAD, "", false, "crates/*.rs");
const testCounts = grepCounts(HEAD, TEST_RE, true, "crates/*.rs");
const repoTestCounts = grepCounts(HEAD, TEST_RE, true, "*.rs");

/**
 * Line counts with tokei's Rust rules: a line with any code or string content
 * is code (blank lines inside a multi-line string too), a line with only
 * comments (or blank inside a block comment) is a comment, anything else is
 * blank. Doc comments are comments. Unlike tokei, char literals such as '"'
 * do not open a string, which is why tokei undercounts some files here.
 */
function countRust(text: string): { code: number; comments: number; blanks: number } {
  const k = lexRust(text);
  let code = 0;
  let comments = 0;
  let blanks = 0;
  let start = 0;
  const n = text.length;
  while (start < n) {
    let end = text.indexOf("\n", start);
    if (end < 0) end = n;
    const prev = start > 0 ? k[start - 1] : K_CODE;
    let hasCode = prev === K_STRING;
    let hasComment = prev === K_COMMENT;
    for (let x = start; x < end && !hasCode; x++) {
      const ch = text.charCodeAt(x);
      const ws = ch === 32 || ch === 9 || ch === 13;
      if (k[x] === K_STRING) hasCode = true;
      else if (k[x] === K_COMMENT) hasComment = hasComment || !ws;
      else if (!ws) hasCode = true;
    }
    if (hasCode) code++;
    else if (hasComment) comments++;
    else blanks++;
    start = end + 1;
  }
  return { code, comments, blanks };
}

interface CodeCount {
  method: string;
  perFile: Map<string, number>;
  code: number;
  comments: number;
  blanks: number;
}
/** Counts every tracked crates/ .rs blob at HEAD with countRust. */
function codeCounts(): CodeCount {
  const perFile = new Map<string, number>();
  let code = 0;
  let comments = 0;
  let blanks = 0;
  for (const f of RUST_FILES) {
    const c = countRust(read(f));
    perFile.set(f, c.code);
    code += c.code;
    comments += c.comments;
    blanks += c.blanks;
  }
  return {
    method:
      "record-facts Rust lexer over the tracked crates/**/*.rs blobs at HEAD with tokei's line rules (code = any code or string content; comment-only and blank lines excluded)",
    perFile,
    code,
    comments,
    blanks,
  };
}
const CODE = codeCounts();

/**
 * tokei cross-check, printed in the summary only (never written). tokei reads a
 * char literal such as '"' as the start of a string, which desynchronises it in
 * files that contain one, so its totals for this repo are not used.
 */
function tokeiCrossCheck(): string {
  if (!run("tokei", ["--version"]).ok) return "tokei not installed; cross-check skipped";
  if (!run("git", ["-C", REPO, "diff", "--quiet", HEAD, "--", "crates"]).ok) {
    return "crates/ differs from HEAD in the working tree; tokei cross-check skipped";
  }
  const perFile = new Map<string, number>();
  let code = 0;
  for (let i = 0; i < RUST_FILES.length; i += 400) {
    const r = run("tokei", ["-o", "json", "-t", "Rust", ...RUST_FILES.slice(i, i + 400)], REPO);
    if (!r.ok) return "tokei failed; cross-check skipped";
    const rust = JSON.parse(r.out).Rust ?? { reports: [], code: 0 };
    code += rust.code;
    for (const rep of rust.reports) perFile.set(String(rep.name).replace(/^\.\//, ""), rep.stats.code);
  }
  const diffs = RUST_FILES.map((f) => ({ f, d: (CODE.perFile.get(f) ?? 0) - (perFile.get(f) ?? 0) }))
    .filter((x) => x.d !== 0)
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const top = diffs
    .slice(0, 3)
    .map((x) => `${x.f} ${x.d > 0 ? "+" : ""}${x.d}`)
    .join(", ");
  return `tokei code ${grp(code)} vs rustCode ${grp(CODE.code)} (${diffs.length} files differ; largest: ${top || "none"})`;
}

const crateDirs = git(["ls-tree", "-d", "--name-only", HEAD, "crates/"]).split("\n").filter(Boolean);
interface CrateRow {
  name: string;
  role: string;
  member: boolean;
  files: number;
  lines: number;
  code: number;
  tests: number;
}
const crateSources: Record<string, string> = {};
const CRATES: CrateRow[] = crateDirs
  .map((dir) => {
    const name = dir.replace(/^crates\//, "");
    const toml = `${dir}/Cargo.toml`;
    const dl = tryRead(toml) ? findLine(toml, /^description\s*=/) : 0;
    const role = dl ? (rustString(fileLines(toml)[dl - 1], fileLines(toml)[dl - 1].indexOf('"'))?.value ?? "") : "";
    if (dl) crateSources[name] = at(toml, dl);
    const inCrate = (k: string) => k.startsWith(`${dir}/`);
    return {
      name,
      role,
      member: MEMBERS.includes(dir),
      files: RUST_FILES.filter(inCrate).length,
      lines: sumMap(lineCounts, inCrate),
      code: sumMap(CODE.perFile, inCrate),
      tests: sumMap(testCounts, inCrate),
    };
  })
  .sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));

const rustLines = sumMap(lineCounts);
const testsCrates = sumMap(testCounts);
const testsWorkspace = CRATES.filter((c) => c.member).reduce((s, c) => s + c.tests, 0);
const testsRepo = sumMap(repoTestCounts);

// unsafe: crate roots that forbid it, and unsafe blocks anywhere else (integration tests).
const rootFiles = RUST_FILES.filter((f) => /^crates\/[^/]+\/src\/(lib|main)\.rs$/.test(f));
const forbidRoots = rootFiles.filter((f) => /#!\[forbid\(unsafe_code\)\]/.test(masked(f)));
const unsafeCandidates = [...grepCounts(HEAD, "unsafe", false, "crates/*.rs").keys()];
let unsafeBlocks = 0;
const unsafeFiles: string[] = [];
for (const f of unsafeCandidates) {
  const n = (masked(f).match(/(^|[^A-Za-z0-9_])unsafe\s*\{/g) ?? []).length;
  if (n) {
    unsafeBlocks += n;
    unsafeFiles.push(f);
  }
}

// ─────────────────────────────────────────── tools, resources, macros ──

const TOOLS_DIR = "crates/mcp-agent-mail-tools/src/";
const TOOLS_FILES = tracked().filter((f) => f.startsWith(TOOLS_DIR) && f.endsWith(".rs"));
const TOOLS_LIB = `${TOOLS_DIR}lib.rs`;

/** All `#[<attr>(…)]` attributes in the tools crate keyed by the fn that follows. */
function attributedFns(attr: "tool" | "resource"): Map<string, { fields: Record<string, string>; file: string; line: number }> {
  const res = new Map<string, { fields: Record<string, string>; file: string; line: number }>();
  for (const f of TOOLS_FILES) {
    const t = read(f);
    const m = masked(f);
    const re = new RegExp(`#\\[${attr}\\(`, "g");
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(m))) {
      const open = mm.index + mm[0].length - 1;
      const close = matchClose(m, open);
      const fields: Record<string, string> = {};
      const fre = /\b(\w+)\s*=\s*/g;
      const inner = m.slice(open + 1, close);
      let fm: RegExpExecArray | null;
      while ((fm = fre.exec(inner))) {
        const s = rustString(t, open + 1 + fm.index + fm[0].length);
        if (s) fields[fm[1]] = s.value;
      }
      const fn = /\bfn\s+([A-Za-z_]\w*)/.exec(m.slice(close));
      if (fn) res.set(fn[1], { fields, file: f, line: lineOf(f, mm.index) });
    }
  }
  return res;
}

function firstSentence(text: string): string {
  const para = text.split(/\n\s*\n/)[0].replace(/\s+/g, " ").trim();
  const m = /^(.+?[.!?])(\s+[A-Z(`"]|$)/.exec(para);
  return (m ? m[1] : para).trim();
}

function toolClusterMap(src: string): { name: string; cluster: string; offset: number }[] {
  const start = src.indexOf("TOOL_CLUSTER_MAP");
  if (start < 0) return [];
  const m = maskRust(src);
  const open = m.indexOf("[", m.indexOf("=", start));
  const close = matchClose(m, open);
  const consts = new Map<string, string>();
  for (const c of src.matchAll(/pub const ([A-Z_]+): &str = "([a-z_]+)";/g)) consts.set(c[1], c[2]);
  const out: { name: string; cluster: string; offset: number }[] = [];
  const re = /\(\s*"([a-z_]+)"\s*,\s*(?:clusters::)?([A-Z_]+|"[a-z_]+")\s*,?\s*\)/g;
  const slice = src.slice(open, close);
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(slice))) {
    const raw = mm[2];
    const cluster = raw.startsWith('"') ? raw.slice(1, -1) : (consts.get(raw) ?? raw.toLowerCase());
    out.push({ name: mm[1], cluster, offset: open + mm.index });
  }
  return out;
}

const toolAttrs = attributedFns("tool");
const clusterMap = toolClusterMap(read(TOOLS_LIB));
const clusterMapStart = findLine(TOOLS_LIB, /pub const TOOL_CLUSTER_MAP/);
const clusterMapEnd = findLine(TOOLS_LIB, /^\];/, clusterMapStart);
const TOOLS = clusterMap.map((e) => {
  const a = toolAttrs.get(e.name);
  if (!a) warn(`tool ${e.name} is in TOOL_CLUSTER_MAP but has no #[tool] fn`);
  return {
    name: e.name,
    cluster: e.cluster,
    description: a ? firstSentence(a.fields.description ?? "") : "",
    source: a ? at(a.file, a.line) : at(TOOLS_LIB, lineOf(TOOLS_LIB, e.offset)),
  };
});
for (const name of toolAttrs.keys()) {
  if (!clusterMap.some((e) => e.name === name)) warn(`#[tool] fn ${name} is missing from TOOL_CLUSTER_MAP`);
}
const clusterOrder: string[] = [];
for (const t of TOOLS) if (!clusterOrder.includes(t.cluster)) clusterOrder.push(t.cluster);
const CLUSTERS = clusterOrder.map((id) => ({ id, count: TOOLS.filter((t) => t.cluster === id).length }));

const SERVER_LIB = "crates/mcp-agent-mail-server/src/lib.rs";
const resourceAttrs = attributedFns("resource");
const RESOURCE_GROUPS: Record<string, string> = {
  config: "tooling",
  tooling: "tooling",
  identity: "tooling",
  projects: "tooling",
  project: "directory",
  agents: "directory",
  product: "directory",
  file_reservations: "directory",
  message: "mail",
  thread: "mail",
  inbox: "mail",
  outbox: "mail",
  mailbox: "mail",
  "mailbox-with-commits": "mail",
  views: "views",
};
const snake = (camel: string) =>
  camel
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();
const registered: { struct: string; fn: string; line: number }[] = [];
{
  const t = read(SERVER_LIB);
  const re = /\.resource\((\w+)Resource\)/g;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(t))) registered.push({ struct: `${mm[1]}Resource`, fn: snake(mm[1]), line: lineOf(SERVER_LIB, mm.index) });
}
/** Resources implemented by hand (`impl ResourceHandler for X`) instead of with #[resource]. */
function manualResource(struct: string): { fields: Record<string, string>; file: string; line: number } | null {
  for (const f of TOOLS_FILES) {
    const t = read(f);
    const m = masked(f);
    const im = new RegExp(`impl\\s+[\\w:]*ResourceHandler\\s+for\\s+${struct}\\b`).exec(m);
    if (!im) continue;
    const open = m.indexOf("{", im.index);
    const blk = t.slice(open, matchClose(m, open));
    const fields: Record<string, string> = {};
    for (const key of ["uri", "description"]) {
      const fm = new RegExp(`\\b${key}:\\s*(?:Some\\()?\\s*(?:("|r#*")|([A-Z_][A-Z0-9_]*))`).exec(blk);
      if (!fm) continue;
      if (fm[1]) fields[key] = rustString(blk, fm.index + fm[0].length - fm[1].length)?.value ?? "";
      else {
        const cm = new RegExp(`const\\s+${fm[2]}\\s*:\\s*&str\\s*=\\s*`).exec(t);
        if (cm) fields[key] = rustString(t, cm.index + cm[0].length)?.value ?? "";
      }
    }
    if (fields.uri) return { fields, file: f, line: lineOf(f, im.index) };
  }
  return null;
}
const resourceHandlers = registered.map((r) => {
  const a = resourceAttrs.get(r.fn) ?? manualResource(r.struct);
  if (!a) warn(`registered resource ${r.struct} has no #[resource] fn ${r.fn} or ResourceHandler impl`);
  return { ...r, uri: a?.fields.uri ?? "", description: a ? firstSentence(a.fields.description ?? "") : "", source: a ? at(a.file, a.line) : "" };
});
const RESOURCES = resourceHandlers
  .filter((r) => r.uri && !r.uri.includes("?{query}"))
  .map((r) => {
    const seg = r.uri.replace(/^resource:\/\//, "").split("/")[0];
    if (!RESOURCE_GROUPS[seg]) warn(`resource ${r.uri} has no group mapping; grouped as "${seg}"`);
    return { uri: r.uri, group: RESOURCE_GROUPS[seg] ?? seg, description: r.description, source: r.source };
  });
const resourceRegStart = registered.length ? registered[0].line : 0;
const resourceRegEnd = registered.length ? registered[registered.length - 1].line : 0;

const MACROS = TOOLS.filter((t) => t.cluster === "workflow_macros").map((t) => ({ name: t.name, description: t.description, source: t.source }));

// ──────────────────────────────────────────────────────── CLI tree ──

const CLI_LIB = "crates/mcp-agent-mail-cli/src/lib.rs";
const CLI_FILES = [
  CLI_LIB,
  ...tracked()
    .filter((f) => f.startsWith("crates/mcp-agent-mail-cli/src/") && f.endsWith(".rs") && f !== CLI_LIB)
    .sort(),
];

interface Cmd {
  name: string;
  about: string;
  source: string;
  children: Cmd[];
}
function attrValue(attrs: string[], key: string): string | null {
  for (const a of attrs) {
    if (!/^#\[(command|clap)\(/.test(a)) continue;
    const m = new RegExp(`\\b${key}\\s*=\\s*`).exec(a);
    if (m) {
      const s = rustString(a, m.index + m[0].length);
      if (s) return s.value;
    }
  }
  return null;
}
const kebab = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();
function clapAbout(docs: string[]): string {
  const para: string[] = [];
  for (const l of docs) {
    if (l.trim() === "") {
      if (para.length) break;
      continue;
    }
    para.push(l.trim());
  }
  let s = para.join(" ");
  if (s.endsWith(".") && !s.endsWith("..")) s = s.slice(0, -1);
  return s;
}
const lastSeg = (ty: string) => {
  let t = ty.trim();
  for (;;) {
    const m = /^(?:Option|Box)<(.+)>$/.exec(t);
    if (!m) break;
    t = m[1].trim();
  }
  return t.split("::").pop()!.trim();
};
function subcommandField(text: string): string | null {
  const m = /#\[(?:command|clap)\(subcommand\)\][\s\S]*?(?:pub(?:\([^)]*\))?\s+)?\w+\s*:\s*([^,}]+)/.exec(text);
  return m ? lastSeg(m[1]) : null;
}
/** Where each subcommand list was declared (the enum), for citations. */
const enumSource = new WeakMap<Cmd[], string>();
function childrenOfType(ty: string, seen: Set<string>): Cmd[] {
  if (seen.has(ty)) return [];
  const en = findItem(CLI_FILES, "enum", ty);
  if (en) {
    const cmds = parseCmdEnum(en, new Set([...seen, ty]));
    enumSource.set(cmds, at(en.file, en.line));
    return cmds;
  }
  const st = findItem(CLI_FILES, "struct", ty);
  if (st) {
    const sub = subcommandField(body(st));
    if (sub) return childrenOfType(sub, new Set([...seen, ty]));
  }
  return [];
}
function parseCmdEnum(it: Item, seen: Set<string>): Cmd[] {
  const out: Cmd[] = [];
  for (const v of enumVariants(it)) {
    const cmdAttrs = v.attrs.filter((a) => /^#\[(command|clap)\(/.test(a));
    if (cmdAttrs.some((a) => /\bhide\s*=\s*true\b|\bskip\b|external_subcommand/.test(a))) continue;
    const name = attrValue(v.attrs, "name") ?? kebab(v.name);
    const about = attrValue(v.attrs, "about") ?? clapAbout(v.docs);
    let children: Cmd[] = [];
    if (v.kind === "struct") {
      const sub = subcommandField(v.payload);
      if (sub) children = childrenOfType(sub, seen);
    } else if (v.kind === "tuple") {
      children = childrenOfType(lastSeg(v.payload), seen);
    }
    out.push({ name, about, source: at(it.file, v.line), children });
  }
  return out;
}
const commandsEnum = findItem([CLI_LIB], "enum", "Commands");
if (!commandsEnum) throw new Error("enum Commands not found in the CLI crate");
const CLI = parseCmdEnum(commandsEnum, new Set(["Commands"]));
function walk(cmds: Cmd[], prefix: string, out: { path: string; about: string }[]) {
  for (const c of cmds) {
    const p = prefix ? `${prefix} ${c.name}` : c.name;
    out.push({ path: p, about: c.about });
    walk(c.children, p, out);
  }
  return out;
}
const CLI_PATHS = walk(CLI, "", []);
const cliTop = (n: string) => CLI.find((c) => c.name === n);
const ROBOT = (cliTop("robot")?.children ?? []).map((c) => ({ name: c.name, description: c.about, source: c.source }));
const DOCTOR_VERBS = (cliTop("doctor")?.children ?? []).map((c) => c.name);
const subSource = (n: string) => {
  const c = cliTop(n);
  return c ? (enumSource.get(c.children) ?? c.source) : "";
};
const verifyEnum = findItem([CLI_LIB], "enum", "VerifyLane");
const VERIFY_LANES = verifyEnum
  ? enumVariants(verifyEnum).map((v) => ({ name: kebab(v.name), command: clapAbout(v.docs).replace(/^`|`$/g, ""), source: at(CLI_LIB, v.line) }))
  : [];

// Cross-check against the installed `am` when it reports the same version.
// The binary is only a check: it may have been built from the release tag while HEAD has moved on.
const crossCheck: string[] = [];
{
  const v = run("am", ["--version"]);
  const installed = v.ok ? v.out.trim().replace(/^am\s+/, "") : null;
  if (installed === VERSION) {
    const caps = run("am", ["capabilities", "--format", "json"]);
    if (caps.ok) {
      try {
        const j = JSON.parse(caps.out);
        const theirs = new Set<string>((j.commands ?? []).map((c: J) => String(c.name)));
        const ours = new Set(CLI_PATHS.map((p) => p.path));
        const missing = [...theirs].filter((x) => !ours.has(x)).sort();
        const extra = [...ours].filter((x) => !theirs.has(x)).sort();
        const aboutDiff = (j.commands ?? []).filter((c: J) => {
          const o = CLI_PATHS.find((p) => p.path === c.name);
          return o && o.about !== c.about;
        }).length;
        crossCheck.push(
          `am capabilities (installed am ${installed}): ${theirs.size} paths vs ${ours.size} from source; ` +
            `missing from source: ${missing.length ? missing.join(", ") : "none"}; ` +
            `only in source: ${extra.length ? extra.join(", ") : "none"}; about text differs on ${aboutDiff}`,
        );
      } catch {
        crossCheck.push("am capabilities returned non-JSON; skipped");
      }
    }
  } else {
    crossCheck.push(`installed am is ${installed ?? "absent"}, Cargo.toml is ${VERSION}: capabilities cross-check skipped`);
  }
}

// ───────────────────────────────────────────────────────────── TUI ──

const REG = "crates/mcp-agent-mail-server/src/tui_screen_registry.rs";
const THEME_RS = "crates/mcp-agent-mail-server/src/tui_theme.rs";

const screenIds: string[] = [];
const allIdsItem = findItem([REG], "const", "ALL_SCREEN_IDS");
if (allIdsItem) for (const m of body(allIdsItem).matchAll(/MailScreenId::(\w+)/g)) screenIds.push(m[1]);
const jumpKeys = new Map<number, string>();
const jumpFn = findItem([REG], "fn", "jump_key_label_for_display_index");
if (jumpFn) for (const m of body(jumpFn).matchAll(/(\d+)\s*=>\s*Some\("([^"]+)"\)/g)) jumpKeys.set(Number(m[1]), m[2]);
const registryItem = findItem([REG], "const", "MAIL_SCREEN_REGISTRY");
const screenMeta = new Map<string, { title: string; short: string; category: string; description: string; line: number }>();
if (registryItem) {
  const t = read(REG);
  const m = masked(REG);
  const re = /MailScreenMeta\s*\{/g;
  re.lastIndex = registryItem.open;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(m)) && mm.index < registryItem.close) {
    const open = mm.index + mm[0].length - 1;
    const close = matchClose(m, open);
    const blk = t.slice(open, close);
    const str = (k: string) => {
      const f = new RegExp(`\\b${k}:\\s*`).exec(blk);
      return f ? (rustString(blk, f.index + f[0].length)?.value ?? "") : "";
    };
    const id = (/id:\s*MailScreenId::(\w+)/.exec(blk) ?? [])[1];
    if (id)
      screenMeta.set(id, {
        title: str("title"),
        short: str("short_label"),
        category: (/category:\s*ScreenCategory::(\w+)/.exec(blk) ?? [])[1] ?? "",
        description: str("description"),
        line: lineOf(REG, mm.index),
      });
  }
}
const SCREENS = screenIds.map((id, i) => {
  const meta = screenMeta.get(id);
  if (!meta) warn(`TUI screen ${id} has no MAIL_SCREEN_REGISTRY entry`);
  return {
    key: jumpKeys.get(i + 1) ?? "",
    id: snake(id),
    name: meta?.title ?? id,
    short: meta?.short ?? "",
    category: (meta?.category ?? "").toLowerCase(),
    summary: meta?.description ?? "",
    source: meta ? at(REG, meta.line) : at(REG, allIdsItem?.line ?? 0),
  };
});

// Named themes and their palettes.
const namedThemesItem = findItem([THEME_RS], "const", "NAMED_THEMES");
const NAMED: { id: string; name: string }[] = [];
if (namedThemesItem) for (const m of body(namedThemesItem).matchAll(/\(\s*"([^"]+)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*\)/g)) NAMED.push({ id: m[1], name: m[2] });
const namedStart = namedThemesItem?.line ?? 0;
const namedEnd = namedThemesItem ? lineOf(THEME_RS, namedThemesItem.close) : 0;

const ftuiVersion = (/name = "ftui-extras"\nversion = "([^"]+)"/.exec(tryRead("Cargo.lock") ?? "") ?? [])[1] ?? null;
let themeSrc: { text: string; label: string } | null = null;
if (ftuiVersion) {
  const tag = `v${ftuiVersion}`;
  if (existsSync(path.join(FTUI_REPO, ".git")) && git(["rev-parse", "--verify", "--quiet", `${tag}^{commit}`], { repo: FTUI_REPO, allowFail: true }).trim()) {
    const t = git(["show", `${tag}:crates/ftui-extras/src/theme.rs`], { repo: FTUI_REPO, allowFail: true });
    if (t) themeSrc = { text: t, label: `frankentui ${tag}:crates/ftui-extras/src/theme.rs` };
  }
  if (!themeSrc) {
    const reg = path.join(os.homedir(), ".cargo", "registry", "src");
    if (existsSync(reg)) {
      for (const d of readdirSync(reg).sort()) {
        const f = path.join(reg, d, `ftui-extras-${ftuiVersion}`, "src", "theme.rs");
        if (existsSync(f)) {
          themeSrc = { text: readFileSync(f, "utf8"), label: `crates.io ftui-extras-${ftuiVersion}/src/theme.rs` };
          break;
        }
      }
    }
  }
}
if (!themeSrc) warn("ftui-extras theme.rs not found (frankentui repo or cargo registry); themes are names only");

type Rgb = [number, number, number];
const hex = (c: Rgb) => `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
function relLum([r, g, b]: Rgb): number {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}
const ftuiPalettes = new Map<string, Record<string, Rgb>>(); // keyed by lowercased ThemeId display name
const themeLines = new Map<string, number>();
if (themeSrc) {
  const t = themeSrc.text;
  const m = maskRust(t);
  const idx = new Map<string, number>();
  const names = new Map<string, string>();
  const fnIndex = /pub const fn index\(self\)/.exec(m);
  const fnName = /pub const fn name\(self\)/.exec(m);
  if (fnIndex) {
    const o = m.indexOf("{", fnIndex.index);
    for (const x of t.slice(o, matchClose(m, o)).matchAll(/ThemeId::(\w+)\s*=>\s*(\d+)/g)) idx.set(x[1], Number(x[2]));
  }
  if (fnName) {
    const o = m.indexOf("{", fnName.index);
    for (const x of t.slice(o, matchClose(m, o)).matchAll(/ThemeId::(\w+)\s*=>\s*"([^"]+)"/g)) names.set(x[1], x[2]);
  }
  const themesDecl = /const THEMES:\s*\[ThemePalette;\s*\d+\]\s*=\s*\[/.exec(m);
  const blocks: { fields: Record<string, Rgb>; line: number }[] = [];
  if (themesDecl) {
    const open = themesDecl.index + themesDecl[0].length - 1;
    const close = matchClose(m, open);
    const re = /ThemePalette\s*\{/g;
    re.lastIndex = open;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(m)) && mm.index < close) {
      const bo = mm.index + mm[0].length - 1;
      const bc = matchClose(m, bo);
      const fields: Record<string, Rgb> = {};
      for (const f of t.slice(bo, bc).matchAll(/(\w+):\s*PackedRgba::rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)) fields[f[1]] = [Number(f[2]), Number(f[3]), Number(f[4])];
      blocks.push({ fields, line: t.slice(0, mm.index).split("\n").length });
    }
  }
  for (const [id, i] of idx) {
    const nm = names.get(id);
    if (nm && blocks[i]) {
      ftuiPalettes.set(nm.toLowerCase(), blocks[i].fields);
      themeLines.set(nm.toLowerCase(), blocks[i].line);
    }
  }
}
function frankensteinPalette(): Record<string, Rgb> | null {
  const fn = findItem([THEME_RS], "fn", "frankenstein");
  if (!fn) return null;
  const b = body(fn);
  const lets = new Map<string, Rgb>();
  for (const m of b.matchAll(/let (\w+) = PackedRgba::rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)) lets.set(m[1], [Number(m[2]), Number(m[3]), Number(m[4])]);
  const field = (k: string): Rgb | undefined => {
    const m = new RegExp(`\\b${k}:\\s*(?:PackedRgba::rgb\\((\\d+),\\s*(\\d+),\\s*(\\d+)\\)|(\\w+))`).exec(b);
    if (!m) return undefined;
    return m[4] ? lets.get(m[4]) : [Number(m[1]), Number(m[2]), Number(m[3])];
  };
  const out: Record<string, Rgb> = {};
  const map: Record<string, string> = {
    bg_base: "panel_bg",
    bg_surface: "tab_active_bg",
    fg_primary: "text_primary",
    fg_muted: "text_muted",
    accent_primary: "status_accent",
    accent_success: "toast_success",
    accent_warning: "toast_warning",
    accent_error: "toast_error",
    accent_info: "toast_info",
  };
  for (const [k, v] of Object.entries(map)) {
    const c = field(v);
    if (c) out[k] = c;
  }
  return out;
}
const COLOR_KEYS: [string, string][] = [
  ["bg", "bg_base"],
  ["surface", "bg_surface"],
  ["fg", "fg_primary"],
  ["muted", "fg_muted"],
  ["accent", "accent_primary"],
  ["accent2", "accent_secondary"],
  ["success", "accent_success"],
  ["warning", "accent_warning"],
  ["error", "accent_error"],
  ["info", "accent_info"],
];
const THEMES = NAMED.map((nt) => {
  let pal: Record<string, Rgb> | null = null;
  let source = at(THEME_RS, namedStart, namedEnd);
  if (nt.id === "frankenstein") {
    pal = frankensteinPalette();
    const fn = findItem([THEME_RS], "fn", "frankenstein");
    if (fn) source = at(THEME_RS, fn.line);
  } else if (themeSrc) {
    pal = ftuiPalettes.get(nt.name.toLowerCase()) ?? null;
    if (pal) source = `${themeSrc.label}:${themeLines.get(nt.name.toLowerCase())}`;
    else warn(`theme ${nt.id} (${nt.name}) has no ftui palette by display name`);
  }
  const colors: Record<string, string> = {};
  if (pal) for (const [k, f] of COLOR_KEYS) if (pal[f]) colors[k] = hex(pal[f]);
  return {
    id: nt.id,
    name: nt.name,
    ...(Object.keys(colors).length ? { colors, light: pal?.bg_base ? relLum(pal.bg_base) >= 0.45 : false } : {}),
    source,
  };
});

// ────────────────────────────────────────────────────────── doctor ──

const FIXERS = "crates/mcp-agent-mail-cli/src/doctor/fixers/mod.rs";
/** Casing for words in titles derived from failure-mode ids. */
const TITLE_WORDS: Record<string, string> = {
  db: "DB",
  wal: "WAL",
  shm: "SHM",
  fts: "FTS",
  pid: "PID",
  json: "JSON",
  http: "HTTP",
  url: "URL",
  jwt: "JWT",
  toctou: "TOCTOU",
  gc: "GC",
  sqlite: "SQLite",
  git: "Git",
  ids: "IDs",
  mcp: "MCP",
  python: "Python",
  env: ".env",
  bak: ".bak",
  head: "HEAD",
};
const registryFn = findItem([FIXERS], "fn", "registry");
const MODES: { id: string; subsystem: string; title: string; autoFixable: boolean; severity: string; op: string; description: string; source: string }[] = [];
if (registryFn) {
  const t = read(FIXERS);
  const m = masked(FIXERS);
  const re = /FixerSpec\s*\{/g;
  re.lastIndex = registryFn.open;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(m)) && mm.index < registryFn.close) {
    const open = mm.index + mm[0].length - 1;
    const close = matchClose(m, open);
    const blk = t.slice(open, close);
    const str = (k: string) => {
      const f = new RegExp(`\\b${k}:\\s*`).exec(blk);
      return f ? (rustString(blk, f.index + f[0].length)?.value ?? null) : null;
    };
    let id = str("id");
    if (id === null) {
      const mod = (/\bid:\s*(\w+)::FM_ID/.exec(blk) ?? [])[1];
      const f = [`crates/mcp-agent-mail-cli/src/doctor/fixers/${mod}.rs`, `crates/mcp-agent-mail-cli/src/doctor/fixers/${mod}/mod.rs`].find((x) => tryRead(x) !== null);
      id = f ? ((/pub const FM_ID: &str = "([^"]+)"/.exec(read(f)) ?? [])[1] ?? null) : null;
      if (!id) warn(`doctor fixer ${mod} FM_ID not resolved`);
    }
    const subsystem = str("subsystem") ?? "";
    const rest = (id ?? "").replace(/^fm-/, "");
    let short = rest;
    for (const form of [subsystem, subsystem.replace(/_/g, "-")]) if (form && short.startsWith(`${form}-`)) short = short.slice(form.length + 1);
    const words = short
      .replace(/[-_]+/g, " ")
      .trim()
      .split(" ")
      .map((w) => TITLE_WORDS[w] ?? w)
      .join(" ");
    MODES.push({
      id: id ?? "",
      subsystem,
      title: words.startsWith("am ") ? words : words.charAt(0).toUpperCase() + words.slice(1),
      autoFixable: /\bauto_fixable:\s*true\b/.test(blk),
      severity: str("severity") ?? "",
      op: str("op_pattern") ?? "",
      description: str("one_line_description") ?? "",
      source: at(FIXERS, lineOf(FIXERS, mm.index)),
    });
  }
}
const registryEnd = registryFn ? lineOf(FIXERS, registryFn.close) : 0;
const SUBSYSTEMS = [...new Set(MODES.map((x) => x.subsystem))]
  .map((s) => ({ id: s, modes: MODES.filter((x) => x.subsystem === s).length, autoFixable: MODES.filter((x) => x.subsystem === s && x.autoFixable).length }))
  .sort((a, b) => b.modes - a.modes || a.id.localeCompare(b.id));

// ───────────────────────────────────────────────────────── clients ──

const SETUP = "crates/mcp-agent-mail-core/src/setup.rs";
const allConst = (() => {
  const t = read(SETUP);
  const i = t.indexOf("pub const ALL: &[Self] = &[");
  if (i < 0) return { ids: [] as string[], line: 0 };
  const end = t.indexOf("];", i);
  return { ids: [...t.slice(i, end).matchAll(/Self::(\w+)/g)].map((x) => x[1]), line: lineOf(SETUP, i) };
})();
function matchArms(fnName: string): Map<string, string> {
  const fn = findItem([SETUP], "fn", fnName);
  const res = new Map<string, string>();
  if (!fn) return res;
  for (const m of body(fn).matchAll(/Self::(\w+)\s*=>\s*"([^"]*)"/g)) res.set(m[1], m[2]);
  return res;
}
const displayNames = matchArms("display_name");
const slugs = matchArms("slug");
interface ClientFile {
  path: string;
  scope: "user" | "project";
  description: string;
}
function resolvePathExpr(expr: string): string | null {
  const e = expr.trim();
  const joins = (s: string) => [...s.matchAll(/\.join\("([^"]+)"\)/g)].map((x) => x[1]).join("/");
  if (/^home(\.join\("[^"]+"\))+$/.test(e)) return `~/${joins(e)}`;
  if (/^pdir(\.join\("[^"]+"\))+$/.test(e)) return joins(e);
  if (/^claude_json(\.clone\(\))?$/.test(e)) {
    const fn = findItem([SETUP], "fn", "claude_user_base");
    const m = fn ? /home\.join\("([^"]+)"\)/.exec(body(fn)) : null;
    return m ? `~/${m[1]}` : null;
  }
  if (e === "file_path") {
    const fn = findItem([SETUP], "fn", "omp_active_user_config_path");
    const m = fn ? /require_absolute_omp_home_dir[\s\S]*?((?:\.join\("[^"]+"\)\s*)+)/.exec(body(fn)) : null;
    return m ? `~/${joins(m[1])}` : null;
  }
  return null;
}
function collectFiles(text: string, seen: Set<string>): ClientFile[] {
  const out: ClientFile[] = [];
  const m = maskRust(text);
  const re = /project_local_action\(|ConfigAction\s*\{|self\.(\w+)\(/g;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(m))) {
    if (mm[0].startsWith("project_local_action")) {
      const open = mm.index + mm[0].length - 1;
      const close = matchClose(m, open);
      const strs: string[] = [];
      let k = open;
      while (k < close) {
        if (m[k] === '"') {
          const s = rustString(text, k);
          if (!s) break;
          strs.push(s.value);
          k = s.end;
        } else k++;
      }
      if (strs.length >= 2) out.push({ path: strs[0], scope: "project", description: strs[strs.length - 1] });
      re.lastIndex = close;
    } else if (mm[0].startsWith("ConfigAction")) {
      const open = mm.index + mm[0].length - 1;
      const close = matchClose(m, open);
      const blk = text.slice(open + 1, close);
      const bm = maskRust(blk);
      const fp = /\bfile_path(?:\s*:\s*([^,]+))?,/.exec(bm);
      const expr = fp ? (fp[1] ? blk.slice(fp.index, fp.index + fp[0].length).replace(/^file_path\s*:\s*/, "").replace(/,$/, "") : "file_path") : "";
      const dm = /\bdescription:\s*/.exec(bm);
      const desc = dm ? (rustString(blk, dm.index + dm[0].length)?.value ?? "") : "";
      const p = resolvePathExpr(expr);
      if (!p) warn(`setup.rs: unresolved config path expression "${expr}"`);
      out.push({ path: p ?? expr, scope: p?.startsWith("~/") ? "user" : "project", description: desc });
      re.lastIndex = close;
    } else {
      const helper = mm[1];
      if (seen.has(helper) || ["slug", "display_name"].includes(helper)) continue;
      const fn = findItem([SETUP], "fn", helper);
      if (fn && /ConfigAction|project_local_action/.test(body(fn))) out.push(...collectFiles(body(fn), new Set([...seen, helper])));
    }
  }
  return out;
}
const CLIENTS = (() => {
  const fn = findItem([SETUP], "fn", "config_actions");
  if (!fn) return [];
  const t = body(fn);
  const m = maskRust(t);
  const matchAt = m.indexOf("match self {");
  const arms: { id: string; start: number }[] = [];
  const armRe = /\n(\s*)Self::(\w+)\s*=>/g;
  armRe.lastIndex = matchAt;
  let indent: string | null = null;
  let mm: RegExpExecArray | null;
  while ((mm = armRe.exec(m))) {
    if (indent === null) indent = mm[1];
    if (mm[1] === indent) arms.push({ id: mm[2], start: mm.index });
  }
  const end = matchClose(m, m.indexOf("{", matchAt));
  return allConst.ids.map((id) => {
    const i = arms.findIndex((a) => a.id === id);
    const text = i >= 0 ? t.slice(arms[i].start, i + 1 < arms.length ? arms[i + 1].start : end) : "";
    const files: ClientFile[] = [];
    for (const f of collectFiles(text, new Set(["config_actions"]))) if (!files.some((x) => x.path === f.path && x.description === f.description)) files.push(f);
    if (!files.length) warn(`setup platform ${id}: no config files found`);
    return {
      id: slugs.get(id) ?? id.toLowerCase(),
      name: displayNames.get(id) ?? id,
      config: files[0]?.path ?? "",
      files,
      source: at(SETUP, i >= 0 ? lineOf(SETUP, fn.open + 1 + arms[i].start + 1) : allConst.line),
    };
  });
})();

// ───────────────────────────────────────────────────── small counts ──

const FLAGS = "crates/mcp-agent-mail-core/src/flags.rs";
const flagItem = findItem([FLAGS], "const", "FLAG_REGISTRY");
const flagCount = flagItem ? (body(flagItem).match(/\bFlagDefinition\s*\{/g) ?? []).length : 0;

const README = "README.md";
const routesHead = findLine(README, /^### Routes\s*$/);
let routesFirst = 0;
let routesLast = 0;
if (routesHead) {
  const ls = fileLines(README);
  for (let i = routesHead; i < ls.length; i++) {
    const l = ls[i];
    if (/^\|\s*`/.test(l)) {
      if (!routesFirst) routesFirst = i + 1;
      routesLast = i + 1;
    } else if (routesFirst && !l.startsWith("|")) break;
  }
}
const webRoutes = routesFirst ? routesLast - routesFirst + 1 : 0;

const e2eSuites = tracked().filter((f) => /^tests\/e2e\/test_[^/]*\.sh$/.test(f));
const fuzzTargets = tracked().filter((f) => /^crates\/[^/]+\/fuzz\/fuzz_targets\/[^/]+\.rs$/.test(f));
const workflows = tracked().filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f));
const commitCount = Number(git(["rev-list", "--count", HEAD]).trim());

const BEADS = ".beads/issues.jsonl";
const beads: J[] = (tryRead(BEADS) ?? "")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l));
const beadsClosed = beads.filter((b) => b.status === "closed").length;
const beadsTombstoned = beads.filter((b) => b.status === "tombstone").length;
const releases2026 = TAGS.filter((t) => t.day.startsWith("2026-")).length;

// ──────────────────────────────────────────────────────────── perf ──

const RS = "docs/evidence/release_smoke";
function jsonKeyLine(f: string, key: string, nth = 1, from = 1): number {
  return findLine(f, new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s*:`), from, nth);
}
function describe(sha: string): string {
  return git(["describe", "--tags", "--match", "v[0-9]*", sha], { allowFail: true }).trim();
}
const isoDay = (s: string) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s.slice(0, 10));
const fileDay = (f: string) => (/(\d{4}-\d{2}-\d{2})/.exec(path.basename(f)) ?? [])[1] ?? "";

interface Arm {
  label: string;
  release: string;
}
function buildArm(label: string): Arm {
  const m = /^main@([0-9a-f]{7,40})$/.exec(label);
  if (!m) return { label, release: label };
  const d = describe(m[1]);
  return { label: d ? `main@${m[1]} (${d.replace(/-g[0-9a-f]+$/, "").replace(/-(\d+)$/, " + $1 commits")})` : label, release: label };
}
/** Paired release-smoke A/B runs: arm role → label. */
const PAIRS: { file: string; arms: Record<string, string> }[] = [
  { file: `${RS}/2026-10-05_35bd0a17-release_vs_v0.3.36.json`, arms: { candidate: "main@35bd0a17", control: "v0.3.36" } },
  { file: `${RS}/2026-10-08_v0.3.38-171713fa_vs_v0.3.37.json`, arms: { candidate: "v0.3.38", control: "v0.3.37" } },
  { file: `${RS}/2026-10-26_main-62740a64_vs_v0.3.39_O1.json`, arms: { candidate: "main@62740a64", control: "v0.3.39" } },
  { file: `${RS}/2026-10-26_v0.3.39_vs_main-62740a64_O2.json`, arms: { candidate: "v0.3.39", control: "main@62740a64" } },
];
function pairArms(): { file: string; date: string; idx: number; role: string; arm: Arm; data: J; binaryVersion: string }[] {
  const out: { file: string; date: string; idx: number; role: string; arm: Arm; data: J; binaryVersion: string }[] = [];
  for (const p of PAIRS) {
    const j = tryJson(p.file);
    if (!j) continue;
    (j.arms ?? []).forEach((a: J, idx: number) => {
      const label = p.arms[a.arm];
      if (!label) return;
      const arm = buildArm(label);
      const bv = String(a.binary_version ?? "").replace(/^am\s+/, "");
      if (/^v\d/.test(label) && bv && `v${bv}` !== label) warn(`${p.file}: arm ${a.arm} reports ${bv}, labelled ${label}`);
      out.push({ file: p.file, date: String(j.started_at ?? fileDay(p.file)).slice(0, 10), idx, role: a.arm, arm, data: a, binaryVersion: bv });
    });
  }
  return out;
}
const ARMS = pairArms();

function perfArchiveWrite() {
  const f = "tests/artifacts/perf/fix_delta.json";
  const j = tryJson(f);
  if (!j) return null;
  const rows = (j.deltas ?? []).map((d: J) => {
    const remeasured = !(d.pre_p50_us === d.post_p50_us && d.pre_p95_us === d.post_p95_us && d.pre_p99_us === d.post_p99_us);
    return {
      point: d.point,
      pre: { p50: d.pre_p50_us, p95: d.pre_p95_us, p99: d.pre_p99_us },
      post: { p50: d.post_p50_us, p95: d.post_p95_us, p99: d.post_p99_us },
      improvementPct: { p50: d.percent_improvement_p50_us, p95: d.percent_improvement_p95_us, p99: d.percent_improvement_p99_us },
      remeasured,
      display: `p95 ${dispUs(d.pre_p95_us)} → ${dispUs(d.post_p95_us)}`,
      source: at(f, findLine(f, new RegExp(`"point":\\s*"${d.point}"`))),
    };
  });
  return {
    title: "Archive write path before and after the batch-write fix",
    date: isoDay(String(j.post_meta?.date ?? "")),
    unit: "µs",
    context: {
      bead: j.bead_id,
      profile: j.post_meta?.profile,
      cpu: j.post_meta?.cpu_model,
      preBaseline: j.pre_baseline,
      postBaseline: j.post_baseline,
    },
    rows,
    note: rows.some((r: J) => !r.remeasured)
      ? "Rows with remeasured=false carry the same artifact in both phases and are not a before/after measurement."
      : undefined,
    source: f,
  };
}

function perfArchiveBaseline() {
  const f = "benches/archive_perf_baseline.json";
  const j = tryJson(f);
  if (!j) return null;
  const rows = Object.entries(j.scenarios ?? {}).map(([k, v]: [string, J]) => ({
    scenario: k,
    batchSize: v.batch_size,
    p50: v.baseline_p50_us,
    p95: v.baseline_p95_us,
    p99: v.baseline_p99_us,
    budgetP95: v.budget_p95_us,
    budgetP99: v.budget_p99_us,
    display: `p95 ${dispUs(v.baseline_p95_us)} (budget ${dispUs(v.budget_p95_us)})`,
    source: at(f, jsonKeyLine(f, k)),
  }));
  return {
    title: "Warm CI-gate archive write baseline",
    date: String(j.source?.captured_at ?? ""),
    unit: "µs",
    context: { bead: j.bead_id, runner: j.source?.runner_class, commit: j.source?.source_commit, tolerancePct: j.tolerance_pct },
    rows,
    source: f,
  };
}

function perfColdStart() {
  const f = "benches/archive_perf_baseline.json";
  const j = tryJson(f);
  if (!j?.extended) return null;
  const s = j.extended.startup ?? {};
  const mem = j.extended.memory ?? {};
  return {
    title: "Server cold start and peak RSS",
    date: String(j.source?.captured_at ?? ""),
    startup: {
      p95Ms: s.baseline_p95_ms,
      allowedP95Ms: s.allowed_p95_ms,
      budgetP95Ms: s.budget_p95_ms,
      samples: s.sample_count,
      probe: s.probe,
      display: `${s.baseline_p95_ms} ms p95`,
      source: at(f, jsonKeyLine(f, "baseline_p95_ms")),
    },
    peakRss: {
      kb: mem.baseline_peak_rss_kb,
      allowedKb: mem.allowed_peak_rss_kb,
      budgetKb: mem.budget_peak_rss_kb,
      probe: mem.probe,
      display: `${sig3(mem.baseline_peak_rss_kb / 1024)} MiB`,
      source: at(f, jsonKeyLine(f, "baseline_peak_rss_kb")),
    },
  };
}

function perfCanonicalId() {
  const f = `${RS}/2026-09-27_canonical-id-cache-ab_e814927f_vs_c6fd0541.json`;
  const j = tryJson(f);
  if (!j) return null;
  const trickle = (j.trickle_60_sequential_sends ?? []).map((r: J) => ({
    arm: r.arm,
    round: r.round,
    archiveP50Ms: r.archive_lat_p50_ms,
    archiveP95Ms: r.archive_lat_p95_ms,
    cpuMsPerSend: r.cpu_ms_per_send,
    converged: r.converged,
  }));
  const p50 = (arm: string) => median(trickle.filter((r: J) => r.arm === arm).map((r: J) => r.archiveP50Ms));
  const cpu = (arm: string) => median(trickle.filter((r: J) => r.arm === arm).map((r: J) => r.cpuMsPerSend));
  const storm = (arm: string) => median((j.storm_16x30 ?? []).filter((r: J) => r.arm === arm).map((r: J) => r.p50_s));
  const c = round(p50("control"), 3);
  const k = round(p50("candidate"), 3);
  return {
    title: "Canonical-ID cache A/B, 60 sequential sends",
    date: fileDay(f),
    unit: "ms",
    context: { bead: j.bead, control: j.control?.code, candidate: j.candidate?.code, host: j.host, seed: j.seed },
    rounds: trickle,
    summary: {
      controlMedianP50Ms: c,
      candidateMedianP50Ms: k,
      controlMedianCpuMsPerSend: round(cpu("control"), 3),
      candidateMedianCpuMsPerSend: round(cpu("candidate"), 3),
      speedup: round(c / k, 2),
      computed: "medians across rounds, computed by record-facts",
      display: `archive p50 ${dispMs(c)} → ${dispMs(k)}`,
    },
    stormMedianP50S: { control: round(storm("control"), 4), candidate: round(storm("candidate"), 4) },
    note: "The same file's 16x30 storm shows no p50 gain (stormMedianP50S); cite the sequential-send result only.",
    source: at(f, jsonKeyLine(f, "trickle_60_sequential_sends")),
  };
}

function perfCrash() {
  const runs: J[] = [];
  const f38 = `${RS}/2026-10-08_v0.3.38-171713fa_swarm60-sigkill.json`;
  const j38 = tryJson(f38);
  if (j38) {
    runs.push({
      label: "v0.3.38",
      release: "v0.3.38",
      date: fileDay(f38),
      agents: j38.agents,
      ackedSends: j38.acked_sends,
      lostAfterRestart: j38.acked_missing_after_restart,
      integrityOk: JSON.stringify(j38.integrity_check) === JSON.stringify([["ok"]]),
      restartS: j38.restart_secs,
      display: `${grp(j38.acked_sends)} acknowledged sends, ${j38.acked_missing_after_restart} lost`,
      source: at(f38, jsonKeyLine(f38, "acked_missing_after_restart")),
    });
  }
  for (const a of ARMS) {
    const sw = a.data.phases?.swarm;
    if (!sw) continue;
    const chk = (sw.checks ?? []).find((c: J) => /acknowledged swarm sends survive SIGKILL/.test(c.name));
    const integ = (sw.checks ?? []).find((c: J) => /integrity_check/.test(c.name));
    if (!chk) continue;
    const lost = /lost=\[(.*)\]/.exec(String(chk.detail ?? ""));
    const lostCount = lost ? (lost[1].trim() ? lost[1].split(",").length : 0) : null;
    runs.push({
      label: a.arm.label,
      release: a.arm.release,
      date: a.date,
      agents: sw.agents,
      ackedSends: sw.acked_sends,
      lostAfterRestart: chk.ok ? lostCount : null,
      integrityOk: !!integ?.ok,
      restartS: sw.restart_s,
      swarmVerdict: sw.verdict,
      display: `${grp(sw.acked_sends)} acknowledged sends, ${lostCount ?? "?"} lost`,
      source: at(a.file, findLine(a.file, chk.name)),
    });
  }
  return {
    title: "Acknowledged sends survive SIGKILL mid-swarm",
    unit: "messages",
    runs,
    note:
      "60 agents; the server is SIGKILLed mid-run and restarted. Integrity is a full PRAGMA integrity_check by C SQLite with the server stopped. " +
      "The swarm phases' overall verdicts are FAIL on the latency budget (see swarmReservations); durability is the passing check.",
  };
}

function perfSoak() {
  const rows = ARMS.filter((a) => a.data.phases?.soak?.fetch_inbox_p99_s != null).map((a) => {
    const s = a.data.phases.soak;
    const nth = ARMS.filter((x) => x.file === a.file && x.idx < a.idx && x.data.phases?.soak?.fetch_inbox_p99_s != null).length + 1;
    return {
      label: a.arm.label,
      release: a.arm.release,
      date: a.date,
      pair: path.basename(a.file),
      p99S: s.fetch_inbox_p99_s,
      samples: s.fetch_inbox_samples,
      sends: s.counts?.send,
      reads: s.counts?.read,
      verdict: s.verdict,
      display: dispS(s.fetch_inbox_p99_s),
      source: at(a.file, jsonKeyLine(a.file, "fetch_inbox_p99_s", nth)),
    };
  });
  return {
    title: "fetch_inbox p99 under a 300 s write soak, paired release runs",
    unit: "s",
    budgetS: 2.0,
    rows,
    note:
      "Each pair ran back to back on one host. The loop is closed: a faster server sends more mail in the same 300 s, which raises read cost " +
      "(docs/evidence/release_smoke/2026-10-13_kp1in40-v0339-vs-v0338.json interpretation[0]). Compare arms within a pair, not across dates.",
  };
}

function perfStorm() {
  const rows = ARMS.filter((a) => a.data.phases?.storm?.p99_s != null).map((a) => {
    const s = a.data.phases.storm;
    const nth = ARMS.filter((x) => x.file === a.file && x.idx < a.idx && x.data.phases?.storm).length + 1;
    const anchor = findLine(a.file, /"storm":\s*\{/, 1, nth);
    return {
      label: a.arm.label,
      release: a.arm.release,
      date: a.date,
      pair: path.basename(a.file),
      p50S: s.p50_s,
      p99S: s.p99_s,
      offered: s.offered,
      errors: Array.isArray(s.errors) ? s.errors.length : s.errors,
      verdict: s.verdict,
      display: `p99 ${dispS(s.p99_s)}`,
      source: at(a.file, jsonKeyLine(a.file, "p99_s", 1, anchor)),
    };
  });
  return {
    title: "Send storm latency (240 concurrent sends), paired release runs",
    unit: "s",
    rows,
    note: "Only the v0.3.36 pair shows a large change; later pairs are within run-to-run noise. Do not chart storm p99 as a steady trend.",
  };
}

function perfQueryPath() {
  const f = "docs/evidence/gh354-query-path/results.json";
  const j = tryJson(f);
  if (!j) return null;
  const row = (key: string, label: string) => {
    const r = j[key];
    if (!r) return null;
    const anchor = findLine(f, new RegExp(`^  "${key}":`));
    return {
      query: label,
      legacyCpuMs: r.legacy?.median_cpu_ms,
      candidateCpuMs: r.candidate?.median_cpu_ms,
      legacyWallMs: r.legacy?.median_wall_ms,
      candidateWallMs: r.candidate?.median_wall_ms,
      ratio: round(r.median_cpu_ratio_legacy_over_candidate, 2),
      display: `${dispMs(r.legacy?.median_cpu_ms)} → ${dispMs(r.candidate?.median_cpu_ms)} CPU (${round(r.median_cpu_ratio_legacy_over_candidate, 2)}×)`,
      source: at(f, jsonKeyLine(f, "median_cpu_ratio_legacy_over_candidate", 1, anchor)),
    };
  };
  return {
    title: "Source-query CPU per lookup, legacy vs narrowed projection (GH#354)",
    date: String(j.measured_date ?? ""),
    unit: "ms",
    engine: j.engine?.version,
    rows: [row("reservation", "reservation lookup"), row("message", "message lookup")].filter(Boolean),
    note: "Measured with the FrankenSQLite CLI on a synthetic mailbox: lower cost per lookup, not fewer lookups in the running server.",
    source: f,
  };
}

/** Parse a markdown table that starts after the line matching `head`. */
function mdTable(f: string, head: RegExp | string, from = 1): { cells: string[]; line: number }[] {
  const h = findLine(f, head, from);
  if (!h) return [];
  const ls = fileLines(f);
  const rows: { cells: string[]; line: number }[] = [];
  let started = false;
  // When `head` matches the table's header row itself, start there; otherwise start below the heading.
  for (let i = ls[h - 1].trim().startsWith("|") ? h - 1 : h; i < ls.length; i++) {
    const l = ls[i].trim();
    if (l.startsWith("|")) {
      started = true;
      const cells = l.slice(1, l.endsWith("|") ? -1 : undefined).split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      rows.push({ cells, line: i + 1 });
    } else if (started) break;
    else if (l && !l.startsWith("|") && i > h + 3) break;
  }
  return rows.slice(1); // drop the header row
}
function parseQty(s: string): { value: number; unit: string; approx: boolean } | null {
  const m = /(~)?\s*([\d.,]+)\s*(µs|us|ms|s)\b/.exec(s.replace(/\*/g, ""));
  if (!m) return null;
  return { value: Number(m[2].replace(/,/g, "")), unit: m[3] === "us" ? "µs" : m[3], approx: !!m[1] };
}
const toUs = (q: { value: number; unit: string }) => (q.unit === "s" ? q.value * 1e6 : q.unit === "ms" ? q.value * 1e3 : q.value);

const BUDGETS = "benches/BUDGETS.md";
function perfToolMedians() {
  const head = /^### MCP Tool Handler Baselines/;
  const hl = findLine(BUDGETS, head);
  if (!hl) return null;
  const date = (/(\d{4}-\d{2}-\d{2})/.exec(fileLines(BUDGETS)[hl - 1]) ?? [])[1] ?? "";
  const rows = mdTable(BUDGETS, head).map((r) => {
    const q = parseQty(r.cells[1]);
    return {
      tool: r.cells[0].replace(/`/g, ""),
      median: r.cells[1],
      medianUs: q ? round(toUs(q), 3) : null,
      throughput: r.cells[2],
      change: r.cells[3].replace(/\*/g, ""),
      note: r.cells[4]?.replace(/\*/g, "") ?? "",
      source: at(BUDGETS, r.line),
    };
  });
  return {
    title: "MCP tool handler medians (Criterion)",
    date,
    unit: "µs",
    rows,
    note: "February 2026 baseline, before Search V3: the search_messages row measured the retired FTS5 path. Treat as historical.",
    source: at(BUDGETS, hl),
  };
}
function perfTuiRender() {
  const sec = findLine(BUDGETS, /^## TUI V2 Performance Budgets/);
  if (!sec) return null;
  const dateLine = fileLines(BUDGETS).slice(sec, sec + 4).join(" ");
  const date = (/(\d{4}-\d{2}-\d{2})/.exec(dateLine) ?? [])[1] ?? "";
  const mk = (r: { cells: string[]; line: number }) => {
    const p50 = parseQty(r.cells[1]);
    const p95 = parseQty(r.cells[2]);
    const budget = parseQty(r.cells[3]);
    return {
      surface: r.cells[0].replace(/`/g, ""),
      p50Us: p50 ? toUs(p50) : null,
      p95Us: p95 ? toUs(p95) : null,
      budgetP95Us: budget ? toUs(budget) : null,
      approx: !!(p50?.approx || p95?.approx),
      display: p95 ? `p95 ~${dispUs(toUs(p95))}` : r.cells[2],
      source: at(BUDGETS, r.line),
    };
  };
  return {
    title: "TUI render time, headless 120×40",
    date,
    unit: "µs",
    fullApp: mdTable(BUDGETS, /^### Full App Render \+ Tick Cycle/, sec).map(mk),
    perScreen: mdTable(BUDGETS, /^### Per-Screen Render/, sec).map(mk),
    note: "Headless ftui-harness frames with no terminal I/O, measured when the TUI had 13 screens.",
    source: at(BUDGETS, sec),
  };
}
function perfSearchLexical() {
  const sec = findLine(BUDGETS, /^## Search V3 frankensearch lexical-tier budgets/);
  if (!sec) return null;
  const baseLine = findLine(BUDGETS, /^Baseline \(\d{4}-\d{2}-\d{2}\)/, sec);
  const date = (/(\d{4}-\d{2}-\d{2})/.exec(fileLines(BUDGETS)[baseLine - 1] ?? "") ?? [])[1] ?? "";
  const rows = mdTable(BUDGETS, /^\| Scenario \| Messages/, sec - 1)
    .map((r) => {
      const q = (i: number) => parseQty(r.cells[i]);
      const p50 = q(2);
      const p95 = q(3);
      const p99 = q(4);
      const b95 = q(5);
      return {
        scenario: r.cells[0],
        messages: Number(r.cells[1].replace(/,/g, "")),
        p50Us: p50 ? toUs(p50) : null,
        p95Us: p95 ? toUs(p95) : null,
        p99Us: p99 ? toUs(p99) : null,
        budgetP95Us: b95 ? toUs(b95) : null,
        approx: true,
        display: p95 ? `p95 ~${dispUs(toUs(p95))}` : "",
        source: at(BUDGETS, r.line),
      };
    })
    .filter((r) => r.messages > 0);
  const tl = findLine(BUDGETS, /^Index build throughput \(baseline\)/, sec);
  const throughput = tl ? [...fileLines(BUDGETS)[tl - 1].matchAll(/([\d.]+)K docs\/sec \(([\d.]+)K\)/g)].map((m) => ({ corpus: Number(m[2]) * 1000, docsPerSec: Number(m[1]) * 1000 })) : [];
  return {
    title: "Search V3 lexical tier latency by corpus size",
    date,
    unit: "µs",
    rows,
    indexBuild: { rows: throughput, source: tl ? at(BUDGETS, tl) : "" },
    note: "Bench harness: TantivyBridge::search() for one fixed query, limit 20 (crates/mcp-agent-mail-db/benches/search_v3_bench.rs). Its summary.json artifacts are not checked in; BUDGETS.md is the recorded source.",
    source: at(BUDGETS, sec),
  };
}

function perfSwarmReservations() {
  const runs: J[] = [];
  const fFail = `${RS}/2026-10-08_v0.3.38-171713fa_swarm-phase_FAIL.json`;
  const jFail = tryJson(fFail);
  const frpRow = (label: string, release: string, date: string, sw: J, f: string, anchorLine: number) => {
    const t = sw?.tools?.file_reservation_paths;
    if (!t) return;
    runs.push({
      session: path.basename(f).replace(/\.json$/, ""),
      label,
      release,
      date,
      p50S: t.p50_s,
      p99S: t.p99_s,
      calls: t.n,
      p50AtTimeout: t.p50_s >= 30,
      p99AtTimeout: t.p99_s >= 30,
      ackedSends: sw.acked_sends,
      display: `p50 ${dispS(t.p50_s)}, p99 ${dispS(t.p99_s)}`,
      source: at(f, findLine(f, /"file_reservation_paths":\s*\{/, anchorLine)),
    });
  };
  if (jFail) {
    (jFail.arms ?? []).forEach((a: J, i: number) => {
      const v = String(a.binary_version ?? "").replace(/^am\s+/, "");
      frpRow(`v${v}`, `v${v}`, String(jFail.started_at ?? fileDay(fFail)).slice(0, 10), a.phases?.swarm, fFail, findLine(fFail, /"swarm":\s*\{/, 1, i + 1));
    });
  }
  const fIdle = `${RS}/2026-10-13_a4ec56bc-release_vs_v0.3.38_swarm-only_idle-host.json`;
  const jIdle = tryJson(fIdle);
  if (jIdle) {
    (jIdle.runs ?? []).forEach((r: J, i: number) => {
      const v = String(r.result?.binary_version ?? "").replace(/^am\s+/, "");
      frpRow(`v${v}`, `v${v}`, String(r.started_at ?? fileDay(fIdle)).slice(0, 10), r.result?.phases?.swarm, fIdle, findLine(fIdle, /"swarm":\s*\{/, 1, i + 1));
    });
  }
  for (const a of ARMS) {
    if (!a.data.phases?.swarm) continue;
    const nth = ARMS.filter((x) => x.file === a.file && x.idx < a.idx && x.data.phases?.swarm).length + 1;
    frpRow(a.arm.label, a.arm.release, a.date, a.data.phases.swarm, a.file, findLine(a.file, /"swarm":\s*\{/, 1, nth));
  }
  // Group by session (one evidence file = one host and day) so releases are only compared within a pairing.
  const sessionIds = [...new Set(runs.map((r) => r.session))];
  const sessions = sessionIds.map((sid) => {
    const rs = runs.filter((r) => r.session === sid);
    const releases = [...new Set(rs.map((r) => r.release))].map((rel) => {
      const xs = rs.filter((r) => r.release === rel);
      const p50 = median(xs.map((r) => r.p50S));
      return {
        release: rel,
        label: xs[0].label,
        runs: xs.length,
        medianP50S: round(p50, 3),
        medianP99S: round(median(xs.map((r) => r.p99S)), 3),
        display: `p50 ${dispS(p50)}`,
      };
    });
    return {
      session: sid,
      date: rs[0].date,
      paired: releases.length > 1,
      releases,
      computed: "medians across the runs in this session, computed by record-facts",
    };
  });
  return {
    title: "file_reservation_paths latency with 60 agents (480 s swarm)",
    unit: "s",
    budgetP99S: 5.0,
    timeoutS: 30,
    runs,
    sessions,
    note:
      "Every run misses the 5 s p99 budget. Values at 30 s (p50AtTimeout, p99AtTimeout) are the request timeout, not a measured latency. " +
      "The v0.3.38 → v0.3.39 comparison is paired on one idle host (2026-10-13); the 2026-10-26 runs pair v0.3.39 with main on another day.",
  };
}

const PERF = {
  archiveWrite: perfArchiveWrite(),
  archiveBaseline: perfArchiveBaseline(),
  coldStart: perfColdStart(),
  canonicalIdCache: perfCanonicalId(),
  crashDurability: perfCrash(),
  soakFetchInbox: perfSoak(),
  storm: perfStorm(),
  queryPath: perfQueryPath(),
  toolMedians: perfToolMedians(),
  tuiRender: perfTuiRender(),
  searchLexical: perfSearchLexical(),
  swarmReservations: perfSwarmReservations(),
  excluded: [
    {
      topic: "idle CPU",
      reason: "No packaged before/after exists, and a v0.3.41 readiness run measured 0.776 cores against a 0.25-core threshold.",
      source: "docs/IDLE_CPU_REGRESSION.md; docs/GH407_READINESS_QUALIFICATION.md",
    },
    {
      topic: "README 10-test Rust-vs-Python stress gauntlet",
      reason: "Its values appear in no checked-in artifact other than the README; the stress tests assert looser thresholds.",
      source: "README.md (Rust vs. Python stress results); crates/mcp-agent-mail-storage/tests/stress_pipeline.rs",
    },
  ],
};

// ───────────────────────────────────────────────────────── history ──

const monthOf = (d: string) => d.slice(0, 7);
const authorDays = git(["log", "--format=%ad", "--date=short", HEAD]).split("\n").filter(Boolean);
const commitsByMonth = new Map<string, number>();
for (const d of authorDays) commitsByMonth.set(monthOf(d), (commitsByMonth.get(monthOf(d)) ?? 0) + 1);
const tagsByMonth = new Map<string, number>();
for (const t of TAGS) tagsByMonth.set(monthOf(t.day), (tagsByMonth.get(monthOf(t.day)) ?? 0) + 1);
const beadsCreated = new Map<string, number>();
const beadsClosedM = new Map<string, number>();
for (const b of beads) {
  if (b.status !== "tombstone" && b.created_at) beadsCreated.set(monthOf(b.created_at), (beadsCreated.get(monthOf(b.created_at)) ?? 0) + 1);
  if (b.status === "closed" && b.closed_at) beadsClosedM.set(monthOf(b.closed_at), (beadsClosedM.get(monthOf(b.closed_at)) ?? 0) + 1);
}
const allMonths = [...new Set([...commitsByMonth.keys()])].sort();
function monthsBetween(a: string, b: string): string[] {
  const out: string[] = [];
  let [y, m] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  while (y < yb || (y === yb && m <= mb)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
const MONTHS = monthsBetween(allMonths[0], monthOf(HEAD_DAY));
function monthEnd(mo: string): string {
  const [y, m] = mo.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}
function toolsAt(rev: string): { count: number; how: string } | null {
  const lib = readAt(rev, TOOLS_LIB);
  if (lib) {
    const n = toolClusterMap(lib).length;
    if (n) return { count: n, how: "TOOL_CLUSTER_MAP" };
  }
  const rd = readAt(rev, README);
  const m = rd ? /^## The (\d+) MCP Tools/m.exec(rd) : null;
  return m ? { count: Number(m[1]), how: "README heading" } : null;
}
let cumCommits = 0;
let cumTags = 0;
let cumClosed = 0;
const MONTHLY = MONTHS.map((mo) => {
  const isLast = mo === monthOf(HEAD_DAY);
  const rev = isLast ? HEAD : git(["rev-list", "-1", `--before=${monthEnd(mo)}T23:59:59+00:00`, HEAD]).trim();
  const lines = rev ? sumMap(grepCounts(rev, "", false, "crates/*.rs")) : 0;
  const tests = rev ? sumMap(grepCounts(rev, TEST_RE, true, "crates/*.rs")) : 0;
  const tools = rev ? toolsAt(rev) : null;
  cumCommits += commitsByMonth.get(mo) ?? 0;
  cumTags += tagsByMonth.get(mo) ?? 0;
  cumClosed += beadsClosedM.get(mo) ?? 0;
  return {
    month: mo,
    commits: commitsByMonth.get(mo) ?? 0,
    commitsCum: cumCommits,
    tags: tagsByMonth.get(mo) ?? 0,
    tagsCum: cumTags,
    beadsCreated: beadsCreated.get(mo) ?? 0,
    beadsClosed: beadsClosedM.get(mo) ?? 0,
    beadsClosedCum: cumClosed,
    rustLines: lines,
    tests,
    tools: tools?.count ?? null,
    toolsFrom: tools?.how ?? null,
    snapshot: { rev: rev.slice(0, 8), date: isLast ? HEAD_DAY : monthEnd(mo), partial: isLast },
  };
});

function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
const weekCounts = new Map<string, number>();
for (const d of authorDays) weekCounts.set(mondayOf(d), (weekCounts.get(mondayOf(d)) ?? 0) + 1);
const WEEKLY: { week: string; commits: number; commitsCum: number }[] = [];
{
  const ws = [...weekCounts.keys()].sort();
  let w = ws[0];
  let cum = 0;
  while (w <= ws[ws.length - 1]) {
    cum += weekCounts.get(w) ?? 0;
    WEEKLY.push({ week: w, commits: weekCounts.get(w) ?? 0, commitsCum: cum });
    const d = new Date(`${w}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    w = d.toISOString().slice(0, 10);
  }
}

/** Curated 1–2 line headlines per tag, condensed from CHANGELOG.md sections and the commits in each tag range. */
const HEADLINES: Record<string, string[]> = {
  "v0.1.0": ["First release: 34 MCP tools in 9 clusters", "Multi-platform binaries and a curl | bash installer"],
  "v0.2.0": ["Search V3 becomes the only search path (two-tier, incremental Tantivy backfill)", "SQL LIKE fallback removed"],
  "v0.2.1": ["am doctor fix repairs 6 fixable checks", "Installer --dry-run"],
  "v0.2.2": ["Case-insensitive agent resolution", "TUI JSON tree view and search filter presets"],
  "v0.2.3": ["RAII database connection guard", "Clock-skew-aware timestamps"],
  "v0.2.4": ["Symlink security audit: O_NOFOLLOW static serving", "SQLite disaster recovery"],
  "v0.2.5": ["Project-qualified agent identity", "Dispatch hardening"],
  "v0.2.6": ["TUI database-snapshot throttling", "Symlink-safe static serving"],
  "v0.2.7": ["ATC module: decision core, CalibrationGuard, load router, predictive coordination", "am robot atc"],
  "v0.2.8": ["Fix for an HTTP server hang under concurrent load"],
  "v0.2.9": ["Glob case-sensitivity and ATC pattern-count fixes"],
  "v0.2.10": ["FrankenSQLite BusySnapshot fix on crash recovery", "am doctor repair no longer hangs"],
  "v0.2.11": ["Python database migration checkpoints the WAL (no truncated copies)"],
  "v0.2.12": ["Workspace dependency order for crates.io publishing"],
  "v0.2.13": ["Installer-managed config beats a cwd .env", "Recoverable snapshot conflicts"],
  "v0.2.14": ["Hardened legacy migration recovery"],
  "v0.2.15": ["Version bump"],
  "v0.2.16": ["Archive drift auto-recovery", "Post-migration archive parity verification"],
  "v0.2.17": ["Installer archive recovery fix"],
  "v0.2.18": ["reaper_exempt flag for long-lived agents"],
  "v0.2.19": ["Sender identity verification with registration tokens", "WAL/SHM sidecar recovery"],
  "v0.2.20": ["am doctor archive-scan and archive-normalize", "ATC cold-start sync"],
  "v0.2.21": ["Durability-probe fix (first of seven tags that day)"],
  "v0.2.22": ["CI fixes"],
  "v0.2.23": ["CI fixes"],
  "v0.2.24": ["CI fixes"],
  "v0.2.25": ["CI fixes"],
  "v0.2.26": ["CI fixes"],
  "v0.2.27": ["CI fixes until green"],
  "v0.2.28": ["Mailbox activity lock for exclusive doctor operations", "Dispatch admission control"],
  "v0.2.29": ["Structured health-probe assessments"],
  "v0.2.30": ["Mailbox Durability Program: state machine, crash-safe checkpoints, forensic bundles", "Chaos harness"],
  "v0.2.31": ["CI test gate"],
  "v0.2.32": ["Compile fixes"],
  "v0.2.33": ["Startup WAL cleanup"],
  "v0.2.34": ["Snapshot-conflict auto-recovery"],
  "v0.2.35": ["Startup and recovery fixes"],
  "v0.2.36": ["Startup and recovery fixes"],
  "v0.2.37": ["Startup and recovery fixes"],
  "v0.2.38": ["Installer false-Python detection fix"],
  "v0.2.39": ["Symlink-escape prevention across all I/O", "Staged static export with Ed25519 signing"],
  "v0.2.40": ["TUI attachment count badge"],
  "v0.2.41": ["Dependency updates (ftui 0.3.1, frankensearch, toon)"],
  "v0.2.42": ["Native Windows serve-http fixed (#93)", "Failed startup no longer rewrites MCP client configs"],
  "v0.2.43": ["am service install and Claude CLI support", "ATC learning loop wired into the hot path"],
  "v0.2.44": ["asupersync pinned for distribution builds"],
  "v0.2.45": ["ATC retention and replay APIs", "am check quality gate"],
  "v0.2.46": ["Git 2.51.0 concurrency hardening: known-bad catalog, libgit2 migration", "am doctor fix-orphan-refs"],
  "v0.2.47": ["Archive git maintenance worker and am doctor pack-archive", "Cooperative cancellation of stuck dispatch"],
  "v0.2.48": ["Pool coalesce-cache fix (#105)"],
  "v0.2.49": ["Installer fails hard on a broken MCP HTTP setup", "~/.local/bin shims"],
  "v0.2.50": ["Canonical SQLite integrity fallback"],
  "v0.2.51": ["Archive-ahead readiness drift reconcile"],
  "v0.3.0": ["Self-healing am doctor: failure-mode registry with reversible, hash-witnessed fixes", "Search V3 refactor and schema v24"],
  "v0.3.1": ["Windows is a fully built platform", "Cross-platform doctor"],
  "v0.3.2": ["--no-auth write regression fixed for ntm sessions (#131)"],
  "v0.3.3": ["Commit coalescer retry backoff"],
  "v0.3.4": ["Managed-service bearer discovery"],
  "v0.3.5": ["Windows clone failures fixed"],
  "v0.3.6": ["CI provider detection fix"],
  "v0.3.7": ["Docker image published to ghcr.io (#133)"],
  "v0.3.8": ["Doctor tolerates .recover salvage IDs", "A 0-byte WAL is not treated as truncated"],
  "v0.3.9": ["Archive maintenance runs on macOS (#137)"],
  "v0.3.10": ["Robot inbox routed through the live server"],
  "v0.3.11": ["Database failure-mode classification", "Non-echoing sender-token UX (#147)"],
  "v0.3.12": ["Security review (#149): CSRF guard, security headers, SECURITY.md", "Corruption circuit breaker"],
  "v0.3.13": ["Bare am coexists with the systemd/launchd service", "Listener binds before recovery"],
  "v0.3.14": ["Swarm-load storage.sqlite3 corruption fixed (#152, #156)", "Bounded list_agents"],
  "v0.3.15": ["mimalloc global allocator (GH#161)", "Doctor double-probe cross-check"],
  "v0.3.16": ["Startup wedge fix", "ATC telemetry sidecar"],
  "v0.3.17": ["Automatic truecolor TUI over ssh"],
  "v0.3.18": ["Monotonic message-id allocator (GH#176)"],
  "v0.3.19": ["Reservation database-archive reconcile (GH#112)", "CLI forwards the tmux pane (GH#177)"],
  "v0.3.20": ["Optional cryptographic registration proof gate", "Reservation performance (GH#178, GH#180)"],
  "v0.3.21": ["TUI blank-screen fix and predictive tick", "Durable proof-gate nonces"],
  "v0.3.22": ["Recovery correctness and portable archives", "Bounded blocking pool for /mail (GH#184)"],
  "v0.3.23": ["Worker threads off the 2 MiB default stack (#202)", "macOS snapshot fix (#203)"],
  "v0.3.24": ["Lint and sync cleanup (GH#203)"],
  "v0.3.25": ["Real dashboard replayed in browser WASM", "MCP 2026-07-28 protocol API"],
  "v0.3.26": ["Idempotency keys, durable inbox events and delivery receipts", "Recovery always converges; loopback RBAC fix (GH#231)"],
  "v0.3.27": ["Attach-or-takeover prompt when a server is already running", "asupersync 0.4.4"],
  "v0.3.28": ["Managed duplicates stand by instead of restart-looping (#246)", "Pool timeout below the MCP deadline"],
  "v0.3.29": ["Cross-project archive restore", "Valid mcp-selftest"],
  "v0.3.30": ["Transcript-safe identity creation (GH#255)", "O(n) inbox_stats"],
  "v0.3.31": ["Mandatory minisign verification; agent lifecycle tools (GH#255)", "Message topics (GH#259) and Oh My Pi support"],
  "v0.3.32": ["doctor reconstruct --reseed-receipt-chain (GH#283)"],
  "v0.3.33": ["Signed self-update manifest (GH#292)", "FrankenSQLite 0.3.18"],
  "v0.3.34": ["Six-target binaries and GHCR images", "Windows UNC snapshots"],
  "v0.3.35": ["Lifecycle tools require the registration token over HTTP (PR #310)", "Fail-closed reservations"],
  "v0.3.36": ["Windows/WAL recovery, contention and search fixes", "Six signed archives"],
  "v0.3.37": ["Safe mailbox upgrades after the v30 incident (schema v31)", "FrankenSQLite 0.4.9"],
  "v0.3.38": ["Descriptor-leak fix: one bounded read pool (GH#333)", "FrankenSQLite 0.4.10 integrity update"],
  "v0.3.39": ["Shared project mailboxes (GH#282) and session-bound identity (GH#279)", "Startup survives a small TMPDIR (GH#347)"],
  "v0.3.40": ["CLI reads served by the local server (GH#368)", "Background archive repair resumes after restarts"],
  "v0.3.41": ["FrankenSQLite 0.4.13 and the no_thp memory fix (GH#372, GH#387)", "Bounded inbox, thread and reservation reads (GH#374–#399)"],
};
const CHANGELOG = "CHANGELOG.md";
const RELEASES = TAGS.map((t, i) => {
  const prev = TAGS[i - 1];
  const range = prev ? `${prev.name}..${t.name}` : t.name;
  const commits = Number(git(["rev-list", "--count", range]).trim());
  const esc = t.name.replace(/\./g, "\\.");
  const cl = tryRead(CHANGELOG) ? findLine(CHANGELOG, new RegExp(`^## \\[?${esc}\\]?(\\(|\\s)`)) : 0;
  const published = cl ? ((/(\d{4}-\d{2}-\d{2})/.exec(fileLines(CHANGELOG)[cl - 1]) ?? [])[1] ?? null) : null;
  const curated = HEADLINES[t.name];
  if (!curated) warn(`release ${t.name} has no curated headline; using its tag subject`);
  return {
    tag: t.name,
    date: t.day,
    ...(published && published !== t.day ? { changelogDate: published } : {}),
    commit: t.commit.slice(0, 8),
    commits,
    headlines: curated ?? [t.subject],
    source: cl ? at(CHANGELOG, cl) : `git tag ${t.name}`,
  };
});

interface Milestone {
  title: string;
  detail: string;
  commit?: string;
  tag?: string;
  bead?: string;
  beadDate?: "created" | "closed";
}
/** Milestones condensed from the history research (arc, timeline, top-25 list). Dates come from the evidence. */
const MILESTONES_IN: Milestone[] = [
  { title: "The Rust port begins", detail: "The repo starts as a port of the Python mcp_agent_mail, checked against fixtures generated from the Python reference.", commit: "213eac77" },
  { title: "Python parity reached", detail: "The parity epic closes with all 26 children done: tools, resources, HTTP and share/export behaviour verified by conformance fixtures.", bead: "br-2ei", beadDate: "closed" },
  { title: "Dual-mode interface", detail: "One codebase serves an MCP server by default and an agent-first CLI on demand.", bead: "br-21gj", beadDate: "closed" },
  { title: "FrankenSQLite replaces C SQLite", detail: "The live mailbox moves from C SQLite bindings to the pure-Rust FrankenSQLite engine.", commit: "53d199f2" },
  { title: "Search V3 lands", detail: "A dedicated search crate brings Tantivy lexical search with an optional semantic two-tier hybrid.", commit: "a861ab6f" },
  { title: "v0.1.0", detail: "First release: 34 MCP tools, multi-platform binaries and a curl | bash installer.", tag: "v0.1.0" },
  { title: "Python-to-Rust migration tools", detail: "am legacy detect/import/status and am upgrade move Python-era installs and data across.", commit: "4a998b38" },
  { title: "am doctor fix", detail: "The doctor gains automatic remediation, starting with six fixable checks.", commit: "e9a7dbe0" },
  { title: "Archive reconstruction", detail: "The SQLite mailbox can be rebuilt from the Git archive, with salvage and merge.", commit: "dcd2a471" },
  { title: "ATC: Agent Traffic Control", detail: "A built-in coordinator watches liveness, reservations and conflicts and decides with expected-loss rules and an evidence ledger.", commit: "9ba101f2" },
  { title: "Sender identity verification", detail: "Registration tokens let the server verify who sent a message.", commit: "9b0e9ef7" },
  { title: "Mailbox Durability Program", detail: "A durability state machine, crash-safe checkpoints, forensic bundles and a chaos harness.", commit: "2cf10435" },
  { title: "Reality check: first browser mirror retired", detail: "A ship-or-retire review retires the first WASM browser front end the same day the ATC learning loop is wired in.", bead: "br-il53l", beadDate: "closed" },
  { title: "Git 2.51.0 hardening", detail: "A known-bad git catalog, libgit2 migrations and orphan-ref repair after crashes in git 2.51.0.", bead: "br-8ujfs", beadDate: "closed" },
  { title: "Reversible doctor", detail: "Every doctor write goes through one mutate() chokepoint with hash-witnessed backups and undo.", commit: "1b239471" },
  { title: "v0.3.0 and native Windows", detail: "The failure-mode registry ships, and Windows becomes a fully built platform in v0.3.1.", tag: "v0.3.0" },
  { title: "Docker image on ghcr.io", detail: "A multi-stage Dockerfile and a published container image.", commit: "28791be1" },
  { title: "Reliability Hardening Program", detail: "Fourteen tracks: corruption taxonomy, honest health verdicts, circuit breakers and verified healthy snapshots.", bead: "br-bvq1x", beadDate: "created" },
  { title: "Security review", detail: "CSRF guard and security headers on the web UI, a non-loopback warning, and SECURITY.md with private reporting.", commit: "e44bd71e" },
  { title: "mimalloc allocator", detail: "The global allocator switches to mimalloc after serve-http memory grew to several GB.", commit: "4c81509b" },
  { title: "Registration proof gate", detail: "An optional, off-by-default Ed25519 proof requirement for agent registration.", commit: "66d6e3fc" },
  { title: "The real dashboard in the browser", detail: "The production TUI dashboard compiled to WASM replays a sanitized, deterministic snapshot.", commit: "c8c90064" },
  { title: "Delivery guarantees", detail: "Durable inbox event cursors, then delivery receipts and idempotency keys on send, reply, ack and reserve.", commit: "46a919b6" },
  { title: "Agent lifecycle and message topics", detail: "retire_agent, unretire_agent and deregister_agent arrive with topic-tagged messages and fetch_topic.", commit: "3a4fd06e" },
  { title: "Mandatory minisign", detail: "The installer verifies every release with minisign and fails closed.", commit: "a51b358a" },
  { title: "Reality-check epic opens", detail: "A standing epic closes reliability and evidence gaps found under production swarm load.", bead: "br-kp1in", beadDate: "created" },
  { title: "v30 schema incident", detail: "After an ADD COLUMN, FrankenSQLite misread pre-existing rows; schema v31 and FrankenSQLite 0.4.9 fixed it in v0.3.37.", bead: "br-2hpuk", beadDate: "created" },
  { title: "Shared project mailboxes", detail: "Address project:<slug> to tell every agent in a project once, plus opt-in session-bound identity.", commit: "60bbd0e1" },
  { title: "CLI reads served by the running server", detail: "CLI and robot reads come from the live daemon as complete, consistent snapshots.", commit: "94230122" },
  { title: "v0.3.41", detail: "FrankenSQLite 0.4.13, the no_thp memory fix and bounded inbox, thread and reservation reads.", tag: "v0.3.41" },
  { title: "Credential rotation", detail: "rotate_agent_token and revoke_agent_token bring the tool count to 47.", commit: "3552da46" },
];
const MILESTONES = MILESTONES_IN.map((m) => {
  let date = "";
  let evidence = "";
  let verified = false;
  if (m.commit) {
    const out = git(["show", "-s", "--format=%H|%ad", "--date=short", m.commit], { allowFail: true }).trim();
    if (out) {
      const [h, d] = out.split("|");
      date = d;
      evidence = `commit ${h.slice(0, 8)}`;
      verified = true;
    }
  } else if (m.tag) {
    const t = TAGS.find((x) => x.name === m.tag);
    if (t) {
      date = t.day;
      evidence = `tag ${t.name} (${t.commit.slice(0, 8)})`;
      verified = true;
    }
  } else if (m.bead) {
    const b = beads.find((x) => x.id === m.bead);
    if (b) {
      const ts = m.beadDate === "closed" ? b.closed_at : b.created_at;
      date = String(ts ?? "").slice(0, 10);
      evidence = `bead ${b.id} (${m.beadDate} ${date}, ${b.status})`;
      verified = !!date;
    }
  }
  if (!verified) warn(`milestone "${m.title}" evidence not found in the repo`);
  return { date, title: m.title, detail: m.detail, evidence, verified };
}).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

// ─────────────────────────────────────────────────────── assemble ──

const generated = {
  by: SCRIPT,
  repo: "mcp_agent_mail_rust",
  head: HEAD,
  headDate: HEAD_DATE,
};

const counts = {
  tools: TOOLS.length,
  resources: RESOURCES.length,
  resourceHandlers: resourceHandlers.length,
  macros: MACROS.length,
  cliCommands: CLI.length,
  cliPaths: CLI_PATHS.length,
  robotCommands: ROBOT.length,
  doctorVerbs: DOCTOR_VERBS.length,
  failureModes: MODES.length,
  autoFixable: MODES.filter((x) => x.autoFixable).length,
  failureSubsystems: SUBSYSTEMS.length,
  tuiScreens: SCREENS.length,
  themes: THEMES.length,
  clients: CLIENTS.length,
  verifyLanes: VERIFY_LANES.length,
  flags: flagCount,
  webRoutes,
  crates: MEMBERS.length,
  crateDirs: crateDirs.length,
  rustCode: CODE.code,
  rustLines,
  rustFiles: RUST_FILES.length,
  tests: testsCrates,
  testsWorkspace,
  testsRepo,
  e2eSuites: e2eSuites.length,
  fuzzTargets: fuzzTargets.length,
  ciWorkflows: workflows.length,
  releases2026,
  releasesTotal: TAGS.length,
  commits: commitCount,
  commitsSinceRelease,
  beadsClosed,
  beadsTotal: beads.length,
  beadsTombstoned,
};

const sources: Record<string, string> = {
  version: at(CARGO, versionLine),
  released: releaseTag ? `git for-each-ref refs/tags/${releaseTag.name} (creatordate)` : "",
  "rustHead.sha": "git rev-parse HEAD",
  "rustHead.date": "git show -s --format=%cI HEAD",
  "counts.tools": at(TOOLS_LIB, clusterMapStart, clusterMapEnd),
  "counts.resources": `${at(SERVER_LIB, resourceRegStart, resourceRegEnd)} (registered handlers without the ?{query} variants)`,
  "counts.resourceHandlers": at(SERVER_LIB, resourceRegStart, resourceRegEnd),
  "counts.macros": `${at(TOOLS_LIB, clusterMapStart, clusterMapEnd)} (cluster workflow_macros)`,
  "counts.cliCommands": `${at(CLI_LIB, commandsEnum.line)} (enum Commands, visible variants)`,
  "counts.cliPaths": `${at(CLI_LIB, commandsEnum.line)} (clap subcommand tree, hidden commands excluded)`,
  "counts.robotCommands": subSource("robot"),
  "counts.doctorVerbs": subSource("doctor"),
  "counts.failureModes": at(FIXERS, registryFn?.line ?? 0, registryEnd),
  "counts.autoFixable": `${at(FIXERS, registryFn?.line ?? 0, registryEnd)} (auto_fixable: true)`,
  "counts.failureSubsystems": at(FIXERS, registryFn?.line ?? 0, registryEnd),
  "counts.tuiScreens": at(REG, allIdsItem?.line ?? 0, allIdsItem ? lineOf(REG, allIdsItem.close) : 0),
  "counts.themes": at(THEME_RS, namedStart, namedEnd),
  "counts.clients": at(SETUP, allConst.line),
  "counts.verifyLanes": at(CLI_LIB, verifyEnum?.line ?? 0),
  "counts.flags": at(FLAGS, flagItem?.line ?? 0, flagItem ? lineOf(FLAGS, flagItem.close) : 0),
  "counts.webRoutes": at(README, routesFirst, routesLast),
  "counts.crates": at(CARGO, membersStart, membersEnd),
  "counts.crateDirs": "git ls-tree -d HEAD crates/",
  "counts.rustCode": CODE.method,
  "counts.rustLines": "git grep -c '' HEAD -- 'crates/*.rs' (all lines of tracked .rs files under crates/)",
  "counts.rustFiles": "git ls-tree -r HEAD crates/ (*.rs)",
  "counts.tests": `git grep -cE '${TEST_RE}' HEAD -- 'crates/*.rs'`,
  "counts.testsWorkspace": `git grep -cE '${TEST_RE}' HEAD over the ${MEMBERS.length} workspace member crates`,
  "counts.testsRepo": `git grep -cE '${TEST_RE}' HEAD -- '*.rs'`,
  "counts.e2eSuites": "git ls-tree HEAD tests/e2e/ (test_*.sh)",
  "counts.fuzzTargets": "git ls-tree -r HEAD crates/ (*/fuzz/fuzz_targets/*.rs)",
  "counts.ciWorkflows": "git ls-tree HEAD .github/workflows/ (*.yml)",
  "counts.releases2026": "git for-each-ref refs/tags (v* tags created in 2026)",
  "counts.releasesTotal": "git for-each-ref refs/tags (v* tags)",
  "counts.commits": "git rev-list --count HEAD",
  "counts.commitsSinceRelease": releaseTag ? `git rev-list --count ${releaseTag.name}..HEAD` : "",
  "counts.beadsClosed": `${BEADS} at HEAD (status == closed)`,
  "counts.beadsTotal": `${BEADS} at HEAD (all records)`,
  "counts.beadsTombstoned": `${BEADS} at HEAD (status == tombstone)`,
  "safety.forbidUnsafeRoots": "git grep '#![forbid(unsafe_code)]' HEAD -- 'crates/*/src/lib.rs' 'crates/*/src/main.rs'",
  "safety.unsafeBlocks": "unsafe { … } outside comments and strings in tracked crates/**/*.rs",
};
for (const c of CRATES) if (crateSources[c.name]) sources[`crates.${c.name}.role`] = crateSources[c.name];

const STACK: Record<string, string | null> = {};
for (const [key, dep] of [
  ["fastmcp", "fastmcp"],
  ["ftui", "ftui"],
  ["fsqlite", "fsqlite"],
  ["sqlmodel", "sqlmodel"],
  ["asupersync", "asupersync"],
  ["frankensearch", "frankensearch"],
] as const) {
  const ln = findLine(CARGO, new RegExp(`^${dep}\\s*=`));
  const l = ln ? fileLines(CARGO)[ln - 1] : "";
  const m = /version\s*=\s*"=?([^"]+)"/.exec(l) ?? /^\S+\s*=\s*"=?([^"]+)"/.exec(l);
  STACK[key] = m ? m[1] : null;
  if (ln) sources[`stack.${key}`] = at(CARGO, ln);
}

const FACTS = {
  generated,
  version: VERSION,
  released: releaseTag?.day ?? "",
  releasedTag: releaseTag?.name ?? "",
  rustHead: { sha: HEAD, date: HEAD_DATE },
  counts,
  crates: CRATES,
  clusters: CLUSTERS,
  safety: {
    crateRoots: rootFiles.length,
    forbidUnsafeRoots: forbidRoots.length,
    unsafeBlocks,
    unsafeBlockFiles: unsafeFiles,
    note: "Every crate root forbids unsafe code. The unsafe blocks counted are in integration-test crates (tests/*.rs), mostly around environment-variable mutation.",
  },
  stack: STACK,
  sources,
};

const TOOLS_JSON = {
  generated,
  tools: TOOLS,
  clusters: CLUSTERS,
  resources: RESOURCES,
  macros: MACROS,
  robot: ROBOT,
  commands: CLI.map((c) => c.name).sort(),
  commandDetails: CLI.map((c) => ({ name: c.name, description: c.about, subcommands: c.children.length, source: c.source })).sort((a, b) => a.name.localeCompare(b.name)),
  verifyLanes: VERIFY_LANES,
  sources: {
    tools: at(TOOLS_LIB, clusterMapStart, clusterMapEnd),
    descriptions: "#[tool(description = …)] attributes in crates/mcp-agent-mail-tools/src (first sentence)",
    resources: at(SERVER_LIB, resourceRegStart, resourceRegEnd),
    macros: "tools with cluster workflow_macros",
    robot: subSource("robot"),
    commands: at(CLI_LIB, commandsEnum.line),
    verifyLanes: at(CLI_LIB, verifyEnum?.line ?? 0),
  },
};

const TUI_JSON = {
  generated,
  screens: SCREENS,
  themes: THEMES,
  sources: {
    screens: at(REG, allIdsItem?.line ?? 0),
    keys: at(REG, jumpFn?.line ?? 0),
    themes: at(THEME_RS, namedStart, namedEnd),
    palettes: themeSrc
      ? `${themeSrc.label} (THEMES, declared values before the runtime harmonize_theme_palette pass) and ${THEME_RS} fn frankenstein`
      : "not available",
  },
  paletteNote:
    "Colours are the declared palette values. At runtime ftui harmonizes each palette (background ladder, contrast floors, accent styling), so rendered colours can differ slightly. light = WCAG relative luminance of bg >= 0.45, the same split ftui uses.",
};

const DOCTOR_JSON = {
  generated,
  modes: MODES,
  subsystems: SUBSYSTEMS,
  verbs: DOCTOR_VERBS,
  sources: {
    modes: at(FIXERS, registryFn?.line ?? 0, registryEnd),
    ids: "pub const FM_ID in crates/mcp-agent-mail-cli/src/doctor/fixers/<module>.rs",
    verbs: subSource("doctor"),
    title: "derived from the failure-mode id (subsystem prefix removed)",
  },
};

const CLIENTS_JSON = {
  generated,
  clients: CLIENTS,
  sources: {
    clients: at(SETUP, allConst.line),
    names: at(SETUP, findItem([SETUP], "fn", "display_name")?.line ?? 0),
    files: at(SETUP, findItem([SETUP], "fn", "config_actions")?.line ?? 0),
  },
  note: "scope=project paths are relative to the project checkout; user paths are under the home directory. User-level files are skipped with --skip-user-config.",
};

const PERF_JSON = { generated, ...PERF };

const HISTORY_JSON = {
  generated,
  monthly: MONTHLY,
  weekly: WEEKLY,
  releases: RELEASES,
  milestones: MILESTONES,
  caveats: [
    "Commit counts are inflated by agent swarms and bulk commits; tests, lines and beads closed are steadier measures of progress.",
    "February's bead numbers reflect up-front planning: hundreds of beads were created and closed within hours.",
    "beadsCreated excludes tombstoned beads (most from one rebuild on 2026-04-03); beadsClosed counts status == closed by closed_at month.",
    "rustLines counts every line of tracked .rs files under crates/, tests included.",
    "The last month is partial (snapshot at the HEAD commit).",
    "Tags are tag creation dates; some GitHub releases were published a day or more later (changelogDate).",
  ],
  sources: {
    commits: "git log --format=%ad --date=short HEAD (author date, author's timezone)",
    tags: "git for-each-ref refs/tags (v* creatordate)",
    beads: `${BEADS} at HEAD (created_at, closed_at)`,
    rustLines: "git grep -c '' <month-end rev> -- 'crates/*.rs'",
    tests: `git grep -cE '${TEST_RE}' <month-end rev> -- 'crates/*.rs'`,
    tools: "TOOL_CLUSTER_MAP entries at the month-end rev (README '## The N MCP Tools' heading before the map existed)",
    snapshot: "git rev-list -1 --before=<month end>T23:59:59Z HEAD",
    releases: "git for-each-ref refs/tags; headlines curated from CHANGELOG.md and the commits in each tag range",
    milestones: "curated from the project history; each date is read from the cited commit, tag or bead",
  },
};

// ───────────────────────────────────────────────────────── writing ──

function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== undefined) o[k] = stable(x);
    }
    return o;
  }
  return v;
}
mkdirSync(DATA_DIR, { recursive: true });
const OUT: [string, unknown][] = [
  ["facts.json", FACTS],
  ["tools.json", TOOLS_JSON],
  ["tui.json", TUI_JSON],
  ["doctor.json", DOCTOR_JSON],
  ["clients.json", CLIENTS_JSON],
  ["perf.json", PERF_JSON],
  ["history.json", HISTORY_JSON],
];
const written: { file: string; bytes: number; changed: boolean }[] = [];
for (const [name, data] of OUT) {
  const file = path.join(DATA_DIR, name);
  const text = `${JSON.stringify(stable(data), null, 2)}\n`;
  const before = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (before !== text) writeFileSync(file, text);
  written.push({ file: `data/${name}`, bytes: statSync(file).size, changed: before !== text });
}

// ───────────────────────────────────────────────────────── summary ──

const pad = (s: string, n: number) => (s.length >= n ? s : s + " ".repeat(n - s.length));
console.log(`record-facts: ${REPO}`);
console.log(`  HEAD ${HEAD.slice(0, 8)} (${HEAD_DATE}), Cargo version ${VERSION}, released ${releaseTag?.name} on ${releaseTag?.day}, ${commitsSinceRelease} commits since`);
console.log("  counts:");
for (const [k, v] of Object.entries(counts)) console.log(`    ${pad(k, 20)} ${pad(grp(v), 11)} ${sources[`counts.${k}`] ?? ""}`);
console.log(`  clusters: ${CLUSTERS.map((c) => `${c.id} ${c.count}`).join(", ")}`);
console.log(`  doctor subsystems: ${SUBSYSTEMS.map((s) => `${s.id} ${s.modes}/${s.autoFixable}`).join(", ")}`);
console.log(`  themes with colours: ${THEMES.filter((t) => "colors" in t).length}/${THEMES.length}`);
console.log(`  perf sections: ${Object.entries(PERF).filter(([k, v]) => k !== "excluded" && v).map(([k]) => k).join(", ")}`);
console.log(`  milestones: ${MILESTONES.length} (${MILESTONES.filter((m) => m.verified).length} verified), releases: ${RELEASES.length}`);
for (const c of crossCheck) console.log(`  check: ${c}`);
console.log(`  check: ${tokeiCrossCheck()}`);
for (const n of notes) console.log(`  note: ${n}`);
for (const w of warnings) console.log(`  WARN: ${w}`);
console.log("  wrote:");
for (const w of written) console.log(`    ${pad(w.file, 20)} ${pad(grp(w.bytes), 9)} bytes${w.changed ? "" : " (unchanged)"}`);
