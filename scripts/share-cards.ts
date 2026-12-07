/**
 * Draws the share cards for mcpagentmail.com: one for the home page, one per chapter, and one each
 * for the getting-started, docs and glossary pages, each at 1200×630 for Open Graph and 1200×600
 * for X. A card is a large headline in the site's type beside a picture drawn from the product's
 * own data (lib/facts.ts, data/*.json, lib/content.ts and lib/spec-docs.ts), with a few real
 * numbers in chips, the mark and the domain. Every number on a card is one the site shows too.
 *
 * Each card is an HTML page with inline SVG, set in Inter and JetBrains Mono (inlined, since a page
 * set from a string cannot load files), screenshotted by headless Chrome. Writes
 * public/share/<id>.jpg and <id>-wide.jpg, and public/share/cards.json, the alt text lib/share.ts
 * gives each card's opengraph-image and twitter-image route.
 *
 *   bun scripts/share-cards.ts                    every card
 *   bun scripts/share-cards.ts mail speed         only these cards
 *   bun scripts/share-cards.ts --sheet <file.jpg> then a contact sheet of every card on disk
 *
 * The fonts come from @fontsource-variable (this repo's node_modules, or FONTSOURCE_DIR, or a
 * sibling frankenscipy checkout), else from the files next/font downloaded into .next.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { chapters, glossaryTerms, siteConfig } from "../lib/content";
import { clients, facts, fmt, perf, tui } from "../lib/facts";
import { specCategories, specDocs } from "../lib/spec-docs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public/share");
const host = new URL(siteConfig.url).hostname;

/* ---------- Small helpers ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f1 = (v: number) => (Math.round(v * 10) / 10).toString();
/** A hex colour at an opacity, as CSS and SVG both read it. */
const alpha = (hex: string, a: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r} ${g} ${b} / ${a})`;
};
/** A hex colour mixed toward white (k > 0) or black (k < 0). */
const tint = (hex: string, k: number) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const t = k > 0 ? 255 : 0;
  const m = c.map((v) => Math.round(v + (t - v) * Math.abs(k)));
  return `#${m.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};
/** A ratio as the speed chapter writes it: 35.77 → "36×", 4.76 → "4.8×". */
const times = (r: number) => `${r >= 10 ? Math.round(r) : r.toFixed(1)}×`;
/** Microseconds as the site writes durations: 97604 → "97.6 ms", 3491133 → "3.49 s". */
const dur = (us: number) => {
  const [v, u] = us >= 1e6 ? [us / 1e6, "s"] : us >= 1e3 ? [us / 1e3, "ms"] : [us, "µs"];
  return `${Number(v.toPrecision(3))} ${u}`;
};

/* ---------- The site's colours ---------- */

const INK = "#05080d";
/** Agents keep one colour everywhere they appear (app/globals.css, --a-*). */
const AGENT: Record<string, string> = {
  GreenCastle: "#5fd38d",
  BlueLake: "#6ea8fe",
  RedStone: "#ff7a85",
  GoldFox: "#f8c24a",
  PurpleBear: "#b69cff",
  SilverOtter: "#c3ccd8",
};
const OK = "#5fd38d";
const WARN = "#f6c453";
const REFUSE = "#ff6b81";
/** The chapters' spectrum, --spectrum in app/globals.css. */
const SPECTRUM = "linear-gradient(90deg,#6ea8fe,#3ccbe6 15%,#2fd6a8 30%,#7bd96b 45%,#f8c24a 62%,#ffa14a 76%,#ff8a5c 88%,#ff6f8e)";
/** The hero's one gradient phrase, `.d1 em.g` in app/globals.css. */
const HERO_GRADIENT = "linear-gradient(96deg,#6ea8fe 0%,#3ccbe6 30%,#f8c24a 72%,#ffa14a 100%)";

const chapter = (id: string) => {
  const i = chapters.findIndex((c) => c.id === id);
  if (i < 0) throw Error(`no chapter ${id} in lib/content.ts`);
  return { ...chapters[i]!, number: String(i + 1).padStart(2, "0") };
};
const count = (key: keyof typeof facts.counts) => facts.counts[key];
const cluster = (id: string) => {
  const c = facts.clusters.find((x) => x.id === id);
  if (!c) throw Error(`no tool cluster ${id} in data/facts.json`);
  return c.count;
};
const client = (id: string) => {
  const c = clients.clients.find((x) => x.id === id);
  if (!c) throw Error(`no client ${id} in data/clients.json`);
  return c;
};

/* ---------- Fonts ---------- */

/**
 * The @font-face rules for one family, read from a stylesheet that names its files by relative
 * URL (fontsource's, or next/font's in .next), with every file inlined. Cyrillic subsets are left
 * out: the cards never use them.
 */
function faces(css: string, cssPath: string, family: string, alias: string) {
  const rules: string[] = [];
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    if (!new RegExp(`font-family:\\s*['"]?${family}['"]?\\s*;`).test(block)) continue;
    const url = block.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/)?.[1];
    if (!url || /cyrillic/.test(url)) continue;
    const file = resolve(dirname(cssPath), url);
    if (!existsSync(file)) continue;
    const weight = block.match(/font-weight:\s*([^;]+);/)?.[1] ?? "100 900";
    const range = block.match(/unicode-range:\s*([^;]+);/)?.[1];
    rules.push(
      `@font-face{font-family:${alias};font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(file).toString("base64")}) format("woff2")${range ? `;unicode-range:${range}` : ""}}`,
    );
  }
  return rules.join("\n");
}

function fonts() {
  const dirs = [join(root, "node_modules/@fontsource-variable"), process.env.FONTSOURCE_DIR, join(root, "../frankenscipy/web/node_modules/@fontsource-variable")];
  for (const d of dirs) {
    if (!d) continue;
    const [inter, mono] = [join(d, "inter/opsz.css"), join(d, "jetbrains-mono/wght.css")];
    if (!existsSync(inter) || !existsSync(mono)) continue;
    const css = faces(readFileSync(inter, "utf8"), inter, "Inter Variable", "Inter") + faces(readFileSync(mono, "utf8"), mono, "JetBrains Mono Variable", "Mono");
    if (css) return css;
  }
  // next/font's own copies, as the dev server or a build left them.
  for (const d of [join(root, ".next/dev/static/chunks"), join(root, ".next/static/chunks"), join(root, ".next/static/css")]) {
    if (!existsSync(d)) continue;
    let inter = "";
    let mono = "";
    for (const f of readdirSync(d).filter((n) => n.endsWith(".css"))) {
      const p = join(d, f);
      const css = readFileSync(p, "utf8");
      inter ||= faces(css, p, "Inter", "Inter");
      mono ||= faces(css, p, "JetBrains Mono", "Mono");
    }
    if (inter && mono) return inter + mono;
  }
  throw Error("found neither @fontsource-variable/{inter,jetbrains-mono} nor next/font's files in .next: set FONTSOURCE_DIR or run the dev server once");
}

/* ---------- Glyphs ---------- */

/** The mark, as components/site-header.tsx draws it: an envelope, its flap in the spectrum, and an unread dot. */
const mark = (id: string) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6ea8fe"/><stop offset=".5" stop-color="#3ccbe6"/><stop offset="1" stop-color="#f8c24a"/></linearGradient></defs><rect x="3" y="8" width="24" height="18" rx="3.5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M4.5 10.2 15 18.4l10.5-8.2" fill="none" stroke="url(#${id})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="27" cy="7.5" r="4.2" fill="#ffa14a" stroke="${INK}" stroke-width="2"/></svg>`;

/** A sealed envelope `w` wide centred on (x, y), outlined in `c`. */
const envelope = (x: number, y: number, w: number, c: string, glow = true) => {
  const h = w * 0.7;
  const s = Math.max(1.4, w / 14);
  return `<g transform="translate(${f1(x - w / 2)} ${f1(y - h / 2)})"${glow ? ' filter="url(#glow)"' : ""}><rect width="${f1(w)}" height="${f1(h)}" rx="${f1(w * 0.14)}" fill="#0b121c" stroke="${c}" stroke-width="${f1(s)}"/><path d="M${f1(w * 0.12)} ${f1(h * 0.2)}L${f1(w / 2)} ${f1(h * 0.56)}L${f1(w * 0.88)} ${f1(h * 0.2)}" fill="none" stroke="${c}" stroke-width="${f1(s)}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
};
/** A tick, `s` px across, its top-left at (x, y). */
const tick = (x: number, y: number, s: number, c: string, w = 2) =>
  `<path d="M${f1(x)} ${f1(y + s * 0.55)}L${f1(x + s * 0.38)} ${f1(y + s * 0.9)}L${f1(x + s)} ${f1(y + s * 0.15)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x: number, y: number, s: number, c: string, w = 2.2) =>
  `<path d="M${f1(x)} ${f1(y)}L${f1(x + s)} ${f1(y + s)}M${f1(x + s)} ${f1(y)}L${f1(x)} ${f1(y + s)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
/** A padlock 10 × 11 at (x, y), scaled by `k`. */
const lock = (x: number, y: number, c: string, k = 1) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k})"><path d="M2.6 5.2V3.7a2.4 2.4 0 0 1 4.8 0v1.5" fill="none" stroke="${c}" stroke-width="1.5"/><rect x="1" y="5" width="8" height="6.2" rx="1.5" fill="${c}"/></g>`;
/** The same glyphs as inline HTML, for text set in HTML. */
const iTick = (c: string, s = 14) => `<svg class="ig" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${tick(1.5, 1, s - 3, c, 2.2)}</svg>`;
const iCross = (c: string, s = 12) => `<svg class="ig" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${cross(2, 2, s - 4, c, 2.2)}</svg>`;
const iLock = (c: string) => `<svg class="ig" width="11" height="12" viewBox="0 0 11 12">${lock(0.5, 0.4, c)}</svg>`;
const iArrow = (c: string, w = 18) => `<svg class="ig" width="${w}" height="10" viewBox="0 0 ${w} 10"><path d="M1 5H${w - 2}M${w - 6} 1.5 ${w - 2} 5l-4 3.5" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The 1200×630 frame every SVG picture is drawn in. */
const frame = (body: string, defs = "") =>
  `<svg viewBox="0 0 1200 630" width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="bloom" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="18"/></filter>${defs}</defs>${body}</svg>`;

/* ---------- Pictures ---------- */

/**
 * The leases this repository's own README tells agents to take (mcp_agent_mail_rust README.md,
 * "Reserve glob" table, lines 1227-1234), one per agent, and the coding agent each one runs in.
 */
const REPO_LEASES: { agent: string; client: string; glob: string; area: string }[] = [
  { agent: "GreenCastle", client: "claude", glob: "crates/mcp-agent-mail-core/src/**", area: "Core types/config" },
  { agent: "BlueLake", client: "codex", glob: "crates/mcp-agent-mail-db/src/**", area: "SQLite layer" },
  { agent: "GoldFox", client: "gemini", glob: "crates/mcp-agent-mail-storage/src/**", area: "Git archive" },
  { agent: "PurpleBear", client: "cursor", glob: "crates/mcp-agent-mail-tools/src/**", area: "Tool implementations" },
  { agent: "SilverOtter", client: "opencode", glob: "crates/mcp-agent-mail-server/src/tui_*.rs", area: "TUI" },
  { agent: "RedStone", client: "windsurf", glob: "crates/mcp-agent-mail-cli/src/**", area: "CLI/launcher" },
];
const shortGlob = (g: string) => g.replace(/^crates\/mcp-agent-mail-/, "");

/**
 * The swarm: six agents, each in its own colour and its own coding agent, around the one server,
 * each holding the lease the README assigns its area, with mail in flight between them through
 * the server.
 */
function artSwarm() {
  const [cx, cy, R] = [915, 338, 200];
  const pos = REPO_LEASES.map((l, i) => {
    const a = ((-90 + 60 * i) * Math.PI) / 180;
    return { ...l, c: AGENT[l.agent]!, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), ux: Math.cos(a), uy: Math.sin(a) };
  });
  let defs = "";
  let under = "";
  // Rings around the server, then a spoke to every agent.
  under += [70, 128, 268].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgb(190 210 235 / ${[0.16, 0.1, 0.07][i]})" stroke-width="1.2"${i === 1 ? ' stroke-dasharray="3 6"' : ""}/>`).join("");
  pos.forEach((p, i) => {
    const [x1, y1, x2, y2] = [cx + p.ux * 66, cy + p.uy * 66, p.x - p.ux * 40, p.y - p.uy * 40];
    defs += `<linearGradient id="sp${i}" gradientUnits="userSpaceOnUse" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"><stop offset="0" stop-color="${p.c}" stop-opacity=".08"/><stop offset="1" stop-color="${p.c}" stop-opacity=".55"/></linearGradient>`;
    under += `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="url(#sp${i})" stroke-width="2"/>`;
  });
  // Mail in flight: sender to recipient through the server, the envelope a third of the way along
  // with a trail behind it in the sender's colour.
  const mail: [number, number, number][] = [
    [0, 1, 0.3],
    [1, 4, 0.34],
    [3, 0, 0.28],
    [5, 2, 0.32],
  ];
  let flight = "";
  mail.forEach(([a, b, t], k) => {
    const [A, B] = [pos[a]!, pos[b]!];
    const P0 = { x: A.x - A.ux * 34, y: A.y - A.uy * 34 };
    const P2 = { x: B.x - B.ux * 34, y: B.y - B.uy * 34 };
    const q = (u: number) => ({ x: (1 - u) ** 2 * P0.x + 2 * (1 - u) * u * cx + u * u * P2.x, y: (1 - u) ** 2 * P0.y + 2 * (1 - u) * u * cy + u * u * P2.y });
    const e = q(t);
    const pts = Array.from({ length: 13 }, (_, i) => q((t * i) / 12));
    defs += `<linearGradient id="tr${k}" gradientUnits="userSpaceOnUse" x1="${f1(P0.x)}" y1="${f1(P0.y)}" x2="${f1(e.x)}" y2="${f1(e.y)}"><stop offset="0" stop-color="${A.c}" stop-opacity="0"/><stop offset="1" stop-color="${A.c}" stop-opacity=".95"/></linearGradient>`;
    flight += `<path d="M${pts.map((p) => `${f1(p.x)} ${f1(p.y)}`).join("L")}" fill="none" stroke="url(#tr${k})" stroke-width="3" stroke-linecap="round"/>`;
    const rest = Array.from({ length: 13 }, (_, i) => q(t + ((1 - t) * i) / 12));
    flight += `<path d="M${rest.map((p) => `${f1(p.x)} ${f1(p.y)}`).join("L")}" fill="none" stroke="${A.c}" stroke-opacity=".22" stroke-width="1.4" stroke-dasharray="2 5"/>`;
    flight += envelope(e.x, e.y, 30, A.c);
  });
  // The server.
  const hub = `<circle cx="${cx}" cy="${cy}" r="70" fill="#3ccbe6" opacity=".16" filter="url(#bloom)"/><rect x="${cx - 58}" y="${cy - 58}" width="116" height="116" rx="28" fill="#0a111b" stroke="url(#hubline)" stroke-width="2.4"/><svg x="${cx - 40}" y="${cy - 42}" width="80" height="80" viewBox="0 0 32 32" overflow="visible">${mark("hubmark").replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg><text x="${cx}" y="${cy + 86}" text-anchor="middle" class="m13 soft">am · 127.0.0.1:8765/mcp/</text>`;
  defs += `<linearGradient id="hubline" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#6ea8fe"/><stop offset=".5" stop-color="#3ccbe6"/><stop offset="1" stop-color="#ffa14a"/></linearGradient>`;
  // The agents: name, coding agent and lease.
  const chips = pos
    .map((p) => {
      const [w, h] = [190, 64];
      const [x, y] = [p.x - w / 2, p.y - h / 2];
      return `<g><rect x="${f1(x)}" y="${f1(y)}" width="${w}" height="${h}" rx="15" fill="rgb(9 14 22 / .94)" stroke="${alpha(p.c, 0.5)}" stroke-width="1.4"/><circle cx="${f1(x + 20)}" cy="${f1(y + 22)}" r="6" fill="${p.c}" filter="url(#glow)"/><text x="${f1(x + 34)}" y="${f1(y + 28)}" class="nm">${p.agent}</text><text x="${f1(w + x - 14)}" y="${f1(y + 28)}" text-anchor="end" class="m11 faint">${esc(client(p.client).name.replace(/ CLI$/, ""))}</text>${lock(x + 15, y + 38, p.c, 1)}<text x="${f1(x + 32)}" y="${f1(y + 48)}" class="m12" fill="${tint(p.c, 0.25)}">${esc(shortGlob(p.glob))}</text></g>`;
    })
    .join("");
  return frame(under + flight + hub + chips, defs);
}

/**
 * A session on three lanes, one per agent, time running right: the README's protocol flow
 * (mcp_agent_mail_rust README.md:1357-1390, the FEAT-123 thread at :125-166). GreenCastle takes
 * src/auth/**; BlueLake's claim on it bounces, so it takes tests/api/**; mail goes out with
 * ack_required, the ack comes back, and the lease is released.
 */
function artLanes() {
  const lanes = [
    { agent: "GreenCastle", program: "claude-code", y: 150 },
    { agent: "BlueLake", program: "codex-cli", y: 282 },
    { agent: "PurpleBear", program: "gemini-cli", y: 414 },
  ];
  const [x0, x1] = [176, 790];
  const L = (i: number) => lanes[i]!;
  let s = "";
  // Lanes.
  for (const l of lanes) {
    const c = AGENT[l.agent]!;
    s += `<path d="M${x0} ${l.y}H${x1}" stroke="${alpha(c, 0.32)}" stroke-width="2"/>`;
    s += `<rect x="0" y="${l.y - 30}" width="156" height="60" rx="14" fill="rgb(9 14 22 / .95)" stroke="${alpha(c, 0.55)}" stroke-width="1.4"/><circle cx="20" cy="${l.y - 8}" r="6" fill="${c}" filter="url(#glow)"/><text x="34" y="${l.y - 2}" class="nm" style="font-size:17px">${l.agent}</text><text x="16" y="${l.y + 19}" class="m12 faint">${l.program}</text>`;
  }
  // Leases: a glowing tube along the holder's lane, labelled with the glob.
  const tube = (i: number, a: number, b: number, glob: string, open = false) => {
    const c = AGENT[L(i).agent]!;
    const y = L(i).y;
    return `<rect x="${a}" y="${y - 9}" width="${b - a}" height="18" rx="9" fill="${alpha(c, 0.16)}" stroke="${alpha(c, 0.6)}" stroke-width="1.3"${open ? ' stroke-dasharray="0"' : ""}/><path d="M${a + 10} ${y}H${b - 10}" stroke="${c}" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/>${lock(a + 10, y - 33, c, 1.1)}<text x="${a + 27}" y="${y - 21}" class="m13" fill="${tint(c, 0.3)}">${glob}</text>`;
  };
  s += tube(0, 214, 676, "src/auth/** · exclusive · 1 h");
  s += tube(1, 404, x1 + 10, "tests/api/** · exclusive");
  s += tube(2, 250, x1 + 10, "docs/** · shared");
  // Nodes: a call and what came back.
  const node = (x: number, i: number, c: string, label: string, below: string, cls = "faint") =>
    `<circle cx="${x}" cy="${L(i).y}" r="8" fill="${INK}" stroke="${c}" stroke-width="2.6"/><text x="${x}" y="${L(i).y + 30}" text-anchor="middle" class="m12 ${cls}">${below}</text>${label ? `<text x="${x}" y="${L(i).y - 20}" text-anchor="middle" class="m12 soft">${label}</text>` : ""}`;
  // BlueLake's claim on src/auth/** bounces off GreenCastle's lease.
  const cx = 316;
  s += `<path d="M${cx} ${L(1).y - 10}V${L(0).y + 12}" stroke="${REFUSE}" stroke-width="2" stroke-dasharray="4 4"/>`;
  s += `<circle cx="${cx}" cy="${L(1).y}" r="13" fill="rgb(255 107 129 / .14)" stroke="${REFUSE}" stroke-width="2.4" filter="url(#glow)"/>${cross(cx - 5.5, L(1).y - 5.5, 11, REFUSE, 2.6)}`;
  s += `<text x="${cx + 22}" y="${L(1).y - 34}" class="m13" fill="#ffb3bf"><tspan font-weight="700">CONFLICT</tspan> · src/auth/**</text><text x="${cx + 22}" y="${L(1).y - 16}" class="m12" fill="#ff98a8">reserved by GreenCastle</text>`;
  s += node(214, 0, AGENT.GreenCastle!, "", "reserved", "ok");
  s += node(404, 1, AGENT.BlueLake!, "", "reserved", "ok");
  s += node(250, 2, AGENT.PurpleBear!, "", "reserved", "ok");
  // Mail: send_message down to BlueLake (cc PurpleBear), the ack back up.
  const arc = (xa: number, ya: number, xb: number, yb: number, c: string, bend: number) => {
    const mx = (xa + xb) / 2 + bend;
    const my = (ya + yb) / 2;
    return `<path d="M${xa} ${ya}Q${mx} ${my} ${xb} ${yb}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
  };
  const sx = 500;
  s += arc(sx, L(0).y + 10, sx + 46, L(1).y - 12, AGENT.GreenCastle!, -26) + envelope(sx + 12, (L(0).y + L(1).y) / 2, 34, AGENT.GreenCastle!);
  s += arc(sx, L(0).y + 10, sx + 70, L(2).y - 12, alpha(AGENT.GreenCastle!, 0.5), -60);
  s += `<circle cx="${sx}" cy="${L(0).y}" r="7" fill="${AGENT.GreenCastle}"/>`;
  s += `<text x="${sx + 36}" y="${(L(0).y + L(1).y) / 2 - 8}" class="m13 white">send_message</text><text x="${sx + 36}" y="${(L(0).y + L(1).y) / 2 + 10}" class="m12 faint">FEAT-123 · ack_required</text>`;
  const ax = 640;
  s += arc(ax, L(1).y - 10, ax + 24, L(0).y + 12, AGENT.BlueLake!, 22) + `<circle cx="${ax}" cy="${L(1).y}" r="7" fill="${AGENT.BlueLake}"/>`;
  s += `<rect x="${ax + 26}" y="${(L(0).y + L(1).y) / 2 - 14}" width="72" height="28" rx="14" fill="rgb(95 211 141 / .12)" stroke="${alpha(OK, 0.6)}"/>${tick(ax + 37, (L(0).y + L(1).y) / 2 - 7, 13, OK, 2.4)}<text x="${ax + 56}" y="${(L(0).y + L(1).y) / 2 + 5}" class="m13" fill="#a6ecc2">ack</text>`;
  // GreenCastle releases.
  s += `<circle cx="676" cy="${L(0).y}" r="8" fill="${INK}" stroke="${AGENT.GreenCastle}" stroke-width="2.6"/><text x="688" y="${L(0).y + 30}" text-anchor="middle" class="m12 ok">released</text>`;
  return `<div class="tilt lanes"><svg viewBox="0 0 820 520" width="820" height="520">${s}</svg></div>`;
}

/**
 * What BlueLake sees when it checks mail: urgent and ack-required messages on top, each in a
 * thread, and the receipt for the one it opened. The importance levels are the four in
 * mcp-agent-mail-core/src/models.rs:128; the receipt's three facts per recipient are
 * get_message_delivery_receipt's.
 */
function artInbox() {
  const rows: { imp: "urgent" | "high" | "normal" | "low"; from: string; subject: string; thread: string; ack?: "required" | "done"; open?: boolean }[] = [
    { imp: "urgent", from: "HumanOverseer", subject: "Pause and rebase on main before you push", thread: "ops", ack: "required" },
    { imp: "high", from: "GreenCastle", subject: "Starting auth refactor", thread: "FEAT-123", ack: "required", open: true },
    { imp: "normal", from: "GoldFox", subject: "tests/api is green on my side", thread: "FEAT-123", ack: "done" },
    { imp: "normal", from: "PurpleBear", subject: "Re: docs for build slots", thread: "FEAT-130" },
    { imp: "low", from: "SilverOtter", subject: "Nightly bench numbers", thread: "perf" },
  ];
  const IMP = { urgent: REFUSE, high: WARN, normal: "#3ccbe6", low: "#94a1b3" };
  const list = rows
    .map(
      (r) =>
        `<div class="ib-row${r.open ? " open" : ""}"><span class="imp" style="--c:${IMP[r.imp]}">${r.imp}</span><span class="who"><i style="background:${AGENT[r.from] ?? "#e9eef6"}"></i>${r.from}</span><span class="subj">${esc(r.subject)}</span><span class="thr">${r.thread}</span>${
          r.ack === "required" ? `<span class="ack req">ack</span>` : r.ack === "done" ? `<span class="ack done">${iTick(OK, 12)}acked</span>` : `<span class="ack"></span>`
        }</div>`,
    )
    .join("");
  const step = (label: string, done: boolean) => `<span class="rc-step${done ? " done" : ""}">${done ? iTick(OK, 13) : `<i></i>`}${label}</span>`;
  const receipt = `<div class="rc"><p class="rc-head"><span>get_message_delivery_receipt</span><em>message 1482</em></p>
<div class="rc-row"><span class="who"><i style="background:${AGENT.BlueLake}"></i>BlueLake</span>${step("stored", true)}${step("signalled", true)}${step("acknowledged", true)}</div>
<div class="rc-row"><span class="who"><i style="background:${AGENT.PurpleBear}"></i>PurpleBear <em>cc</em></span>${step("stored", true)}${step("signalled", true)}${step("acknowledged", false)}</div></div>`;
  return `<div class="tilt inbox"><div class="panel"><p class="p-head"><span>fetch_inbox</span><span class="who"><i style="background:${AGENT.BlueLake}"></i>BlueLake</span><em>urgent and ack-required first</em></p>${list}</div>${receipt}</div>`;
}

/**
 * This repository's crates as a file tree, each with a bar for its lines of source (data/facts.json
 * crates), lit by the leases the README assigns (REPO_LEASES), with time left on each, and one
 * claim that bounces: crates/…-server/src/** overlaps SilverOtter's src/tui_*.rs in either
 * direction.
 */
function artTree() {
  const crates = [...facts.crates].sort((a, b) => a.name.localeCompare(b.name));
  const max = Math.max(...crates.map((c) => c.lines));
  // Minutes left on each lease, of the hour the README's examples take.
  const left: Record<string, number> = { GreenCastle: 52, BlueLake: 37, GoldFox: 26, PurpleBear: 44, SilverOtter: 18, RedStone: 9 };
  const rows = crates
    .map((c, i) => {
      const lease = REPO_LEASES.find((l) => l.glob.startsWith(`crates/${c.name}/`));
      const last = i === crates.length - 1;
      const name = c.name.replace(/^mcp-agent-mail-?/, "") || "mcp-agent-mail";
      const w = Math.max(3, (Math.sqrt(c.lines / max) * 100) | 0);
      const col = lease ? AGENT[lease.agent]! : "";
      const sub = lease ? lease.glob.slice(`crates/${c.name}/`.length) : "";
      const ring = lease
        ? (() => {
            const f = left[lease.agent]! / 60;
            const a = 2 * Math.PI * f;
            const [r, x, y] = [8, 10, 10];
            const end = [x + r * Math.sin(a), y - r * Math.cos(a)];
            return `<svg class="ttl" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="${alpha(col, 0.2)}" stroke-width="3"/><path d="M10 2A8 8 0 ${f > 0.5 ? 1 : 0} 1 ${f1(end[0]!)} ${f1(end[1]!)}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/></svg><b style="color:${tint(col, 0.2)}">${left[lease.agent]}m</b>`;
          })()
        : "";
      return `<div class="tr${lease ? " held" : ""}"${lease ? ` style="--c:${col}"` : ""}><span class="tw">${last ? "└─" : "├─"}</span><span class="tn">${esc(name)}${sub ? `<em>/${esc(sub)}</em>` : "/"}</span><span class="tb"><i style="width:${w}%"></i></span>${
        lease ? `<span class="th"><i></i>${lease.agent}</span>${ring}` : `<span class="th"></span>`
      }</div>`;
    })
    .join("");
  const bounce = `<div class="bounce"><p><span class="who"><i style="background:${AGENT.RedStone}"></i>RedStone</span> file_reservation_paths <b>server/src/**</b></p><p class="no">${iCross(REFUSE, 12)}<b>CONFLICT</b> · held by SilverOtter as src/tui_*.rs</p></div>`;
  return `<div class="tilt tree"><div class="panel"><p class="p-head"><span>crates/</span><em>${REPO_LEASES.length - 1} leases held · lines of source</em></p>${rows}</div>${bounce}</div>`;
}

/**
 * One send, two homes: the message goes into SQLite for fast reads and into the project's Git
 * archive as Markdown, inbox and outbox copies included. Beside it, every crash run on record
 * (data/perf.json crashDurability): acknowledged sends before a SIGKILL mid-swarm, and how many
 * were missing after the restart.
 */
function artDualWrite() {
  const runs = perf.crashDurability.runs;
  const best = runs.find((r) => r.ackedSends === 8090);
  if (!best || best.lostAfterRestart !== 0) throw Error("data/perf.json crashDurability no longer has the 8,090-send run the durability chapter quotes");
  const c = "#7bd96b";
  let s = "";
  // The write: one envelope, a fork.
  const [ex, ey] = [640, 300];
  s += envelope(ex, ey, 58, "#fff");
  s += `<text x="${ex}" y="${ey + 46}" text-anchor="middle" class="m13 soft">send_message</text>`;
  const fork = (y: number) => `<path d="M${ex + 34} ${ey}C${ex + 110} ${ey} ${ex + 90} ${y} ${ex + 168} ${y}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" filter="url(#glow)"/><path d="M${ex + 160} ${y - 6}l9 6-9 6" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += fork(180) + fork(420);
  // Home one: the database.
  const [dx, dy, dw] = [822, 128, 150];
  const ell = (y: number, fill: string, stroke = alpha(c, 0.7)) => `<ellipse cx="${dx + dw / 2}" cy="${y}" rx="${dw / 2}" ry="17" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
  s += `<path d="M${dx} ${dy}V${dy + 96}A${dw / 2} 17 0 0 0 ${dx + dw} ${dy + 96}V${dy}" fill="rgb(123 217 107 / .1)" stroke="${alpha(c, 0.7)}" stroke-width="1.6"/>`;
  s += ell(dy + 32, "none", alpha(c, 0.3)) + ell(dy + 64, "none", alpha(c, 0.3)) + ell(dy, "#0f1a14");
  s += `<text x="${dx + dw + 22}" y="${dy + 30}" class="h3">SQLite</text><text x="${dx + dw + 22}" y="${dy + 54}" class="m13 soft">FrankenSQLite · WAL</text><text x="${dx + dw + 22}" y="${dy + 76}" class="m13 faint">fast reads</text>`;
  // Home two: the Git ledger, a commit line with the files each commit wrote.
  const [gx, gy] = [840, 360];
  const files = ["messages/2026/10/…/1482.md", "agents/BlueLake/inbox/…/1482.md", "agents/GreenCastle/outbox/…/1482.md"];
  s += `<path d="M${gx} ${gy - 10}V${gy + 150}" stroke="${alpha(c, 0.5)}" stroke-width="2.4"/>`;
  [0, 1, 2, 3].forEach((k) => {
    const y = gy + k * 46;
    s += `<circle cx="${gx}" cy="${y}" r="${k === 0 ? 8 : 6}" fill="${k === 0 ? c : INK}" stroke="${c}" stroke-width="2.4"${k === 0 ? ' filter="url(#glow)"' : ""}/>`;
  });
  files.forEach((f, k) => (s += `<text x="${gx + 24}" y="${gy + 5 + k * 22}" class="m13" fill="${k ? "#94a1b3" : "#e9eef6"}">${esc(f)}</text>`));
  s += `<text x="${gx + 24}" y="${gy + 98}" class="h3">Git</text><text x="${gx + 24}" y="${gy + 122}" class="m13 faint">Markdown you can diff and blame</text>`;
  return frame(s);
}

/**
 * ATC's view of the swarm: each agent's distance from the centre is its silence in standard
 * deviations of its own rhythm. Past 3σ (AM_ATC_SUSPICION_K, README.md:1655) an agent is
 * suspected; ATC prices probing, waiting and reclaiming, and in shadow mode, the default, only
 * writes down what it would do.
 */
function artRadar() {
  const [cx, cy, R] = [868, 352, 236];
  const c = "#f8c24a";
  const r = (sigma: number) => (sigma / 4) * R;
  let s = "";
  // The scope: rings at 1σ, 2σ and 3σ, the 3σ threshold lit, cross hairs.
  s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="rgb(248 194 74 / .035)" stroke="${alpha(c, 0.28)}" stroke-width="1.4"/>`;
  for (const k of [1, 2]) s += `<circle cx="${cx}" cy="${cy}" r="${f1(r(k))}" fill="none" stroke="rgb(190 210 235 / .12)" stroke-width="1.2"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${f1(r(3))}" fill="none" stroke="${c}" stroke-opacity=".75" stroke-width="2" stroke-dasharray="7 6"/>`;
  s += `<path d="M${cx - R} ${cy}H${cx + R}M${cx} ${cy - R}V${cy + R}" stroke="rgb(190 210 235 / .08)" stroke-width="1.2"/>`;
  for (const k of [1, 2, 3]) s += `<text x="${f1(cx + 6)}" y="${f1(cy - r(k) + 16)}" class="m12" fill="${k === 3 ? c : "#7a8799"}">${k}σ</text>`;
  // The sweep: a fan of thin wedges, brightest at its leading edge.
  const lead = -28;
  for (let i = 0; i < 48; i++) {
    const a0 = ((lead - 70 + (70 * i) / 48) * Math.PI) / 180;
    const a1 = ((lead - 70 + (70 * (i + 1)) / 48) * Math.PI) / 180;
    s += `<path d="M${cx} ${cy}L${f1(cx + R * Math.cos(a0))} ${f1(cy + R * Math.sin(a0))}A${R} ${R} 0 0 1 ${f1(cx + R * Math.cos(a1))} ${f1(cy + R * Math.sin(a1))}Z" fill="${c}" opacity="${f1((0.26 * (i + 1)) / 48 * 100) / 100}"/>`;
  }
  const la = (lead * Math.PI) / 180;
  s += `<path d="M${cx} ${cy}L${f1(cx + R * Math.cos(la))} ${f1(cy + R * Math.sin(la))}" stroke="${c}" stroke-width="2.4" filter="url(#glow)"/>`;
  // The agents: silence in σ, and a bearing.
  const blips: [string, number, number][] = [
    ["GreenCastle", 0.7, 205],
    ["BlueLake", 1.2, 128],
    ["PurpleBear", 0.5, 62],
    ["GoldFox", 1.7, 160],
    ["RedStone", 1.0, 262],
    ["SilverOtter", 3.45, -18],
  ];
  for (const [name, sigma, deg] of blips) {
    const a = (deg * Math.PI) / 180;
    const [x, y] = [cx + r(sigma) * Math.cos(a), cy + r(sigma) * Math.sin(a)];
    const quiet = sigma > 3;
    const col = AGENT[name]!;
    if (quiet) {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="22" fill="none" stroke="${c}" stroke-width="1.6" opacity=".5"/><circle cx="${f1(x)}" cy="${f1(y)}" r="34" fill="none" stroke="${c}" stroke-width="1.2" opacity=".25"/>`;
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="9" fill="${INK}" stroke="${col}" stroke-width="2.4" stroke-dasharray="3 3"/>`;
    } else {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="16" fill="${col}" opacity=".25" filter="url(#bloom)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="7" fill="${col}"/>`;
      const right = Math.cos(a) >= -0.2;
      s += `<text x="${f1(x + (right ? 14 : -14))}" y="${f1(y + 5)}" ${right ? "" : 'text-anchor="end" '}class="m13 lab" fill="${tint(col, 0.15)}">${name}</text>`;
    }
  }
  return frame(s);
}

/** The decision card ATC writes for the quiet agent, set in HTML beside the radar. */
function radarCard() {
  const q = AGENT.SilverOtter!;
  return `<div class="atc-card"><p class="ac-who"><span class="who"><i style="background:${q}"></i>SilverOtter</span><em>3.4σ quiet</em></p><p class="ac-k">expected loss</p><div class="ac-opt pick"><b>probe</b><span>a short message asking for a sign of life</span></div><div class="ac-opt"><b>wait</b><span>its files stay held</span></div><div class="ac-opt"><b>reclaim</b><span>release its leases</span></div><p class="ac-mode"><i></i>shadow mode · logged, not sent</p></div>`;
}

/** The 42 colour themes (data/tui.json, from frankentui's theme.rs), each as a small console window in its own colours. */
function artThemes() {
  const tiles = tui.themes
    .map((t) => {
      const k = (t.colors ?? {}) as Partial<Record<"bg" | "fg" | "accent" | "accent2" | "surface" | "muted" | "success" | "warning" | "error" | "info", string>>;
      const bg = k.bg ?? "#111";
      const fg = k.fg ?? "#ddd";
      const bar = (w: number, c: string | undefined) => `<i style="width:${w}%;background:${c ?? fg}"></i>`;
      return `<figure class="th-tile" style="background:${bg};color:${fg}"><p class="th-top" style="background:${k.surface ?? bg}"><i style="background:${k.error ?? fg}"></i><i style="background:${k.warning ?? fg}"></i><i style="background:${k.success ?? fg}"></i></p><p class="th-l">${bar(62, k.accent)}${bar(20, k.accent2)}</p><p class="th-l">${bar(78, k.muted)}</p><p class="th-l">${bar(34, k.success)}${bar(26, k.warning)}${bar(14, k.error)}</p><figcaption>${esc(t.name)}</figcaption></figure>`;
    })
    .join("");
  return `<div class="tilt themes">${tiles}</div>`;
}

/**
 * The archive write path before and after the batch-write fix (data/perf.json archiveWrite,
 * tests/artifacts/perf/fix_delta.json): p95 for each batch size on a log scale, the old time a
 * faint bar, the new one bright, and the ratio. Only rows measured in both phases.
 */
function artSpeed() {
  const rows = perf.archiveWrite.rows.filter((r) => r.remeasured);
  const c = "#ff8a5c";
  const [lo, hi] = [1e3, 2e7];
  const [X0, X1] = [150, 640];
  const X = (us: number) => X0 + ((Math.log10(us) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (X1 - X0);
  const H = 64;
  const top = 74;
  const best = Math.max(...rows.map((r) => r.pre.p95 / r.post.p95));
  let s = "";
  // Grid: every decade from 1 ms to 10 s.
  for (const [us, label] of [
    [1e3, "1 ms"],
    [1e4, "10 ms"],
    [1e5, "100 ms"],
    [1e6, "1 s"],
    [1e7, "10 s"],
  ] as [number, string][]) {
    const x = X(us);
    s += `<path d="M${f1(x)} ${top - 18}V${top + rows.length * H - 8}" stroke="rgb(190 210 235 / ${us === 1e3 ? 0.3 : 0.1})" stroke-width="1.2"/><text x="${f1(x)}" y="${top + rows.length * H + 14}" text-anchor="middle" class="m12 faint">${label}</text>`;
  }
  s += `<text x="${X0}" y="${top - 30}" class="m12 faint">p95 per batch, log scale</text>`;
  rows.forEach((r, i) => {
    const y = top + i * H;
    const ratio = r.pre.p95 / r.post.p95;
    const win = ratio === best;
    const label = r.point.replace("single-attachment", "1 attachment").replace("batch-", "batch of ");
    s += `<text x="${X0 - 16}" y="${y + 21}" text-anchor="end" class="m13${win ? " white" : " soft"}">${label}</text>`;
    // Before: a faint bar to the old p95.
    s += `<rect x="${X0}" y="${y + 2}" width="${f1(X(r.pre.p95) - X0)}" height="12" rx="6" fill="rgb(190 210 235 / .14)"/><text x="${f1(X(r.pre.p95) + 8)}" y="${y + 13}" class="m12 faint">${dur(r.pre.p95)}</text>`;
    // After: the bright bar to the new p95.
    s += `<rect x="${X0}" y="${y + 20}" width="${f1(X(r.post.p95) - X0)}" height="16" rx="8" fill="${c}"${win ? ' filter="url(#glow)"' : ' opacity=".8"'}/><text x="${f1(X(r.post.p95) + 8)}" y="${y + 33}" class="m13" fill="${tint(c, 0.35)}">${dur(r.post.p95)}</text>`;
    s += `<text x="${X1 + 64}" y="${y + 34}" text-anchor="end" class="${win ? "big" : "m17"}" fill="${win ? c : tint(c, 0.25)}">${times(ratio)}</text>`;
  });
  return { html: `<div class="tilt speed"><svg viewBox="0 0 720 430" width="720" height="430">${s}</svg></div>`, best };
}

/**
 * The install line in a terminal, and the 11 coding agents am setup run configures (data/clients.json,
 * from mcp-agent-mail-core/src/setup.rs), fanned out around it with the config file each one reads.
 */
function artStart() {
  const list = clients.clients;
  const n = list.length;
  const [cx, cy, rx, ry] = [700, 330, 400, 262];
  const chips = list
    .map((k, i) => {
      const a = ((-62 + (124 * i) / (n - 1)) * Math.PI) / 180;
      const [x, y] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
      return { k, x, y };
    })
    .map(({ k, x, y }) => `<div class="cl" style="left:${f1(x)}px;top:${f1(y)}px"><b>${esc(k.name)}</b><span>${esc(k.config)}</span></div>`)
    .join("");
  const lines = list
    .map((_, i) => {
      const a = ((-62 + (124 * i) / (n - 1)) * Math.PI) / 180;
      const [x, y] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
      return `<path d="M${cx + 150} ${cy}Q${f1(cx + 260)} ${f1(cy + (y - cy) * 0.3)} ${f1(x - 70)} ${f1(y)}" fill="none" stroke="rgb(255 111 142 / .4)" stroke-width="1.5"/><circle cx="${f1(x - 70)}" cy="${f1(y)}" r="3" fill="#ff6f8e"/>`;
    })
    .join("");
  const cmd = siteConfig.install.unix;
  const term = `<div class="term"><p class="t-bar"><i></i><i></i><i></i><span>zsh</span></p><pre><b>$</b> ${esc(cmd.replace("https://raw.githubusercontent.com/", "https://raw.githubusercontent.com/\n    "))}
<b>$</b> am setup run
<b>$</b> am
<span class="dim">Agent Mail v${facts.version} · MCP on http://127.0.0.1:8765/mcp/</span></pre></div>`;
  return `<div class="fan">${frame(lines)}${chips}${term}</div>`;
}

/** The four steps of the getting-started page, as cards cascading back from the nearest. */
function artSteps() {
  const steps: [string, string, string][] = [
    ["Install", `curl -fsSL …/install.sh | bash`, "checks the release signature, puts am on your PATH"],
    ["Run it", "am", "MCP server on 127.0.0.1:8765 and the console in your terminal"],
    ["Connect", "am setup run", `writes the MCP config for ${count("clients")} coding agents`],
    ["First session", "macro_start_session(…)", "register, claim files and read the inbox in one call"],
  ];
  const cards = steps
    .map(([t, cmd, what], i) => `<div class="st" style="--i:${i}"><span class="st-n">${i + 1}</span><div><p class="st-t">${t}</p><p class="st-c"><b>$</b> ${esc(cmd)}</p><p class="st-w">${esc(what)}</p></div></div>`)
    .join("");
  return `<div class="tilt steps">${cards}</div>`;
}

/** The technical library (lib/spec-docs.ts): every document as a card under its category. */
function artDocs() {
  const hue = ["#6ea8fe", "#3ccbe6", "#2fd6a8", "#f8c24a", "#ff8a5c", "#b69cff"];
  const cards = specDocs
    .map((d) => {
      const c = hue[specCategories.indexOf(d.category)]!;
      return `<article class="doc" style="--c:${c}"><p class="doc-k">${esc(d.category)}</p><p class="doc-t">${esc(d.title)}</p><p class="doc-d">${esc(d.description)}</p><p class="doc-f">${esc(d.filename)}</p></article>`;
    })
    .join("");
  return `<div class="tilt docs">${cards}</div>`;
}

/** The glossary (lib/content.ts glossaryTerms) as an index, letter by letter, one term opened. */
function artGlossary() {
  const groups = new Map<string, typeof glossaryTerms>();
  for (const t of glossaryTerms) {
    const k = t.term[0]!.toUpperCase();
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const open = "File Reservation";
  if (!glossaryTerms.some((t) => t.term === open)) throw Error(`the glossary no longer has ${open}`);
  const cols = [...groups.entries()]
    .map(
      ([k, ts]) =>
        `<div class="gl-g"><p class="gl-k">${k}</p>${ts.map((t) => (t.term === open ? `<div class="gl-open"><p>${esc(t.term)}</p><span>${esc(t.short)}</span></div>` : `<p class="gl-t">${esc(t.term)}</p>`)).join("")}</div>`,
    )
    .join("");
  return `<div class="tilt gloss">${cols}</div>`;
}

/* ---------- The card ---------- */

interface Card {
  id: string;
  /** The page the card is for. */
  path: string;
  /** The small line above the headline: the chapter's number and name, or the page's. */
  kicker: [num: string, label: string];
  /** The headline; *these words* take the colour (or, with `gradient`, the hero's gradient). */
  headline: string;
  sub?: string;
  /** Facts along the foot, each a number and what it counts. */
  pills: [string, string][];
  /** One line at the foot's right, as HTML. */
  readout?: string;
  colour: string;
  /** The picture: SVG or HTML laid out in a 1200×630 frame. */
  art: string;
  gradient?: boolean;
  /** The headline column's width. */
  width?: number;
  /** What the card shows, for og:image:alt and twitter:image:alt. */
  alt: string;
}

/**
 * A chapter's title from lib/content.ts as the card sets it: the words from `from` on take the
 * chapter's colour, as the chapter's own heading colours them, and it ends with a full stop.
 */
function titled(id: string, from: string) {
  const t = chapter(id).title;
  const i = t.lastIndexOf(from);
  if (i < 0) throw Error(`chapter ${id}'s title "${t}" no longer has "${from}"`);
  return `${t.slice(0, i)}*${t.slice(i)}.*`;
}

const CSS = (h: number, c: Card) => {
  const tall = h === 630;
  const plain = c.headline.replace(/\*/g, "");
  const size = plain.length > 38 ? 70 : plain.length > 30 ? 78 : 88;
  return `
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:${h}px;overflow:hidden;background:${INK};color:#e9eef6;font-family:Inter,sans-serif;position:relative;--k:${c.colour};font-feature-settings:"cv11","ss03","calt";-webkit-font-smoothing:antialiased}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgb(190 210 235/.045) 1px,transparent 1px),linear-gradient(90deg,rgb(190 210 235/.045) 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(ellipse 70% 90% at 76% 45%,#000 10%,transparent 75%)}
.orb{position:absolute;border-radius:50%}
.o1{width:960px;height:960px;right:-300px;top:-330px;background:radial-gradient(circle,color-mix(in srgb,var(--k) 22%,transparent),transparent 62%)}
.o2{width:760px;height:760px;left:-320px;bottom:-420px;background:radial-gradient(circle,rgb(110 168 254/.18),transparent 62%)}
.art{position:absolute;left:0;top:${(h - 630) / 2}px;width:1200px;height:630px}
.art>svg{position:absolute;inset:0;overflow:visible}
.scrim{position:absolute;inset:0;background:linear-gradient(90deg,${INK} 0%,rgb(5 8 13/.93) 31%,rgb(5 8 13/.5) 46%,rgb(5 8 13/0) 58%),linear-gradient(0deg,rgb(5 8 13/.9) 0%,rgb(5 8 13/0) 22%)}
.brand{position:absolute;left:62px;top:${tall ? 50 : 42}px;display:flex;align-items:center;gap:14px;font-weight:800;font-size:31px;letter-spacing:-.025em;color:#fff}
.brand svg{width:46px;height:46px;overflow:visible}
.brand small{align-self:center;margin-left:2px;padding:6px 8px 5px;border:1px solid rgb(190 210 235/.3);border-radius:8px;font:600 14px/1 Mono,monospace;letter-spacing:.12em;color:#c3ccd9}
.url{position:absolute;top:${tall ? 52 : 44}px;right:56px;padding:12px 18px;border:1px solid rgb(190 210 235/.22);border-radius:12px;background:rgb(5 8 13/.78);font:500 20px/1 Mono,monospace;color:#dfe6ee;letter-spacing:.01em}
.kick{position:absolute;left:64px;top:${tall ? 142 : 128}px;display:flex;align-items:center;gap:14px;font:600 18px/1 Mono,monospace;letter-spacing:.16em;text-transform:uppercase;color:#c3ccd9}
.kick .n{color:var(--k);letter-spacing:.04em}
.kick .n::before{content:"";display:inline-block;width:11px;height:11px;margin-right:14px;border-radius:50%;background:var(--k);box-shadow:0 0 0 5px color-mix(in srgb,var(--k) 22%,transparent),0 0 18px var(--k);vertical-align:1px}
.kick i{width:34px;height:2px;background:rgb(190 210 235/.3)}
.head{position:absolute;left:61px;top:${tall ? 184 : 168}px;width:${c.width ?? 600}px}
h1{font-weight:800;font-size:${size}px;line-height:.97;letter-spacing:-.05em;color:#fff;text-wrap:balance;text-shadow:0 4px 40px rgb(0 0 0/.7)}
h1 em{font-style:normal;${c.gradient ? `background:${HERO_GRADIENT};-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-box-decoration-break:clone;box-decoration-break:clone;padding-bottom:.08em` : "color:var(--k)"}}
.sub{margin:22px 0 0 2px;font-weight:500;font-size:25px;line-height:1.32;letter-spacing:-.012em;color:#c3ccd9;text-wrap:balance;text-shadow:0 2px 20px rgb(0 0 0/.8)}
.sub b{font-weight:650;color:#fff}
.foot{position:absolute;left:64px;right:56px;bottom:${tall ? 48 : 38}px;display:flex;gap:12px;align-items:center}
.pill{padding:14px 18px;border:1px solid color-mix(in srgb,var(--k) 38%,transparent);border-radius:12px;background:rgb(5 8 13/.82);font:500 21px/1 Mono,monospace;color:#c3ccd9;white-space:nowrap}
.pill b{color:color-mix(in srgb,var(--k) 60%,#fff);font-weight:650}
.read{margin-left:auto;padding:14px 18px;border:1px solid rgb(190 210 235/.24);border-radius:12px;background:rgb(5 8 13/.88);font:500 20px/1 Mono,monospace;color:#dfe6ee;white-space:nowrap}
.read .ok{color:${OK}}.read .dim{color:#7a8799}.read b{color:#fff;font-weight:650}
.bar{position:absolute;left:0;right:0;bottom:0;height:8px;background:${SPECTRUM}}
.ig{display:inline-block;vertical-align:-1px;flex:none}
/* SVG type */
.nm{font:700 18px Inter;fill:#fff;letter-spacing:-.01em}
.h3{font:750 26px Inter;fill:#fff;letter-spacing:-.025em}
.m11{font:500 11.5px Mono}.m12{font:500 12.5px Mono}.m13{font:500 13.5px Mono}.m17{font:700 19px Mono}
.big{font:800 40px Mono;letter-spacing:-.02em}
.soft{fill:#c3ccd9}.faint{fill:#7a8799}.white{fill:#fff}.ok{fill:#8fe3b0}
.lab{paint-order:stroke;stroke:${INK};stroke-width:5px;stroke-linejoin:round}
/* Panels */
.tilt{position:absolute;transform-style:preserve-3d}
.panel{border:1px solid rgb(190 210 235/.2);border-radius:20px;background:linear-gradient(180deg,rgb(255 255 255/.03),transparent 160px),rgb(8 12 20/.95);box-shadow:0 30px 80px rgb(0 0 0/.6),0 0 60px color-mix(in srgb,var(--k) 12%,transparent);font-family:Mono,monospace;position:relative}
.panel::before,.panel::after{content:"";position:absolute;top:11px;width:10px;height:10px;border:solid rgb(190 210 235/.32);border-width:1px 0 0 1px}
.panel::before{left:11px}.panel::after{right:11px;transform:scaleX(-1)}
.p-head{display:flex;align-items:center;gap:12px;padding:20px 24px 14px;border-bottom:1px solid rgb(190 210 235/.1);font-size:16px;font-weight:600;color:#fff}
.p-head em{margin-left:auto;font-style:normal;font-size:13px;font-weight:500;color:#7a8799}
.who{display:inline-flex;align-items:center;gap:7px;font-family:Inter;font-weight:650;color:#e9eef6;letter-spacing:-.01em}
.who i{width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 10px currentColor}
.who em{font:500 12px Mono;color:#7a8799;font-style:normal}
/* coordination */
.lanes{right:6px;top:92px;transform:perspective(1600px) rotateY(-17deg) rotateX(5deg);transform-origin:100% 50%}
.lanes svg{overflow:visible}
/* mail */
.inbox{right:34px;top:116px;width:690px;transform:perspective(1500px) rotateY(-17deg) rotateX(5deg);transform-origin:100% 50%}
.ib-row{display:grid;grid-template-columns:76px 148px 1fr 86px 74px;align-items:center;gap:10px;padding:13px 22px;border-bottom:1px solid rgb(190 210 235/.07);font-size:14px;color:#c3ccd9}
.ib-row:last-child{border:0}
.ib-row.open{background:color-mix(in srgb,var(--k) 10%,transparent);box-shadow:inset 3px 0 0 var(--k)}
.imp{justify-self:start;padding:4px 8px;border-radius:7px;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 12%,transparent);color:color-mix(in srgb,var(--c) 70%,#fff);font-size:12px;font-weight:600}
.ib-row .who{font-size:14.5px}
.subj{font-family:Inter;font-size:16px;font-weight:600;color:#fff;letter-spacing:-.012em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.thr{color:#94a1b3;font-size:13px}
.ack{justify-self:end;display:inline-flex;align-items:center;gap:5px;font-size:12px}
.ack.req{padding:4px 9px;border-radius:7px;border:1px solid rgb(246 196 83/.45);background:rgb(246 196 83/.1);color:#f8dc9a}
.ack.done{color:#a6ecc2}
.rc{position:absolute;right:-26px;bottom:-148px;width:560px;padding:18px 22px 16px;border:1px solid color-mix(in srgb,var(--k) 55%,transparent);border-radius:18px;background:rgb(8 12 20/.97);box-shadow:0 30px 70px rgb(0 0 0/.65),0 0 50px color-mix(in srgb,var(--k) 20%,transparent);font-family:Mono,monospace}
.rc-head{display:flex;justify-content:space-between;margin-bottom:12px;font-size:15px;font-weight:600;color:#fff}.rc-head em{font-style:normal;font-size:13px;color:#7a8799;font-weight:500}
.rc-row{display:grid;grid-template-columns:150px repeat(3,1fr);align-items:center;gap:8px;padding:7px 0;font-size:13.5px}
.rc-step{display:inline-flex;align-items:center;gap:6px;color:#7a8799}.rc-step.done{color:#a6ecc2}
.rc-step i{width:12px;height:12px;border-radius:50%;border:1.6px dashed #7a8799}
/* leases */
.tree{right:40px;top:96px;width:640px;transform:perspective(1500px) rotateY(-16deg) rotateX(5deg);transform-origin:100% 50%}
.tr{display:grid;grid-template-columns:24px 260px 1fr 118px 52px;align-items:center;gap:8px;height:29px;padding:0 20px;font-size:14px;color:#94a1b3}
.tr:first-of-type{margin-top:8px}
.tw{color:#4c5666}
.tn{color:#c3ccd9;white-space:nowrap}.tn em{font-style:normal;color:#7a8799}
.tb{height:6px;border-radius:3px;background:rgb(190 210 235/.06)}.tb i{display:block;height:100%;border-radius:3px;background:rgb(190 210 235/.22)}
.tr.held{background:linear-gradient(90deg,color-mix(in srgb,var(--c) 16%,transparent),transparent 80%);box-shadow:inset 3px 0 0 var(--c)}
.tr.held .tn{color:#fff;font-weight:600}.tr.held .tn em{color:color-mix(in srgb,var(--c) 70%,#fff);font-weight:500}
.tr.held .tb i{background:var(--c);box-shadow:0 0 10px var(--c)}
.th{font-family:Inter;font-weight:650;font-size:13.5px;color:color-mix(in srgb,var(--c) 75%,#fff);display:flex;align-items:center;gap:6px;white-space:nowrap}
.th i{width:8px;height:8px;border-radius:50%;background:var(--c)}
.ttl{display:inline-block;vertical-align:middle}
.tr b{font-weight:600;font-size:12.5px;margin-left:-26px;padding-left:26px;display:none}
.bounce{position:absolute;right:-18px;bottom:-60px;width:470px;padding:14px 18px;border:1.5px solid ${REFUSE};border-radius:16px;background:rgb(30 10 16/.95);box-shadow:0 24px 60px rgb(0 0 0/.6),0 0 40px rgb(255 107 129/.25);font:500 14px/1.5 Mono,monospace;color:#c3ccd9}
.bounce .who{font-size:14px}.bounce b{color:#fff;font-weight:600}
.bounce .no{display:flex;align-items:center;gap:8px;margin-top:4px;color:#ffb3bf}.bounce .no b{color:${REFUSE};font-weight:700}
/* atc */
.atc-card{position:absolute;right:42px;top:${tall ? 380 : 380}px;width:300px;padding:16px 18px;border:1px solid color-mix(in srgb,var(--k) 55%,transparent);border-radius:16px;background:rgb(8 12 20/.95);box-shadow:0 24px 60px rgb(0 0 0/.6),0 0 40px color-mix(in srgb,var(--k) 18%,transparent);font-family:Mono,monospace}
.ac-who{display:flex;justify-content:space-between;align-items:center;font-size:15px}.ac-who em{font-style:normal;color:var(--k);font-size:13.5px;font-weight:600}
.ac-k{margin:12px 0 6px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#7a8799}
.ac-opt{display:flex;align-items:baseline;gap:10px;padding:5px 8px;border-radius:8px;font-size:12.5px;color:#7a8799}
.ac-opt b{width:62px;flex:none;font-size:14px;color:#c3ccd9}
.ac-opt.pick{background:color-mix(in srgb,var(--k) 14%,transparent);outline:1px solid color-mix(in srgb,var(--k) 45%,transparent)}.ac-opt.pick b{color:var(--k)}.ac-opt.pick span{color:#e9eef6}
.ac-mode{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12.5px;color:#94a1b3}.ac-mode i{width:8px;height:8px;border-radius:50%;border:1.5px solid var(--k)}
/* console */
.themes{right:-6px;top:${tall ? 30 : 22}px;display:grid;grid-template-columns:repeat(7,128px);grid-auto-rows:86px;gap:10px;transform:perspective(1500px) rotateY(-26deg) rotateX(4deg);transform-origin:100% 50%}
.th-tile{position:relative;margin:0;border-radius:11px;overflow:hidden;border:1px solid rgb(255 255 255/.12);box-shadow:0 14px 34px rgb(0 0 0/.5)}
.th-top{display:flex;gap:4px;height:15px;padding:4px 7px}.th-top i{width:7px;height:7px;border-radius:50%}
.th-l{display:flex;gap:5px;margin:7px 9px 0}.th-l i{height:5px;border-radius:3px;opacity:.95}
.th-tile figcaption{position:absolute;left:8px;right:6px;bottom:6px;font:650 11px/1.1 Mono,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* speed */
.speed{right:24px;top:118px;transform:perspective(1600px) rotateY(-14deg) rotateX(4deg);transform-origin:100% 50%;padding:0}
.speed svg{overflow:visible}
/* start */
.fan{position:absolute;inset:0}
.fan>svg{position:absolute;inset:0;overflow:visible}
.cl{position:absolute;transform:translate(-70px,-50%);width:170px;padding:8px 12px;border:1px solid rgb(255 111 142/.4);border-radius:12px;background:rgb(8 12 20/.94);font-family:Inter;box-shadow:0 10px 30px rgb(0 0 0/.5)}
.cl b{display:block;font-size:15px;font-weight:700;color:#fff;letter-spacing:-.01em;white-space:nowrap}
.cl span{display:block;margin-top:2px;font:500 11.5px Mono,monospace;color:#94a1b3;white-space:nowrap}
.term{position:absolute;left:${560}px;top:236px;width:300px;border:1px solid rgb(255 111 142/.55);border-radius:16px;background:rgb(6 9 15/.97);box-shadow:0 30px 80px rgb(0 0 0/.6),0 0 60px rgb(255 111 142/.2);overflow:hidden}
.t-bar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid rgb(190 210 235/.1);font:500 12px Mono,monospace;color:#7a8799}.t-bar i{width:9px;height:9px;border-radius:50%;background:rgb(190 210 235/.2)}.t-bar span{margin-left:8px}
.term pre{padding:12px 14px 14px;font:500 12px/1.55 Mono,monospace;color:#e9eef6;white-space:pre-wrap;word-break:break-all}
.term pre b{color:#ff6f8e}.term .dim{color:#7a8799}
/* getting started */
.steps{right:40px;top:108px;display:flex;flex-direction:column;gap:12px;transform:perspective(1500px) rotateY(-18deg) rotateX(4deg);transform-origin:100% 50%}
.st{display:flex;gap:18px;align-items:flex-start;width:560px;margin-left:calc(var(--i) * 34px);padding:16px 20px;border:1px solid color-mix(in srgb,var(--k) 40%,transparent);border-radius:16px;background:rgb(8 12 20/.95);box-shadow:0 20px 50px rgb(0 0 0/.55)}
.st-n{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:color-mix(in srgb,var(--k) 18%,transparent);border:1px solid color-mix(in srgb,var(--k) 55%,transparent);font:700 19px Mono,monospace;color:var(--k)}
.st-t{font-weight:750;font-size:20px;color:#fff;letter-spacing:-.02em}
.st-c{margin-top:4px;font:500 15px Mono,monospace;color:#e9eef6}.st-c b{color:var(--k)}
.st-w{margin-top:3px;font-size:14px;color:#94a1b3}
/* docs */
.docs{right:-10px;top:96px;display:grid;grid-template-columns:repeat(4,212px);gap:12px;transform:perspective(1600px) rotateY(-24deg) rotateX(4deg);transform-origin:100% 50%}
.doc{padding:14px 15px;height:136px;border:1px solid color-mix(in srgb,var(--c) 34%,transparent);border-radius:14px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 9%,transparent),transparent 70%),rgb(8 12 20/.95);box-shadow:0 18px 44px rgb(0 0 0/.5);overflow:hidden}
.doc-k{font:600 10.5px Mono,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--c)}
.doc-t{margin-top:7px;font-weight:750;font-size:17px;line-height:1.12;letter-spacing:-.02em;color:#fff}
.doc-d{margin-top:6px;font-size:12px;line-height:1.35;color:#94a1b3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.doc-f{margin-top:6px;font:500 11px Mono,monospace;color:#7a8799}
/* glossary */
.gloss{right:-20px;top:92px;width:760px;columns:4;column-gap:22px;transform:perspective(1600px) rotateY(-22deg) rotateX(4deg);transform-origin:100% 50%}
.gl-g{break-inside:avoid;margin-bottom:12px}
.gl-k{font:800 30px/1 Inter;color:var(--k);letter-spacing:-.03em;margin-bottom:4px}
.gl-t{font-size:15px;line-height:1.5;font-weight:550;color:#c3ccd9}
.gl-open{margin:4px 0;padding:10px 12px;border:1px solid color-mix(in srgb,var(--k) 60%,transparent);border-radius:12px;background:color-mix(in srgb,var(--k) 12%,rgb(8 12 20));box-shadow:0 0 40px color-mix(in srgb,var(--k) 25%,transparent)}
.gl-open p{font-size:16px;font-weight:750;color:#fff}.gl-open span{display:block;margin-top:3px;font:500 12.5px/1.4 Mono,monospace;color:color-mix(in srgb,var(--k) 55%,#fff)}
`;
};

function html(c: Card, h: number, fontCss: string) {
  const headline = esc(c.headline).replace(/\*(.+?)\*/g, "<em>$1</em>");
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}\n${CSS(h, c)}</style></head><body>
<div class="grid"></div><div class="orb o1"></div><div class="orb o2"></div>
<div class="art">${c.art}</div><div class="scrim"></div>
<div class="brand">${mark("brandmark")}Agent Mail<small>MCP</small></div><p class="url">${esc(host + (c.path === "/" ? "" : c.path))}</p>
<p class="kick">${c.kicker[0] ? `<span class="n">${esc(c.kicker[0])}</span><i></i>` : ""}${esc(c.kicker[1])}</p>
<div class="head"><h1>${headline}</h1>${c.sub ? `<p class="sub">${c.sub}</p>` : ""}</div>
<div class="foot">${c.pills.map(([v, l]) => `<p class="pill"><b>${esc(v)}</b> ${esc(l)}</p>`).join("")}${c.readout ? `<p class="read">${c.readout}</p>` : ""}</div>
<div class="bar"></div></body></html>`;
}

/* ---------- The cards ---------- */

function cards(): Card[] {
  const c = facts.counts;
  const ch = (id: string, art: string, from: string, pills: [string, string][], alt: string, extra: Partial<Card> = {}): Card => {
    const k = chapter(id);
    return { id, path: `/${id}`, kicker: [k.number, k.label], headline: titled(id, from), pills, colour: k.hex, art, alt, ...extra };
  };
  const speed = artSpeed();
  const query = perf.queryPath.rows.find((r) => r.query === "reservation lookup");
  if (!query) throw Error("data/perf.json queryPath has no reservation lookup row");
  const cold = perf.coldStart.startup.p95Ms;
  const crash = perf.crashDurability.runs.find((r) => r.ackedSends === 8090)!;
  return [
    {
      id: "home",
      path: "/",
      kicker: ["", `v${facts.version} · one Rust binary`],
      headline: "Mail for your *coding agents.*",
      sub: "Claude Code, Codex, Gemini and any MCP client share one codebase <b>without stepping on each other.</b>",
      pills: [
        [String(c.tools), "MCP tools"],
        [String(c.tuiScreens), "TUI screens"],
        [String(c.clients), "coding agents"],
      ],
      colour: "#3ccbe6",
      art: artSwarm(),
      gradient: true,
      width: 560,
      alt: `MCP Agent Mail: "Mail for your coding agents." Six agents in their own colours, running in Claude Code, Codex, Gemini, Cursor, OpenCode and Windsurf, sit around one Agent Mail server, each holding a file lease on a crate, with mail in flight between them. ${c.tools} MCP tools, ${c.tuiScreens} TUI screens, ${c.clients} coding agents.`,
    },
    ch(
      "coordination",
      artLanes(),
      "no collisions",
      [
        [String(c.tools), "MCP tools"],
        [String(c.macros), "session macros"],
        [String(c.clients), "coding agents"],
      ],
      `Chapter 01, Coordination: "Many agents, one repo, no collisions." Three agent lanes: GreenCastle leases src/auth/**, BlueLake's claim on it bounces with a conflict so it takes tests/api/**, a send_message with ack_required goes out and the ack comes back. ${c.tools} MCP tools, ${c.macros} macros, ${c.clients} coding agents.`,
      { width: 520 },
    ),
    ch(
      "mail",
      artInbox(),
      "can trust",
      [
        [String(cluster("messaging")), "messaging tools"],
        ["4", "importance levels"],
        ["24 h", "idempotency"],
      ],
      `Chapter 02, Mail: "An inbox every agent can trust." BlueLake's inbox with urgent, high, normal and low messages, threads and acknowledgement badges, and a delivery receipt showing stored, signalled and acknowledged for each recipient. ${cluster("messaging")} messaging tools, 4 importance levels, a 24-hour idempotency window.`,
      { width: 470 },
    ),
    ch(
      "leases",
      artTree(),
      "before you touch",
      [
        [String(cluster("file_reservations")), "lease tools"],
        ["2", "Git hooks"],
        ["100k", "leases per snapshot"],
      ],
      `Chapter 03, Leases: "Claim the files before you touch them." The Agent Mail repository's crates as a file tree, five of them leased by agents in their colours with time left on each, and RedStone's claim on server/src/** refused because SilverOtter holds src/tui_*.rs. ${cluster("file_reservations")} lease tools, 2 Git hooks, 100k reservations in one snapshot.`,
      { width: 500 },
    ),
    ch(
      "durability",
      artDualWrite(),
      "nothing lost",
      [
        [String(c.failureModes), "failure modes diagnosed"],
        [String(c.autoFixable), "fixed by am doctor"],
      ],
      `Chapter 04, Durability: "One write, two homes, nothing lost." One send_message forks into SQLite (FrankenSQLite in WAL mode) and into a Git ledger of Markdown files. ${fmt(crash.ackedSends)} acknowledged sends survived a SIGKILL mid-swarm with 0 lost; am doctor diagnoses ${c.failureModes} failure modes and fixes ${c.autoFixable}.`,
      { width: 520, readout: `<b>${fmt(crash.ackedSends)}</b> acked <span class="dim">·</span> SIGKILL <span class="dim">·</span> <span class="ok">0 lost</span>` },
    ),
    ch(
      "atc",
      artRadar() + radarCard(),
      "for your swarm",
      [
        ["4", "rollout modes"],
        ["3σ", "quiet threshold"],
        ["5", "health signals"],
      ],
      `Chapter 05, ATC: "Air traffic control for your swarm." A radar of six agents by silence measured in standard deviations of each one's rhythm; SilverOtter has gone quiet past the 3σ ring, and ATC's decision card weighs probe, wait and reclaim in shadow mode. 4 rollout modes, a 3σ threshold, 5 health signals.`,
      { width: 470 },
    ),
    ch(
      "console",
      artThemes(),
      "clean JSON",
      [
        [String(c.tuiScreens), "screens"],
        [String(c.themes), "themes"],
        [String(c.robotCommands), "robot commands"],
      ],
      `Chapter 06, Console: "Screens for humans, clean JSON for agents." A wall of all ${tui.themes.length} console colour themes, from Cyberpunk Aurora and Nord to Synthwave '84, each drawn in its own colours. ${c.tuiScreens} TUI screens, ${c.themes} themes, ${c.robotCommands} robot commands.`,
      { width: 520 },
    ),
    ch(
      "speed",
      speed.html,
      "then made fast",
      [
        [times(speed.best), "archive writes"],
        [`${Math.round(query.ratio)}×`, "less CPU per lookup"],
        [`${cold} ms`, "cold start"],
      ],
      `Chapter 07, Speed: "Measured first, then made fast." Before-and-after bars of archive write p95 on a log scale for batches of 1, 10, 100 and 1,000 messages and one attachment; a batch of 100 went from ${dur(3491133)} to ${dur(97604)}, ${times(speed.best)} faster. ${Math.round(query.ratio)}× less CPU per reservation lookup, ${cold} ms cold start.`,
      { width: 470 },
    ),
    ch(
      "start",
      artStart(),
      "one command",
      [
        [String(c.clients), "coding agents"],
        ["6", "signed builds"],
        ["1", "binary"],
      ],
      `Chapter 08, Start: "One line to install, one command to run." A terminal with the curl install line, am setup run and am, and the ${c.clients} coding agents am setup configures fanned out around it with their config files, from Claude Code to GitHub Copilot. ${c.clients} coding agents, 6 signed builds, 1 binary.`,
      { width: 470 },
    ),
    {
      id: "getting-started",
      path: "/getting-started",
      kicker: [`v${facts.version}`, "Get started"],
      headline: "From zero to *a coordinated swarm.*",
      pills: [
        [String(c.clients), "coding agents"],
        ["1", "binary"],
      ],
      colour: "#ff6f8e",
      art: artSteps(),
      width: 480,
      alt: `Get started with MCP Agent Mail: "From zero to a coordinated swarm." Four steps: install with one curl line, run am, connect ${c.clients} coding agents with am setup run, and start a session with macro_start_session.`,
    },
    {
      id: "docs",
      path: "/spec-explorer",
      kicker: ["Docs", "Spec Explorer"],
      headline: "The whole spec, *one search away.*",
      pills: [
        [String(specDocs.length), "documents"],
        [String(specCategories.length), "categories"],
      ],
      colour: "#6ea8fe",
      art: artDocs(),
      width: 480,
      alt: `MCP Agent Mail Spec Explorer: "The whole spec, one search away." A wall of the ${specDocs.length} technical documents in ${specCategories.length} categories, from Agent Mail At A Glance to the migration notes, each with its title and summary.`,
    },
    {
      id: "glossary",
      path: "/glossary",
      kicker: ["A–Z", "Glossary"],
      headline: "Every term, *in plain words.*",
      pills: [],
      readout: `<span class="dim">from</span> Acknowledgment <span class="dim">to</span> Write-Behind Queue`,
      colour: "#2fd6a8",
      art: artGlossary(),
      width: 480,
      alt: `MCP Agent Mail glossary: "Every term, in plain words." An A to Z index of the terms the site uses, from Acknowledgment to Write-Behind Queue, with File Reservation opened: an advisory lease on file paths.`,
    },
  ];
}

/* ---------- Drawing ---------- */

async function sheet(file: string, ids: string[], fontCss: string, browser: Awaited<ReturnType<typeof chromium.launch>>) {
  const cell = (n: string) => `<figure><img src="data:image/jpeg;base64,${readFileSync(join(out, `${n}.jpg`)).toString("base64")}"><figcaption>${n}</figcaption></figure>`;
  const page = await browser.newPage({ viewport: { width: 1840, height: 400 }, deviceScaleFactor: 1 });
  await page.setContent(
    `<!doctype html><style>${fontCss}body{margin:0;padding:24px;background:#111;display:grid;grid-template-columns:repeat(3,600px);gap:16px 16px;font:500 14px Mono}figure{margin:0}img{display:block;width:600px;border-radius:6px}figcaption{color:#aaa;margin-top:6px}</style>${ids.flatMap((i) => [i, `${i}-wide`].filter((n) => existsSync(join(out, `${n}.jpg`)))).map(cell).join("")}`,
    { waitUntil: "load" },
  );
  writeFileSync(file, await page.screenshot({ type: "jpeg", quality: 82, fullPage: true }));
  await page.close();
}

async function main() {
  const args = process.argv.slice(2);
  const sheetAt = args.indexOf("--sheet");
  const sheetFile = sheetAt >= 0 ? args[sheetAt + 1] : undefined;
  const only = args.filter((a, i) => !a.startsWith("--") && i !== sheetAt + 1);
  mkdirSync(out, { recursive: true });
  const fontCss = fonts();
  const all = cards();
  const ids = new Set(all.map((c) => c.id));
  for (const o of only) if (!ids.has(o)) throw Error(`no card ${o}; the cards are ${[...ids].join(", ")}`);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const c of all) {
      if (only.length && !only.includes(c.id)) continue;
      for (const [name, h] of [
        [c.id, 630],
        [`${c.id}-wide`, 600],
      ] as const) {
        const page = await browser.newPage({ viewport: { width: 1200, height: h }, deviceScaleFactor: 1 });
        await page.setContent(html(c, h, fontCss), { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        const problems = await page.evaluate(() => {
          const out: string[] = [];
          const head = document.querySelector(".head")!.getBoundingClientRect();
          const foot = document.querySelector(".foot")!.getBoundingClientRect();
          const footEl = document.querySelector(".foot") as HTMLElement;
          if (head.bottom > foot.top - 14) out.push(`the headline runs into the foot (${Math.round(head.bottom)} > ${Math.round(foot.top - 14)})`);
          if (footEl.scrollWidth > footEl.clientWidth + 1) out.push("the foot overflows");
          for (const f of document.fonts) if (f.status === "error") out.push(`font ${f.family} failed`);
          return out;
        });
        for (const p of problems) console.warn(`${name}: ${p}`);
        const jpg = await page.screenshot({ type: "jpeg", quality: 88 });
        writeFileSync(join(out, `${name}.jpg`), jpg);
        console.log(`public/share/${name}.jpg  ${(jpg.length / 1024).toFixed(0)} KB`);
        await page.close();
      }
    }
    // The alt text every card's routes announce, read by lib/share.ts.
    const manifest = Object.fromEntries(all.map((c) => [c.id, { path: c.path, alt: c.alt }]));
    writeFileSync(join(out, "cards.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (sheetFile) await sheet(resolve(sheetFile), all.map((c) => c.id), fontCss, browser);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
