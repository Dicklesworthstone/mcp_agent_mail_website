/**
 * Draws the share cards for mcpagentmail.com: one for the home page, one per chapter, and one each
 * for the getting-started, docs and glossary pages, each at 1200×630 for Open Graph and 1200×600
 * for X. A card is a large headline in the site's type beside a picture drawn from the product's
 * own data (lib/facts.ts, data/*.json, lib/content.ts, lib/spec-docs.ts), with a few real numbers
 * in chips, the mark and the domain. Every number on a card is one the site shows too.
 *
 * Each card is an HTML page with inline SVG, set in Inter and JetBrains Mono (inlined, since a page
 * set from a string cannot load files) and screenshotted by headless Chrome. Writes
 * public/share/<id>.jpg and <id>-wide.jpg, and public/share/cards.json, the alt text lib/share.ts
 * gives each card's opengraph-image and twitter-image routes. A full run also draws the mark as
 * the site's icons: public/share/icon.png (served by app/icon.tsx) and app/apple-icon.png.
 *
 *   bun scripts/share-cards.ts                    every card
 *   bun scripts/share-cards.ts mail speed         only these cards
 *   bun scripts/share-cards.ts --sheet <file.jpg> and a contact sheet of every card on disk
 *
 * The fonts come from @fontsource-variable (in this repo's node_modules, FONTSOURCE_DIR, or a
 * sibling frankenscipy checkout), else from the files next/font downloaded into .next.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { chapters, glossaryTerms, siteConfig } from "../lib/content";
import { clients, facts, fmt, perf, tui } from "../lib/facts";
import { specCategories, specDocs } from "../lib/spec-docs";
import synced from "../public/spec-docs/current/sync.json";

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
/** A hex colour mixed toward white by k. */
const tint = (hex: string, k: number) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, "0")).join("")}`;
};
/** A ratio as the speed chapter writes it: 35.77 → "36×", 4.76 → "4.8×". */
const times = (r: number) => `${r >= 10 ? Math.round(r) : r.toFixed(1)}×`;
/** Microseconds as the site writes durations: 97604 → "97.6 ms", 3491133 → "3.49 s". */
const dur = (us: number) => {
  const [v, u] = us >= 1e6 ? [us / 1e6, "s"] : us >= 1e3 ? [us / 1e3, "ms"] : [us, "µs"];
  return `${Number(v.toPrecision(3))} ${u}`;
};

/* ---------- The site's colours (app/globals.css) ---------- */

const INK = "#05080d";
/** The live lab's cards (components/home/lab.tsx), each running Agent Mail's Rust in the browser. */
const LIVE_DEMOS = [...readFileSync(join(root, "components/home/lab.tsx"), "utf8").matchAll(/^ {10}<[A-Z]\w+ \/>$/gm)].length;
if (LIVE_DEMOS < 1) throw Error("no cards found in components/home/lab.tsx; the home card counts them by their <Card /> lines");
/** Agents keep one colour everywhere they appear (--a-*). */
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
/** The chapters' spectrum, --spectrum. */
const SPECTRUM = "linear-gradient(90deg,#6ea8fe,#3ccbe6 15%,#2fd6a8 30%,#7bd96b 45%,#f8c24a 62%,#ffa14a 76%,#ff8a5c 88%,#ff6f8e)";
/** The hero's one gradient phrase, `.d1 em.g`. */
const HERO_GRADIENT = "linear-gradient(96deg,#6ea8fe 0%,#3ccbe6 30%,#f8c24a 72%,#ffa14a 100%)";

const chapter = (id: string) => {
  const i = chapters.findIndex((c) => c.id === id);
  if (i < 0) throw Error(`no chapter ${id} in lib/content.ts`);
  return { ...chapters[i]!, number: String(i + 1).padStart(2, "0") };
};
const cluster = (id: string) => {
  const c = facts.clusters.find((x) => x.id === id);
  if (!c) throw Error(`no tool cluster ${id} in data/facts.json`);
  return c.count;
};
const agentColour = (name: string) => {
  const c = AGENT[name];
  if (!c) throw Error(`no colour for agent ${name}`);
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
    // Both families or neither: a card set in a fallback face for one of them would pass unnoticed.
    const sans = faces(readFileSync(inter, "utf8"), inter, "Inter Variable", "Inter");
    const code = faces(readFileSync(mono, "utf8"), mono, "JetBrains Mono Variable", "Mono");
    if (sans && code) return sans + code;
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
const markBody = (id: string) =>
  `<defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6ea8fe"/><stop offset=".5" stop-color="#3ccbe6"/><stop offset="1" stop-color="#f8c24a"/></linearGradient></defs><rect x="3" y="8" width="24" height="18" rx="3.5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M4.5 10.2 15 18.4l10.5-8.2" fill="none" stroke="url(#${id})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="27" cy="7.5" r="4.2" fill="#ffa14a" stroke="${INK}" stroke-width="2"/>`;
const mark = (id: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${markBody(id)}</svg>`;

/** A sealed envelope `w` wide centred on (x, y), outlined in `c`. */
const envelope = (x: number, y: number, w: number, c: string, glow = true) => {
  const h = w * 0.7;
  const s = Math.max(1.5, w / 14);
  return `<g transform="translate(${f1(x - w / 2)} ${f1(y - h / 2)})"${glow ? ' filter="url(#glow)"' : ""}><rect width="${f1(w)}" height="${f1(h)}" rx="${f1(w * 0.14)}" fill="#0b121c" stroke="${c}" stroke-width="${f1(s)}"/><path d="M${f1(w * 0.12)} ${f1(h * 0.2)}L${f1(w / 2)} ${f1(h * 0.56)}L${f1(w * 0.88)} ${f1(h * 0.2)}" fill="none" stroke="${c}" stroke-width="${f1(s)}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
};
/** A tick `s` px across with its top-left at (x, y). */
const tick = (x: number, y: number, s: number, c: string, w = 2) =>
  `<path d="M${f1(x)} ${f1(y + s * 0.55)}L${f1(x + s * 0.38)} ${f1(y + s * 0.9)}L${f1(x + s)} ${f1(y + s * 0.15)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x: number, y: number, s: number, c: string, w = 2.2) =>
  `<path d="M${f1(x)} ${f1(y)}L${f1(x + s)} ${f1(y + s)}M${f1(x + s)} ${f1(y)}L${f1(x)} ${f1(y + s)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
/** A padlock 10 × 11 at (x, y), scaled by `k`. */
const lock = (x: number, y: number, c: string, k = 1) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k})"><path d="M2.6 5.2V3.7a2.4 2.4 0 0 1 4.8 0v1.5" fill="none" stroke="${c}" stroke-width="1.5"/><rect x="1" y="5" width="8" height="6.2" rx="1.5" fill="${c}"/></g>`;
/** The same glyphs inline, for text set in HTML. */
const iTick = (c: string, s = 14) => `<svg class="ig" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${tick(1.5, 1, s - 3, c, 2.2)}</svg>`;
const iCross = (c: string, s = 12) => `<svg class="ig" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${cross(2, 2, s - 4, c, 2.2)}</svg>`;
const dot = (c: string) => `<i class="dot" style="background:${c}"></i>`;

/** The filters every SVG picture shares. */
const FILTERS = `<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="bloom" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="18"/></filter>`;
/** The 1200×630 frame an SVG picture is drawn in. */
const frame = (body: string, defs = "") => `<svg viewBox="0 0 1200 630" width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs>${FILTERS}${defs}</defs>${body}</svg>`;

/* ---------- Pictures ---------- */

/**
 * The leases the Rust repository's README tells agents to take, one area each
 * (mcp_agent_mail_rust README.md:1227-1234, the "Reserve glob" table), given to the six agents.
 */
const REPO_LEASES: { agent: string; glob: string }[] = [
  { agent: "GreenCastle", glob: "crates/mcp-agent-mail-core/src/**" },
  { agent: "BlueLake", glob: "crates/mcp-agent-mail-db/src/**" },
  { agent: "GoldFox", glob: "crates/mcp-agent-mail-storage/src/**" },
  { agent: "PurpleBear", glob: "crates/mcp-agent-mail-tools/src/**" },
  { agent: "SilverOtter", glob: "crates/mcp-agent-mail-server/src/tui_*.rs" },
  { agent: "RedStone", glob: "crates/mcp-agent-mail-cli/src/**" },
];
const shortGlob = (g: string) => g.replace(/^crates\/mcp-agent-mail-/, "");

/**
 * The swarm: six agents in their colours around the one server, each holding the lease the
 * README gives its area, with mail in flight between them through the server.
 */
function artSwarm() {
  const [cx, cy, R] = [935, 338, 190];
  const pos = REPO_LEASES.map((l, i) => {
    const a = ((-90 + 60 * i) * Math.PI) / 180;
    return { ...l, c: agentColour(l.agent), x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), ux: Math.cos(a), uy: Math.sin(a) };
  });
  let defs = `<linearGradient id="hubline" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#6ea8fe"/><stop offset=".5" stop-color="#3ccbe6"/><stop offset="1" stop-color="#ffa14a"/></linearGradient>`;
  let s = "";
  // Rings around the server, then a spoke to every agent.
  s += `<circle cx="${cx}" cy="${cy}" r="300" fill="none" stroke="rgb(190 210 235 / .06)" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="122" fill="none" stroke="rgb(190 210 235 / .12)" stroke-width="1.2" stroke-dasharray="3 6"/>`;
  pos.forEach((p, i) => {
    const [x1, y1, x2, y2] = [cx + p.ux * 64, cy + p.uy * 64, p.x - p.ux * 36, p.y - p.uy * 36];
    defs += `<linearGradient id="sp${i}" gradientUnits="userSpaceOnUse" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"><stop offset="0" stop-color="${p.c}" stop-opacity=".1"/><stop offset="1" stop-color="${p.c}" stop-opacity=".6"/></linearGradient>`;
    s += `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="url(#sp${i})" stroke-width="2"/>`;
  });
  // Mail in flight, sender to recipient through the server: the envelope a quarter of the way
  // along with a trail behind it in the sender's colour, and the rest of its route dotted.
  const mail: [number, number][] = [
    [0, 2],
    [1, 4],
    [3, 0],
    [5, 1],
  ];
  mail.forEach(([a, b], k) => {
    const [A, B] = [pos[a]!, pos[b]!];
    const P0 = { x: A.x - A.ux * 36, y: A.y - A.uy * 36 };
    const P2 = { x: B.x - B.ux * 36, y: B.y - B.uy * 36 };
    const q = (u: number) => ({ x: (1 - u) ** 2 * P0.x + 2 * (1 - u) * u * cx + u * u * P2.x, y: (1 - u) ** 2 * P0.y + 2 * (1 - u) * u * cy + u * u * P2.y });
    const t = 0.24;
    const e = q(t);
    const path = (u0: number, u1: number) => `M${Array.from({ length: 17 }, (_, i) => q(u0 + ((u1 - u0) * i) / 16)).map((p) => `${f1(p.x)} ${f1(p.y)}`).join("L")}`;
    defs += `<linearGradient id="tr${k}" gradientUnits="userSpaceOnUse" x1="${f1(P0.x)}" y1="${f1(P0.y)}" x2="${f1(e.x)}" y2="${f1(e.y)}"><stop offset="0" stop-color="${A.c}" stop-opacity="0"/><stop offset="1" stop-color="${A.c}" stop-opacity="1"/></linearGradient>`;
    s += `<path d="${path(t, 1)}" fill="none" stroke="${A.c}" stroke-opacity=".35" stroke-width="1.6" stroke-dasharray="1 6" stroke-linecap="round"/>`;
    s += `<path d="${path(0, t)}" fill="none" stroke="url(#tr${k})" stroke-width="3.2" stroke-linecap="round"/>`;
    s += envelope(e.x, e.y, 32, A.c);
  });
  // The server.
  s += `<circle cx="${cx}" cy="${cy}" r="76" fill="#3ccbe6" opacity=".2" filter="url(#bloom)"/><rect x="${cx - 56}" y="${cy - 56}" width="112" height="112" rx="28" fill="#0a111b" stroke="url(#hubline)" stroke-width="2.4"/><svg x="${cx - 38}" y="${cy - 40}" width="76" height="76" viewBox="0 0 32 32" overflow="visible">${markBody("hubmark")}</svg>`;
  s += `<text x="${cx + 70}" y="${cy + 5}" class="m12 faint lab">127.0.0.1:8765</text>`;
  // The agents, each with its lease.
  for (const p of pos) {
    const [w, h] = [184, 62];
    const [x, y] = [p.x - w / 2, p.y - h / 2];
    s += `<rect x="${f1(x)}" y="${f1(y)}" width="${w}" height="${h}" rx="15" fill="rgb(9 14 22 / .95)" stroke="${alpha(p.c, 0.55)}" stroke-width="1.4"/><circle cx="${f1(x + 21)}" cy="${f1(y + 22)}" r="6" fill="${p.c}" filter="url(#glow)"/><text x="${f1(x + 35)}" y="${f1(y + 28.5)}" class="nm">${p.agent}</text>${lock(x + 16, y + 37, p.c, 1)}<text x="${f1(x + 33)}" y="${f1(y + 47)}" class="m12" fill="${tint(p.c, 0.3)}">${esc(shortGlob(p.glob))}</text>`;
  }
  return frame(s, defs);
}

/**
 * A session on three lanes, one per agent, time running right, after the README's protocol flow
 * (mcp_agent_mail_rust README.md:1357-1390, and its FEAT-123 thread at :125-166): GreenCastle
 * leases src/auth/**; BlueLake's claim on it bounces, so it takes tests/api/**; mail goes out with
 * ack_required, the ack comes back, and the lease is released.
 */
function artLanes() {
  const lanes = [
    { agent: "GreenCastle", program: "claude-code", y: 150 },
    { agent: "BlueLake", program: "codex-cli", y: 290 },
    { agent: "PurpleBear", program: "gemini-cli", y: 420 },
  ];
  const [x0, x1] = [176, 770];
  const Y = (i: number) => lanes[i]!.y;
  const col = (i: number) => agentColour(lanes[i]!.agent);
  let s = "";
  for (const [i, l] of lanes.entries()) {
    s += `<path d="M${x0} ${l.y}H${x1}" stroke="${alpha(col(i), 0.3)}" stroke-width="2"/>`;
    s += `<rect x="0" y="${l.y - 31}" width="158" height="62" rx="14" fill="rgb(9 14 22 / .96)" stroke="${alpha(col(i), 0.6)}" stroke-width="1.4"/><circle cx="21" cy="${l.y - 9}" r="6" fill="${col(i)}" filter="url(#glow)"/><text x="35" y="${l.y - 3}" class="nm" style="font-size:17px">${l.agent}</text><text x="16" y="${l.y + 19}" class="m12 faint">${l.program}</text>`;
  }
  /** A lease: a glowing tube along the holder's lane from a to b, its glob above or below it. */
  const tube = (i: number, a: number, b: number, glob: string, below = false, lx = a + 18) => {
    const [c, y] = [col(i), Y(i)];
    return `<rect x="${a}" y="${y - 9}" width="${b - a}" height="18" rx="9" fill="${alpha(c, 0.16)}" stroke="${alpha(c, 0.6)}" stroke-width="1.3"/><path d="M${a + 12} ${y}H${b - 10}" stroke="${c}" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/><circle cx="${a}" cy="${y}" r="10" fill="${INK}" stroke="${c}" stroke-width="2.6"/>${tick(a - 5, y - 5, 10, c, 2.2)}${lock(lx, below ? y + 18 : y - 32, c, 1.1)}<text x="${lx + 17}" y="${below ? y + 30 : y - 20}" class="m13" fill="${tint(c, 0.3)}">${glob}</text>`;
  };
  s += tube(0, 210, 720, "src/auth/** · exclusive · 1 h");
  s += tube(1, 400, x1 + 12, "tests/api/** · exclusive", true, 490);
  s += tube(2, 250, x1 + 12, "docs/** · shared");
  // BlueLake's claim on src/auth/** bounces off GreenCastle's lease.
  const bx = 292;
  s += `<path d="M${bx} ${Y(1) - 14}V${Y(0) + 12}" stroke="${REFUSE}" stroke-width="2" stroke-dasharray="4 4"/>`;
  s += `<circle cx="${bx}" cy="${Y(1)}" r="13" fill="rgb(40 12 18)" stroke="${REFUSE}" stroke-width="2.4" filter="url(#glow)"/>${cross(bx - 5.5, Y(1) - 5.5, 11, REFUSE, 2.6)}`;
  s += `<text x="${bx - 12}" y="${Y(1) + 36}" class="m13" fill="#ffb3bf"><tspan font-weight="700" fill="${REFUSE}">CONFLICT</tspan> src/auth/**</text><text x="${bx - 12}" y="${Y(1) + 55}" class="m12" fill="#ff98a8">reserved by GreenCastle</text>`;
  // Mail: send_message down to BlueLake, the ack back up.
  const arc = (xa: number, ya: number, xb: number, yb: number, c: string, bend: number) =>
    `<path d="M${xa} ${ya}Q${(xa + xb) / 2 + bend} ${(ya + yb) / 2} ${xb} ${yb}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
  const mid = (Y(0) + Y(1)) / 2;
  const sx = 500;
  s += arc(sx, Y(0) + 10, sx + 40, Y(1) - 13, col(0), -30) + `<path d="M${sx + 33} ${Y(1) - 22}l7 9 5-10" fill="none" stroke="${col(0)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<circle cx="${sx}" cy="${Y(0)}" r="7" fill="${col(0)}"/>` + envelope(sx + 6, mid - 6, 36, col(0));
  s += `<text x="${sx - 22}" y="${mid - 10}" text-anchor="end" class="m13 white">send_message</text><text x="${sx - 22}" y="${mid + 9}" text-anchor="end" class="m12 faint">FEAT-123 · ack_required</text>`;
  const ax = 620;
  s += arc(ax, Y(1) - 10, ax + 26, Y(0) + 13, col(1), 26) + `<path d="M${ax + 19} ${Y(0) + 22}l7-9 5 10" fill="none" stroke="${col(1)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<circle cx="${ax}" cy="${Y(1)}" r="7" fill="${col(1)}"/>`;
  s += `<rect x="${ax + 32}" y="${mid - 2}" width="70" height="28" rx="14" fill="rgb(16 34 24)" stroke="${alpha(OK, 0.65)}"/>${tick(ax + 43, mid + 5, 13, OK, 2.4)}<text x="${ax + 62}" y="${mid + 17}" class="m13" fill="#a6ecc2">ack</text>`;
  // GreenCastle releases its lease.
  s += `<circle cx="720" cy="${Y(0)}" r="9" fill="${INK}" stroke="${col(0)}" stroke-width="2.6"/><text x="720" y="${Y(0) + 32}" text-anchor="middle" class="m12" fill="#8fe3b0">released</text>`;
  return `<div class="tilt lanes"><svg viewBox="0 0 790 520" width="790" height="520"><defs>${FILTERS}</defs>${s}</svg></div>`;
}

/**
 * What BlueLake sees when it checks mail: urgent and ack-required messages first, each in a
 * thread, and the receipt for the one it opened. The four importance levels are
 * mcp-agent-mail-core/src/models.rs:128's; the receipt's three facts per recipient are
 * get_message_delivery_receipt's.
 */
function artInbox() {
  const rows: { imp: "urgent" | "high" | "normal" | "low"; from: string; subject: string; thread: string; ack?: "required" | "done"; open?: boolean }[] = [
    { imp: "urgent", from: "HumanOverseer", subject: "Rebase before you push", thread: "ops", ack: "required" },
    { imp: "high", from: "GreenCastle", subject: "Starting auth refactor", thread: "FEAT-123", ack: "required", open: true },
    { imp: "normal", from: "GoldFox", subject: "tests/api is green on my side", thread: "FEAT-123", ack: "done" },
    { imp: "normal", from: "PurpleBear", subject: "Re: docs for build slots", thread: "FEAT-130" },
    { imp: "low", from: "SilverOtter", subject: "Nightly bench numbers", thread: "perf" },
  ];
  const IMP = { urgent: REFUSE, high: WARN, normal: "#3ccbe6", low: "#94a1b3" };
  const list = rows
    .map(
      (r) =>
        `<div class="ib-row${r.open ? " open" : ""}"><span class="imp" style="--c:${IMP[r.imp]}">${r.imp}</span><span class="who">${dot(AGENT[r.from] ?? "#e9eef6")}${r.from}</span><span class="subj">${esc(r.subject)}</span><span class="thr">${r.thread}</span>${
          r.ack === "required" ? `<span class="ack req">ack</span>` : r.ack === "done" ? `<span class="ack done">${iTick(OK, 12)}acked</span>` : `<span></span>`
        }</div>`,
    )
    .join("");
  const step = (label: string, done: boolean) => `<span class="rc-step${done ? " done" : ""}">${done ? iTick(OK, 13) : "<i></i>"}${label}</span>`;
  const receipt = `<div class="rc"><p class="rc-head"><span>get_message_delivery_receipt</span><em>Starting auth refactor</em></p>
<div class="rc-row"><span class="who">${dot(agentColour("BlueLake"))}BlueLake</span>${step("stored", true)}${step("signalled", true)}${step("acknowledged", true)}</div>
<div class="rc-row"><span class="who">${dot(agentColour("PurpleBear"))}PurpleBear<em>cc</em></span>${step("stored", true)}${step("signalled", true)}${step("acknowledged", false)}</div></div>`;
  return `<div class="tilt inbox"><div class="panel"><p class="p-head"><span>fetch_inbox</span><span class="who">${dot(agentColour("BlueLake"))}BlueLake</span><em>urgent and ack-required first</em></p>${list}</div>${receipt}</div>`;
}

/**
 * The Rust repository's crates as a file tree (data/facts.json crates), each with a bar for its
 * lines of source, lit by the leases the README assigns (REPO_LEASES) with the time left on each,
 * and one claim that bounces: crates/…-server/src/** overlaps SilverOtter's src/tui_*.rs, and
 * globs conflict in either direction.
 */
function artTree() {
  const crates = [...facts.crates].sort((a, b) => a.name.localeCompare(b.name));
  const max = Math.max(...crates.map((c) => c.lines));
  // Minutes left of each hour-long lease.
  const left: Record<string, number> = { GreenCastle: 52, BlueLake: 37, GoldFox: 26, PurpleBear: 44, SilverOtter: 18, RedStone: 9 };
  const ring = (col: string, f: number) => {
    const a = 2 * Math.PI * f;
    const [ex, ey] = [10 + 8 * Math.sin(a), 10 - 8 * Math.cos(a)];
    return `<svg class="ig" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="${alpha(col, 0.22)}" stroke-width="3"/><path d="M10 2A8 8 0 ${f > 0.5 ? 1 : 0} 1 ${f1(ex)} ${f1(ey)}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/></svg>`;
  };
  let rows = "";
  crates.forEach((c, i) => {
    const lease = REPO_LEASES.find((l) => l.glob.startsWith(`crates/${c.name}/`));
    const name = c.name === "mcp-agent-mail" ? "mcp-agent-mail" : c.name.replace(/^mcp-agent-mail-/, "");
    const w = Math.max(2, Math.round(Math.sqrt(c.lines / max) * 100));
    const col = lease ? agentColour(lease.agent) : "";
    const sub = lease ? lease.glob.slice(`crates/${c.name}/`.length) : "";
    rows += `<div class="tr${lease ? " held" : ""}"${lease ? ` style="--c:${col}"` : ""}><span class="tw">${i === crates.length - 1 ? "└─" : "├─"}</span><span class="tn">${esc(name)}${sub ? `<em>/${esc(sub)}</em>` : "/"}</span><span class="tb"><i style="width:${w}%"></i></span>${
      lease ? `<span class="th">${lease.agent}</span><span class="tt">${ring(col, left[lease.agent]! / 60)}${left[lease.agent]}m</span>` : "<span></span><span></span>"
    }</div>`;
    if (c.name === "mcp-agent-mail-server")
      rows += `<div class="tr no"><span class="tw"></span><span class="tn"><b>RedStone</b> asks for <em>server/src/**</em></span><span class="tno">${iCross(REFUSE, 12)}<b>CONFLICT</b> held by SilverOtter</span></div>`;
  });
  const held = crates.filter((c) => REPO_LEASES.some((l) => l.glob.startsWith(`crates/${c.name}/`))).length;
  return `<div class="tilt tree"><div class="panel"><p class="p-head"><span>crates/</span><em>${held} leases held · bars: lines of source</em></p>${rows}</div></div>`;
}

/**
 * One send, two homes: the message lands in SQLite for fast reads and in the project's Git archive
 * as Markdown, with inbox and outbox copies (the storage layout in README.md:1806-1822). Below,
 * the crash test (data/perf.json crashDurability): acknowledged sends before a SIGKILL mid-swarm,
 * and none missing after the restart.
 */
function artDualWrite() {
  const run = perf.crashDurability.runs.find((r) => r.ackedSends === 8090);
  if (!run || run.lostAfterRestart !== 0) throw Error("data/perf.json crashDurability no longer has the 8,090-send run the durability chapter quotes");
  const c = "#7bd96b";
  const [ex, ey] = [632, 318];
  let s = envelope(ex, ey, 60, "#fff") + `<text x="${ex}" y="${ey + 48}" text-anchor="middle" class="m13 soft lab">send_message</text>`;
  const fork = (y: number) =>
    `<path d="M${ex + 36} ${ey}C${ex + 96} ${ey} ${ex + 70} ${y} ${ex + 124} ${y}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" filter="url(#glow)"/><path d="M${ex + 117} ${y - 6}l8 6-8 6" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += fork(196) + fork(410);
  const row = (cells: string[], head = false) => `<div class="db-r${head ? " h" : ""}">${cells.map((x) => `<span>${x}</span>`).join("")}</div>`;
  const db = `<div class="home db"><p class="home-h"><svg class="ig" width="20" height="22" viewBox="0 0 20 22"><ellipse cx="10" cy="4.5" rx="8" ry="3.2" fill="none" stroke="${c}" stroke-width="1.6"/><path d="M2 4.5v13c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-13M2 11c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2" fill="none" stroke="${c}" stroke-width="1.6"/></svg><b>SQLite</b><em>FrankenSQLite · WAL · fast reads</em></p>${row(["id", "thread", "from", "to", ""], true)}${row([
    "1482",
    "FEAT-123",
    `${dot(agentColour("GreenCastle"))}GreenCastle`,
    `${dot(agentColour("BlueLake"))}BlueLake`,
    iTick(OK, 12),
  ])}${row(["1481", "FEAT-123", `${dot(agentColour("GoldFox"))}GoldFox`, `${dot(agentColour("BlueLake"))}BlueLake`, iTick(OK, 12)])}</div>`;
  const git = `<div class="home git"><p class="home-h"><svg class="ig" width="20" height="22" viewBox="0 0 20 22"><circle cx="6" cy="4" r="2.6" fill="none" stroke="${c}" stroke-width="1.6"/><circle cx="6" cy="18" r="2.6" fill="none" stroke="${c}" stroke-width="1.6"/><circle cx="15" cy="8" r="2.6" fill="none" stroke="${c}" stroke-width="1.6"/><path d="M6 6.6v8.8M15 10.6c0 3.4-9 2.4-9 4.8" fill="none" stroke="${c}" stroke-width="1.6"/></svg><b>Git</b><em>Markdown you can diff and blame</em></p>${[
    "messages/2026/10/1482.md",
    "agents/BlueLake/inbox/2026/10/1482.md",
    "agents/GreenCastle/outbox/2026/10/1482.md",
  ]
    .map((f) => `<p class="gf"><b>+</b>${esc(f)}</p>`)
    .join("")}</div>`;
  const seal = `<div class="seal"><b>${fmt(run.ackedSends)}</b><span>acked sends<br>SIGKILL mid-swarm</span><i></i><b class="z">0</b><span>lost after<br>the restart</span></div>`;
  return frame(s) + db + git + seal;
}

/**
 * ATC's view of the swarm: each agent's distance from the centre is its silence in standard
 * deviations of its own rhythm. Past 3σ (AM_ATC_SUSPICION_K, README.md:1655) an agent is
 * suspected; ATC weighs probing, waiting and reclaiming, and in shadow mode, the default, only
 * writes down what it would do.
 */
function artRadar() {
  const [cx, cy, R] = [826, 332, 226];
  const c = "#f8c24a";
  const r = (sigma: number) => (sigma / 4) * R;
  let s = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="rgb(248 194 74 / .035)" stroke="${alpha(c, 0.3)}" stroke-width="1.4"/>`;
  for (const k of [1, 2]) s += `<circle cx="${cx}" cy="${cy}" r="${f1(r(k))}" fill="none" stroke="rgb(190 210 235 / .13)" stroke-width="1.2"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${f1(r(3))}" fill="none" stroke="${c}" stroke-opacity=".8" stroke-width="2" stroke-dasharray="7 6"/>`;
  s += `<path d="M${cx - R} ${cy}H${cx + R}M${cx} ${cy - R}V${cy + R}" stroke="rgb(190 210 235 / .08)" stroke-width="1.2"/>`;
  for (const k of [1, 2, 3]) s += `<text x="${f1(cx - 9)}" y="${f1(cy + r(k) - 7)}" text-anchor="end" class="m12 lab" fill="${k === 3 ? c : "#7a8799"}">${k}σ</text>`;
  // The sweep: a fan of thin wedges, brightest at its leading edge.
  const lead = -40;
  for (let i = 0; i < 48; i++) {
    const [a0, a1] = [lead - 72 + (72 * i) / 48, lead - 72 + (72 * (i + 1)) / 48].map((d) => (d * Math.PI) / 180) as [number, number];
    s += `<path d="M${cx} ${cy}L${f1(cx + R * Math.cos(a0))} ${f1(cy + R * Math.sin(a0))}A${R} ${R} 0 0 1 ${f1(cx + R * Math.cos(a1))} ${f1(cy + R * Math.sin(a1))}Z" fill="${c}" opacity="${((0.24 * (i + 1)) / 48).toFixed(3)}"/>`;
  }
  const la = (lead * Math.PI) / 180;
  s += `<path d="M${cx} ${cy}L${f1(cx + R * Math.cos(la))} ${f1(cy + R * Math.sin(la))}" stroke="${c}" stroke-width="2.4" filter="url(#glow)"/><circle cx="${cx}" cy="${cy}" r="4" fill="${c}"/>`;
  // The agents: silence in σ and a bearing. Labels sit outward of their blip.
  const blips: [string, number, number][] = [
    ["GreenCastle", 0.75, 200],
    ["BlueLake", 1.3, 148],
    ["PurpleBear", 0.6, 284],
    ["GoldFox", 1.85, 226],
    ["RedStone", 1.15, 18],
    ["SilverOtter", 3.45, -12],
  ];
  for (const [name, sigma, deg] of blips) {
    const a = (deg * Math.PI) / 180;
    const [x, y] = [cx + r(sigma) * Math.cos(a), cy + r(sigma) * Math.sin(a)];
    const col = agentColour(name);
    if (sigma > 3) {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="20" fill="none" stroke="${c}" stroke-width="1.8" opacity=".6"/><circle cx="${f1(x)}" cy="${f1(y)}" r="32" fill="none" stroke="${c}" stroke-width="1.2" opacity=".28"/>`;
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="8" fill="${INK}" stroke="${col}" stroke-width="2.4" stroke-dasharray="3 3"/>`;
      s += `<path d="M${f1(x)} ${f1(y + 20)}V398" stroke="${c}" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="3 4"/>`;
      s += `<text x="${f1(x + 26)}" y="${f1(y - 14)}" class="m13 lab" fill="${col}">${name}</text>`;
    } else {
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="16" fill="${col}" opacity=".28" filter="url(#bloom)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="7" fill="${col}"/>`;
      const right = Math.cos(a) > 0.1;
      s += `<text x="${f1(x + (right ? 14 : -14))}" y="${f1(y + 5)}" ${right ? "" : 'text-anchor="end" '}class="m13 lab" fill="${tint(col, 0.15)}">${name}</text>`;
    }
  }
  const card = `<div class="atc-card"><p class="ac-who"><span class="who">${dot(agentColour("SilverOtter"))}SilverOtter</span><em>3.4σ quiet</em></p><p class="ac-k">cheapest action, by expected loss</p><div class="ac-opt pick"><b>probe</b><span>ask it for a sign of life</span></div><div class="ac-opt"><b>wait</b><span>its files stay held</span></div><div class="ac-opt"><b>reclaim</b><span>release its leases</span></div><p class="ac-mode"><i></i>shadow mode: written down, not sent</p></div>`;
  return frame(s) + card;
}

/** The 42 colour themes (data/tui.json, from frankentui's theme.rs), each a small console window in its own colours. */
function artThemes() {
  const tiles = tui.themes
    .map((t) => {
      const k = (t.colors ?? {}) as Partial<Record<"bg" | "fg" | "accent" | "accent2" | "surface" | "muted" | "success" | "warning" | "error", string>>;
      const fg = k.fg ?? "#ddd";
      const bar = (w: number, c: string | undefined) => `<i style="width:${w}%;background:${c ?? fg}"></i>`;
      return `<figure class="th-tile" style="background:${k.bg ?? "#111"};color:${fg}"><p class="th-top" style="background:${k.surface ?? k.bg ?? "#111"}"><i style="background:${k.error ?? fg}"></i><i style="background:${k.warning ?? fg}"></i><i style="background:${k.success ?? fg}"></i></p><p class="th-l">${bar(58, k.accent)}${bar(22, k.accent2)}</p><p class="th-l">${bar(78, k.muted)}</p><p class="th-l">${bar(34, k.success)}${bar(24, k.warning)}${bar(14, k.error)}</p><figcaption>${esc(t.name)}</figcaption></figure>`;
    })
    .join("");
  return `<div class="tilt themes">${tiles}</div>`;
}

/**
 * The archive write path before and after the batch-write fix (data/perf.json archiveWrite, from
 * tests/artifacts/perf/fix_delta.json): p95 for each batch size on a log scale, the old time a
 * faint bar, the new one bright, and the ratio. Only the rows measured in both phases.
 */
function artSpeed() {
  const rows = perf.archiveWrite.rows.filter((r) => r.remeasured);
  const c = "#ff8a5c";
  const [lo, hi] = [1e3, 2e7];
  const [X0, X1] = [150, 640];
  const X = (us: number) => X0 + ((Math.log10(us) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (X1 - X0);
  const [H, top] = [66, 70];
  const best = Math.max(...rows.map((r) => r.pre.p95 / r.post.p95));
  let s = "";
  for (const [us, label] of [
    [1e3, "1 ms"],
    [1e4, "10 ms"],
    [1e5, "100 ms"],
    [1e6, "1 s"],
    [1e7, "10 s"],
  ] as [number, string][]) {
    const x = X(us);
    s += `<path d="M${f1(x)} ${top - 16}V${top + rows.length * H - 10}" stroke="rgb(190 210 235 / ${us === 1e3 ? 0.32 : 0.1})" stroke-width="1.2"/><text x="${f1(x)}" y="${top + rows.length * H + 12}" text-anchor="middle" class="m12 faint">${label}</text>`;
  }
  s += `<text x="${X0}" y="${top - 30}" class="m12 faint">archive write p95, before and after, log scale</text>`;
  rows.forEach((r, i) => {
    const y = top + i * H;
    const ratio = r.pre.p95 / r.post.p95;
    const win = ratio === best;
    const label = r.point === "single-attachment" ? "1 attachment" : `${fmt(Number(r.point.replace("batch-", "")))} ${r.point === "batch-1" ? "message" : "messages"}`;
    if (win) s += `<rect x="-14" y="${y - 10}" width="${X1 + 96}" height="${H - 6}" rx="14" fill="rgb(255 138 92 / .07)" stroke="rgb(255 138 92 / .3)"/>`;
    s += `<text x="${X0 - 16}" y="${y + 22}" text-anchor="end" class="m13${win ? " white" : " soft"}">${label}</text>`;
    s += `<rect x="${X0}" y="${y + 2}" width="${f1(X(r.pre.p95) - X0)}" height="12" rx="6" fill="rgb(255 138 92 / .2)"/><text x="${f1(X(r.pre.p95) + 8)}" y="${y + 13}" class="m12 faint">${dur(r.pre.p95)}</text>`;
    s += `<rect x="${X0}" y="${y + 20}" width="${f1(X(r.post.p95) - X0)}" height="17" rx="8.5" fill="${c}"${win ? ' filter="url(#glow)"' : ' opacity=".82"'}/><text x="${f1(X(r.post.p95) + 8)}" y="${y + 34}" class="m13" fill="${tint(c, 0.4)}">${dur(r.post.p95)}</text>`;
    s += `<text x="${X1 + 70}" y="${y + (win ? 36 : 33)}" text-anchor="end" class="${win ? "big" : "m17"}" fill="${win ? c : tint(c, 0.3)}"${win ? ' filter="url(#glow)"' : ""}>${times(ratio)}</text>`;
  });
  return { html: `<div class="tilt speed"><svg viewBox="0 0 730 430" width="730" height="430"><defs>${FILTERS}</defs>${s}</svg></div>`, best };
}

/**
 * The install line in a terminal, and the 11 coding agents am setup run configures
 * (data/clients.json, from mcp-agent-mail-core/src/setup.rs) with the config file each one reads.
 */
function artStart() {
  const list = clients.clients;
  const [tx, ty, tw, th] = [548, 206, 330, 226];
  const [cx, y0, step] = [934, 112, 40];
  let lines = "";
  list.forEach((_, i) => {
    const [sx, sy, y] = [tx + tw, ty + th / 2, y0 + i * step + 16];
    lines += `<path d="M${sx} ${sy}C${sx + 36} ${sy} ${cx - 44} ${y} ${cx - 6} ${y}" fill="none" stroke="rgb(255 111 142 / .4)" stroke-width="1.5"/><circle cx="${cx - 6}" cy="${y}" r="3" fill="#ff6f8e"/>`;
  });
  const chips = list.map((k, i) => `<div class="cl" style="left:${cx}px;top:${y0 + i * step}px"><b>${esc(k.name)}</b><span>${esc(k.config)}</span></div>`).join("");
  // The install line as the hero abbreviates it.
  if (!siteConfig.install.unix.includes("/mcp_agent_mail_rust/main/install.sh")) throw Error("the install line in lib/content.ts no longer fetches mcp_agent_mail_rust/main/install.sh");
  const term = `<div class="term" style="left:${tx}px;top:${ty}px;width:${tw}px;height:${th}px"><p class="t-bar"><i></i><i></i><i></i><span>zsh</span></p><pre><b>$</b> curl -fsSL …/mcp_agent_mail_rust/
    main/install.sh | bash
<b>$</b> am setup run
<b>$</b> am
<span class="dim">Agent Mail v${facts.version}
MCP on http://127.0.0.1:8765/mcp/</span></pre></div>`;
  return frame(lines) + chips + term;
}

/** The getting-started page's four steps, as cards cascading back from the nearest. */
function artSteps() {
  const steps: [string, string, string][] = [
    ["Install", "curl -fsSL …/install.sh | bash", "verifies the release signature, puts am on your PATH"],
    ["Run it", "am", "the MCP server on 127.0.0.1:8765, the console in your terminal"],
    ["Connect", "am setup run", `writes the MCP config for ${facts.counts.clients} coding agents`],
    ["First session", "macro_start_session(…)", "register, claim files and read the inbox in one call"],
  ];
  const cards = steps
    .map(([t, cmd, what], i) => `<div class="st" style="--i:${i}"><span class="st-n">${i + 1}</span><div><p class="st-t">${t}</p><p class="st-c"><b>$</b> ${esc(cmd)}</p><p class="st-w">${esc(what)}</p></div></div>`)
    .join("");
  return `<div class="tilt steps">${cards}</div>`;
}

/** The documentation (lib/spec-docs.ts): every document as a card, the groups interleaved so each shows. */
function artDocs() {
  const hue = ["#6ea8fe", "#3ccbe6", "#f8c24a", "#2fd6a8", "#ff8a5c", "#b69cff", "#ff6f8e"];
  const groups = specCategories.map((g) => specDocs.filter((d) => d.category === g));
  const order: typeof specDocs = [];
  for (let k = 0; order.length < specDocs.length; k++) for (const g of groups) if (g[k]) order.push(g[k]!);
  const cards = order
    .map((d) => {
      const c = hue[specCategories.indexOf(d.category) % hue.length]!;
      return `<article class="doc" style="--c:${c}"><p class="doc-k">${esc(d.category)}</p><p class="doc-t">${esc(d.title)}</p><p class="doc-d">${esc(d.description)}</p></article>`;
    })
    .join("");
  return `<div class="tilt docs">${cards}</div>`;
}

/**
 * The glossary (lib/content.ts glossaryTerms) as its page sets it: an index letter by letter, each
 * term marked in the colour of the chapter that shows it at work, and one term opened.
 */
function artGlossary() {
  const groups = new Map<string, (typeof glossaryTerms)[number][]>();
  for (const t of [...glossaryTerms].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }))) {
    const k = t.term[0]!.toUpperCase();
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const hex = (t: (typeof glossaryTerms)[number]) => chapters.find((c) => c.id === (t as { chapter?: string }).chapter)?.hex ?? "#7a8799";
  const open = GLOSSARY_OPEN();
  const openChapter = chapters.find((c) => c.id === (open as { chapter?: string }).chapter);
  const cols = [...groups.entries()]
    .map(
      ([k, ts]) =>
        `<div class="gl-g"><p class="gl-k">${k}</p>${ts
          .map((t) =>
            t === open
              ? `<div class="gl-open"><p>${esc(t.term)}</p><span>${esc(t.short)}</span>${openChapter ? `<em style="--c:${openChapter.hex}">${dot(openChapter.hex)}${esc(openChapter.label)}</em>` : ""}</div>`
              : `<p class="gl-t">${dot(hex(t))}${esc(t.term)}</p>`,
          )
          .join("")}</div>`,
    )
    .join("");
  return `<div class="tilt gloss">${cols}</div>`;
}
/** The term the glossary card opens, one that falls in a column the card shows whole. */
const GLOSSARY_OPEN = () => {
  const t = glossaryTerms.find((x) => x.term.toLowerCase() === "dual write");
  if (!t) throw Error("the glossary in lib/content.ts no longer has a Dual write entry");
  return t;
};

/* ---------- The card ---------- */

interface Card {
  id: string;
  /** The page the card is for. */
  path: string;
  /** Above the headline: a number in the card's colour (the chapter's, or a version), and a label. */
  kicker: [num: string, label: string];
  /** The headline; *these words* take the card's colour (or, with `gradient`, the hero's gradient). */
  headline: string;
  sub?: string;
  /** Facts along the foot, each a number and what it counts. */
  pills: [string, string][];
  /** One line at the foot's right, as HTML. */
  readout?: string;
  colour: string;
  /** The picture, SVG or HTML laid out in a 1200×630 frame. */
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
  const size = plain.length > 38 ? 74 : plain.length > 30 ? 80 : 88;
  return `
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:${h}px;overflow:hidden;background:${INK};color:#e9eef6;font-family:Inter,sans-serif;position:relative;--k:${c.colour};--te:640px;font-feature-settings:"cv11","ss03","calt";-webkit-font-smoothing:antialiased}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgb(190 210 235/.045) 1px,transparent 1px),linear-gradient(90deg,rgb(190 210 235/.045) 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(ellipse 70% 90% at 76% 45%,#000 10%,transparent 75%)}
.orb{position:absolute;border-radius:50%}
.o1{width:960px;height:960px;right:-300px;top:-330px;background:radial-gradient(circle,color-mix(in srgb,var(--k) 22%,transparent),transparent 62%)}
.o2{width:760px;height:760px;left:-320px;bottom:-420px;background:radial-gradient(circle,rgb(110 168 254/.16),transparent 62%)}
.art{position:absolute;left:0;top:${(h - 630) / 2}px;width:1200px;height:630px}
.art>svg{position:absolute;left:0;top:0;overflow:visible}
.scrim{position:absolute;inset:0;background:linear-gradient(90deg,${INK} 0,rgb(5 8 13/.93) calc(var(--te) - 150px),rgb(5 8 13/.6) calc(var(--te) - 10px),rgb(5 8 13/0) calc(var(--te) + 70px)),linear-gradient(0deg,rgb(5 8 13/.9) 0%,rgb(5 8 13/0) 20%)}
.brand{position:absolute;left:62px;top:${tall ? 50 : 42}px;display:flex;align-items:center;gap:14px;font-weight:800;font-size:31px;letter-spacing:-.025em;color:#fff}
.brand svg{width:46px;height:46px;overflow:visible}
.brand small{margin-left:2px;padding:6px 8px 5px;border:1px solid rgb(190 210 235/.3);border-radius:8px;font:600 14px/1 Mono,monospace;letter-spacing:.12em;color:#c3ccd9}
.url{position:absolute;top:${tall ? 52 : 44}px;right:56px;padding:12px 18px;border:1px solid rgb(190 210 235/.22);border-radius:12px;background:rgb(5 8 13/.8);font:500 20px/1 Mono,monospace;color:#dfe6ee;letter-spacing:.01em}
.kick{position:absolute;left:64px;top:${tall ? 142 : 126}px;display:flex;align-items:center;gap:14px;font:600 18px/1 Mono,monospace;letter-spacing:.16em;text-transform:uppercase;color:#c3ccd9}
.kick .n{color:var(--k);letter-spacing:.04em;text-transform:none}
.kick::before{content:"";width:11px;height:11px;border-radius:50%;background:var(--k);box-shadow:0 0 0 5px color-mix(in srgb,var(--k) 22%,transparent),0 0 18px var(--k)}
.kick i{width:34px;height:2px;background:rgb(190 210 235/.3)}
.head{position:absolute;left:61px;top:${tall ? 184 : 166}px;width:${c.width ?? 600}px}
h1{font-weight:800;font-size:${size}px;line-height:.97;letter-spacing:-.05em;color:#fff;text-wrap:balance;text-shadow:0 4px 40px rgb(0 0 0/.7)}
h1 em{font-style:normal;${c.gradient ? `background:${HERO_GRADIENT};-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-box-decoration-break:clone;box-decoration-break:clone;padding-bottom:.08em` : "color:var(--k)"}}
.sub{margin:22px 0 0 2px;font-weight:500;font-size:25px;line-height:1.32;letter-spacing:-.012em;color:#c3ccd9;text-wrap:balance;text-shadow:0 2px 20px rgb(0 0 0/.8)}
.sub b{font-weight:650;color:#fff}
.foot{position:absolute;left:64px;right:56px;bottom:${tall ? 48 : 36}px;display:flex;gap:12px;align-items:center}
.pill{padding:14px 18px;border:1px solid color-mix(in srgb,var(--k) 38%,transparent);border-radius:12px;background:rgb(5 8 13/.84);font:500 21px/1 Mono,monospace;color:#c3ccd9;white-space:nowrap}
.pill b{color:color-mix(in srgb,var(--k) 60%,#fff);font-weight:650}
.read{margin-left:auto;padding:14px 18px;border:1px solid rgb(190 210 235/.24);border-radius:12px;background:rgb(5 8 13/.88);font:500 20px/1 Mono,monospace;color:#dfe6ee;white-space:nowrap}
.read .dim{color:#7a8799}
.bar{position:absolute;left:0;right:0;bottom:0;height:8px;background:${SPECTRUM}}
.ig{display:inline-block;vertical-align:-1px;flex:none}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 8px currentColor}
/* SVG type */
.nm{font:700 18px Inter;fill:#fff;letter-spacing:-.01em}
.m12{font:500 12.5px Mono}.m13{font:500 13.5px Mono}.m17{font:700 19px Mono}
.big{font:800 42px Mono;letter-spacing:-.02em}
.soft{fill:#c3ccd9}.faint{fill:#7a8799}.white{fill:#fff}
.lab{paint-order:stroke;stroke:${INK};stroke-width:5px;stroke-linejoin:round}
/* Panels */
.tilt{position:absolute;transform-style:preserve-3d}
.tilt svg{overflow:visible}
.panel{border:1px solid rgb(190 210 235/.2);border-radius:20px;background:linear-gradient(180deg,rgb(255 255 255/.03),transparent 160px),rgb(8 12 20/.95);box-shadow:0 30px 80px rgb(0 0 0/.6),0 0 60px color-mix(in srgb,var(--k) 12%,transparent);font-family:Mono,monospace;position:relative}
.panel::before,.panel::after{content:"";position:absolute;top:11px;width:10px;height:10px;border:solid rgb(190 210 235/.32);border-width:1px 0 0 1px}
.panel::before{left:11px}.panel::after{right:11px;transform:scaleX(-1)}
.p-head{display:flex;align-items:center;gap:12px;padding:20px 24px 14px;border-bottom:1px solid rgb(190 210 235/.1);font-size:16px;font-weight:600;color:#fff}
.p-head em{margin-left:auto;font-style:normal;font-size:13px;font-weight:500;color:#7a8799}
.who{display:inline-flex;align-items:center;gap:7px;font-family:Inter;font-weight:650;color:#e9eef6;letter-spacing:-.01em;white-space:nowrap}
.who em{font:500 12px Mono;color:#7a8799;font-style:normal;margin-left:3px}
/* coordination */
.lanes{right:2px;top:${tall ? 92 : 78}px;transform:perspective(1600px) rotateY(-17deg) rotateX(5deg);transform-origin:100% 50%}
/* mail */
.inbox{right:30px;top:${tall ? 104 : 92}px;width:690px;transform:perspective(1500px) rotateY(-17deg) rotateX(5deg);transform-origin:100% 50%}
.ib-row{display:grid;grid-template-columns:72px 156px 1fr 78px 70px;align-items:center;gap:10px;padding:11px 22px;border-bottom:1px solid rgb(190 210 235/.07);font-size:14px;color:#c3ccd9}
.ib-row:last-child{border:0}
.ib-row.open{background:color-mix(in srgb,var(--k) 11%,transparent);box-shadow:inset 3px 0 0 var(--k)}
.imp{justify-self:start;padding:4px 8px;border-radius:7px;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 12%,transparent);color:color-mix(in srgb,var(--c) 70%,#fff);font-size:12px;font-weight:600}
.ib-row .who{font-size:14.5px}
.subj{font-family:Inter;font-size:16px;font-weight:600;color:#fff;letter-spacing:-.012em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.thr{color:#94a1b3;font-size:13px}
.ack{justify-self:end;display:inline-flex;align-items:center;gap:5px;font-size:12px}
.ack.req{padding:4px 9px;border-radius:7px;border:1px solid rgb(246 196 83/.45);background:rgb(246 196 83/.1);color:#f8dc9a}
.ack.done{color:#a6ecc2}
.rc{position:absolute;right:-22px;bottom:-112px;width:560px;padding:16px 22px 12px;border:1px solid color-mix(in srgb,var(--k) 55%,transparent);border-radius:18px;background:rgb(8 12 20/.97);box-shadow:0 30px 70px rgb(0 0 0/.65),0 0 50px color-mix(in srgb,var(--k) 20%,transparent);font-family:Mono,monospace}
.rc-head{display:flex;justify-content:space-between;margin-bottom:8px;font-size:15px;font-weight:600;color:#fff}.rc-head em{font-style:normal;font-family:Inter;font-size:13.5px;color:#94a1b3;font-weight:550}
.rc-row{display:grid;grid-template-columns:150px repeat(3,1fr);align-items:center;gap:8px;padding:6px 0;font-size:13.5px}
.rc-row .who{font-size:14px}
.rc-step{display:inline-flex;align-items:center;gap:6px;color:#7a8799}.rc-step.done{color:#a6ecc2}
.rc-step i{width:12px;height:12px;border-radius:50%;border:1.6px dashed #7a8799}
/* leases */
.tree{right:36px;top:${tall ? 92 : 80}px;width:650px;transform:perspective(1500px) rotateY(-16deg) rotateX(5deg);transform-origin:100% 50%}
.tree .panel{padding-bottom:8px}
.tr{display:grid;grid-template-columns:22px 250px 1fr 104px 62px;align-items:center;gap:8px;height:25px;padding:0 20px;font-size:14px;color:#94a1b3}
.tr:first-of-type{margin-top:6px}
.tw{color:#465060}
.tn{color:#aab4c2;white-space:nowrap}.tn em{font-style:normal;color:#7a8799}
.tb{height:6px;border-radius:3px;background:rgb(190 210 235/.06)}.tb i{display:block;height:100%;border-radius:3px;background:rgb(190 210 235/.2)}
.tr.held{background:linear-gradient(90deg,color-mix(in srgb,var(--c) 17%,transparent),transparent 85%);box-shadow:inset 3px 0 0 var(--c)}
.tr.held .tn{color:#fff;font-weight:600}.tr.held .tn em{color:color-mix(in srgb,var(--c) 70%,#fff);font-weight:500}
.tr.held .tb i{background:var(--c);box-shadow:0 0 10px var(--c)}
.th{font-family:Inter;font-weight:650;font-size:13.5px;color:color-mix(in srgb,var(--c) 70%,#fff);white-space:nowrap}
.tt{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:color-mix(in srgb,var(--c) 60%,#fff)}
.tr.no{grid-template-columns:22px 250px 1fr;height:30px;margin:2px 0;background:rgb(255 107 129/.1);box-shadow:inset 3px 0 0 ${REFUSE}}
.tr.no .tn{font-family:Inter;font-size:13.5px;color:#ffc2cb}.tr.no .tn b{color:${agentColour("RedStone")};font-weight:700}.tr.no .tn em{font-family:Mono;color:#fff}
.tno{display:flex;align-items:center;gap:7px;justify-self:end;font-size:13px;color:#ffb3bf;white-space:nowrap}.tno b{color:${REFUSE};font-weight:700}
/* durability */
.home{position:absolute;left:770px;width:390px;padding:14px 18px 12px;border:1px solid rgb(123 217 107/.4);border-radius:16px;background:rgb(8 13 12/.95);box-shadow:0 24px 60px rgb(0 0 0/.55),0 0 40px rgb(123 217 107/.1);font:500 13px/1 Mono,monospace}
.home-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}.home-h b{font:750 22px Inter;color:#fff;letter-spacing:-.02em}.home-h em{margin-left:auto;font-style:normal;font-size:12px;color:#7a8799}
.db{top:118px}.git{top:326px}
.db-r{display:grid;grid-template-columns:44px 78px 112px 1fr 16px;align-items:center;gap:6px;padding:6px 0;border-top:1px solid rgb(190 210 235/.07);color:#c3ccd9;white-space:nowrap}
.db-r.h{border:0;padding-top:0;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#7a8799}
.db-r span{display:inline-flex;align-items:center;gap:6px}
.db-r .dot{width:7px;height:7px}
.gf{display:flex;gap:9px;padding:5px 0;color:#c3ccd9;white-space:nowrap}.gf b{color:#7bd96b;font-weight:700}
.seal{position:absolute;left:770px;top:478px;display:flex;align-items:center;gap:12px;padding:12px 18px;border:1.5px solid #7bd96b;border-radius:16px;background:rgb(10 22 12/.96);box-shadow:0 0 50px rgb(123 217 107/.28),0 20px 50px rgb(0 0 0/.6);font-family:Mono,monospace}
.seal b{font:800 30px Inter;letter-spacing:-.03em;color:#fff}.seal b.z{color:#7bd96b}
.seal span{font-size:12px;line-height:1.3;color:#a9e6a0}
.seal i{width:1px;height:34px;background:rgb(123 217 107/.4);margin:0 4px}
/* atc */
.atc-card{position:absolute;right:40px;top:398px;width:318px;padding:14px 16px 12px;border:1px solid color-mix(in srgb,var(--k) 55%,transparent);border-radius:16px;background:rgb(10 12 16/.96);box-shadow:0 24px 60px rgb(0 0 0/.6),0 0 40px color-mix(in srgb,var(--k) 18%,transparent);font-family:Mono,monospace}
.ac-who{display:flex;justify-content:space-between;align-items:center;font-size:15px}.ac-who em{font-style:normal;color:var(--k);font-size:12.5px;font-weight:600}
.ac-k{margin:10px 0 5px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#7a8799}
.ac-opt{display:flex;align-items:baseline;gap:10px;padding:4px 8px;border-radius:8px;font-size:12.5px;color:#7a8799}
.ac-opt b{width:58px;flex:none;font-size:14px;color:#c3ccd9}
.ac-opt.pick{background:color-mix(in srgb,var(--k) 14%,transparent);outline:1px solid color-mix(in srgb,var(--k) 45%,transparent)}.ac-opt.pick b{color:var(--k)}.ac-opt.pick span{color:#e9eef6}
.ac-mode{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#94a1b3}.ac-mode i{width:8px;height:8px;border-radius:50%;border:1.5px solid var(--k)}
/* console */
.themes{right:-6px;top:${tall ? 30 : 16}px;display:grid;grid-template-columns:repeat(7,128px);grid-auto-rows:86px;gap:10px;transform:perspective(1500px) rotateY(-26deg) rotateX(4deg);transform-origin:100% 50%}
.th-tile{position:relative;margin:0;border-radius:11px;overflow:hidden;border:1px solid rgb(255 255 255/.12);box-shadow:0 14px 34px rgb(0 0 0/.5)}
.th-top{display:flex;gap:4px;height:15px;padding:4px 7px}.th-top i{width:7px;height:7px;border-radius:50%}
.th-l{display:flex;gap:5px;margin:7px 9px 0}.th-l i{height:5px;border-radius:3px;opacity:.95}
.th-tile figcaption{position:absolute;left:8px;right:6px;bottom:6px;font:650 11px/1.1 Mono,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* speed */
.speed{right:20px;top:${tall ? 112 : 98}px;transform:perspective(1600px) rotateY(-14deg) rotateX(4deg);transform-origin:100% 50%}
/* start */
.cl{position:absolute;display:flex;align-items:baseline;gap:10px;height:32px;padding:0 12px;border:1px solid rgb(255 111 142/.42);border-radius:10px;background:rgb(10 10 16/.95);font-family:Inter;line-height:30px;box-shadow:0 10px 30px rgb(0 0 0/.5);white-space:nowrap}
.cl b{font-size:15px;font-weight:700;color:#fff;letter-spacing:-.01em}
.cl span{font:500 12px Mono,monospace;color:#94a1b3}
.term{position:absolute;border:1px solid rgb(255 111 142/.6);border-radius:16px;background:rgb(6 8 14/.97);box-shadow:0 30px 80px rgb(0 0 0/.6),0 0 60px rgb(255 111 142/.22);overflow:hidden}
.t-bar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid rgb(190 210 235/.1);font:500 12px Mono,monospace;color:#7a8799}.t-bar i{width:9px;height:9px;border-radius:50%;background:rgb(190 210 235/.2)}.t-bar span{margin-left:8px}
.term pre{padding:14px 16px;font:500 13px/1.65 Mono,monospace;color:#e9eef6;white-space:pre}
.term pre b{color:#ff6f8e}.term .dim{color:#7a8799}
/* getting started */
.steps{right:40px;top:${tall ? 104 : 90}px;display:flex;flex-direction:column;gap:12px;transform:perspective(1500px) rotateY(-18deg) rotateX(4deg);transform-origin:100% 50%}
.st{display:flex;gap:18px;align-items:flex-start;width:570px;margin-left:calc(var(--i) * 34px);padding:16px 20px;border:1px solid color-mix(in srgb,var(--k) 40%,transparent);border-radius:16px;background:rgb(10 9 15/.95);box-shadow:0 20px 50px rgb(0 0 0/.55)}
.st-n{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:color-mix(in srgb,var(--k) 18%,transparent);border:1px solid color-mix(in srgb,var(--k) 55%,transparent);font:700 19px Mono,monospace;color:var(--k)}
.st-t{font-weight:750;font-size:20px;color:#fff;letter-spacing:-.02em}
.st-c{margin-top:4px;font:500 15.5px Mono,monospace;color:#e9eef6}.st-c b{color:var(--k)}
.st-w{margin-top:4px;font-size:14px;color:#94a1b3}
/* docs */
.docs{right:-10px;top:${tall ? 96 : 82}px;display:grid;grid-template-columns:repeat(4,212px);gap:12px;transform:perspective(1600px) rotateY(-24deg) rotateX(4deg);transform-origin:100% 50%}
.doc{padding:14px 15px;height:124px;border:1px solid color-mix(in srgb,var(--c) 34%,transparent);border-radius:14px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 10%,transparent),transparent 70%),rgb(8 12 20/.95);box-shadow:0 18px 44px rgb(0 0 0/.5);overflow:hidden}
.doc-k{font:600 10.5px Mono,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--c)}
.doc-t{margin-top:7px;font-weight:750;font-size:17px;line-height:1.12;letter-spacing:-.02em;color:#fff}
.doc-d{margin-top:6px;font-size:12px;line-height:1.35;color:#94a1b3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
/* glossary */
.gloss{left:600px;top:${tall ? 128 : 114}px;height:392px;columns:5;column-fill:auto;column-gap:26px;width:1100px;transform:perspective(1400px) rotateY(-24deg) rotateX(3deg);transform-origin:0 50%}
.gl-g{break-inside:avoid;margin-bottom:12px}
.gl-k{font:800 30px/1 Inter;color:var(--k);letter-spacing:-.03em;margin-bottom:4px}
.gl-t{display:flex;align-items:center;gap:8px;font-size:15px;line-height:1.45;font-weight:550;color:#c3ccd9;white-space:nowrap}
.gl-t .dot{width:7px;height:7px;box-shadow:none}
.gl-open em{display:flex;align-items:center;gap:6px;margin-top:6px;font:600 12px Inter;font-style:normal;color:color-mix(in srgb,var(--c) 70%,#fff)}.gl-open em .dot{width:7px;height:7px}
.gl-open{margin:4px 0;padding:10px 12px;border:1px solid color-mix(in srgb,var(--k) 60%,transparent);border-radius:12px;background:color-mix(in srgb,var(--k) 12%,rgb(8 12 20));box-shadow:0 0 40px color-mix(in srgb,var(--k) 25%,transparent)}
.gl-open p{font-size:16.5px;font-weight:750;color:#fff}.gl-open span{display:block;margin-top:3px;font:500 12.5px/1.4 Mono,monospace;color:color-mix(in srgb,var(--k) 55%,#fff)}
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

/**
 * Run in the page once the fonts are in: shrinks the headline until it clears the foot, sets the
 * scrim to fade out just past the words, and reports anything still wrong.
 */
const settle = () => {
  const problems: string[] = [];
  const h1 = document.querySelector("h1") as HTMLElement;
  const head = document.querySelector(".head") as HTMLElement;
  const foot = document.querySelector(".foot") as HTMLElement;
  let size = parseFloat(getComputedStyle(h1).fontSize);
  while (head.getBoundingClientRect().bottom > foot.getBoundingClientRect().top - 26 && size > 56) {
    size -= 2;
    h1.style.fontSize = `${size}px`;
  }
  if (head.getBoundingClientRect().bottom > foot.getBoundingClientRect().top - 14) problems.push("the headline runs into the foot");
  if (foot.scrollWidth > foot.clientWidth + 1) problems.push("the foot overflows");
  let right = 0;
  for (const el of document.querySelectorAll(".head h1, .head .sub, .kick")) {
    const r = document.createRange();
    r.selectNodeContents(el);
    for (const b of r.getClientRects()) right = Math.max(right, b.right);
  }
  document.body.style.setProperty("--te", `${Math.round(right + 20)}px`);
  for (const f of document.fonts) if (f.status === "error") problems.push(`font ${f.family} failed to load`);
  return problems;
};

/* ---------- The cards ---------- */

function cards(): Card[] {
  const c = facts.counts;
  const ch = (id: string, art: string, from: string, pills: [string, string][], alt: string, extra: Partial<Card> = {}): Card => {
    const k = chapter(id);
    return { id, path: `/${id}`, kicker: [k.number, k.label], headline: titled(id, from), pills, colour: k.hex, art, alt: `Chapter ${k.number}, ${k.label}: “${k.title}.” ${alt}`, ...extra };
  };
  const speed = artSpeed();
  const batch100 = perf.archiveWrite.rows.find((r) => r.point === "batch-100");
  const query = perf.queryPath.rows.find((r) => r.query === "reservation lookup");
  const crash = perf.crashDurability.runs.find((r) => r.ackedSends === 8090);
  if (!batch100 || !query || !crash) throw Error("data/perf.json no longer has the batch-100, reservation lookup or 8,090-send rows the cards quote");
  const cold = perf.coldStart.startup.p95Ms;
  const kb = Math.round(synced.docs.reduce((n, d) => n + d.bytes, 0) / 1024);
  const terms = [...glossaryTerms].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));
  const [first, last] = [terms[0]!, terms[terms.length - 1]!];
  return [
    {
      id: "home",
      path: "/",
      kicker: [`v${facts.version}`, "One Rust binary · MCP + CLI"],
      headline: "Mail for your *coding agents.*",
      sub: "Claude Code, Codex, Gemini and any MCP client share one codebase <b>without stepping on each other.</b>",
      pills: [
        [String(c.tools), "MCP tools"],
        [String(c.clients), "coding agents"],
        [String(LIVE_DEMOS), "live demos of its Rust"],
      ],
      colour: "#3ccbe6",
      art: artSwarm(),
      gradient: true,
      width: 560,
      alt: `MCP Agent Mail: “Mail for your coding agents.” Six coding agents in their own colours sit around one Agent Mail server, each holding a lease on one crate of the Rust repository, with mail in flight between them. ${c.tools} MCP tools, ${c.clients} coding agents, and ${LIVE_DEMOS} live demos running Agent Mail's own Rust in the browser.`,
    },
    ch(
      "coordination",
      artLanes(),
      "no collisions",
      [
        [String(c.tools), "MCP tools"],
        [String(c.macros), "macros"],
        [String(c.clients), "coding agents"],
      ],
      `Three agent lanes over time: GreenCastle leases src/auth/**, BlueLake's claim on the same files bounces with a conflict so it takes tests/api/** instead, GreenCastle's send_message with ack_required reaches BlueLake, the ack comes back, and the lease is released. ${c.tools} MCP tools, ${c.macros} macros, ${c.clients} coding agents.`,
      { width: 500 },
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
      `BlueLake's inbox, urgent and ack-required mail first, with importance chips, threads and acknowledgement badges, and the delivery receipt of one message showing stored, signalled and acknowledged for each recipient. ${cluster("messaging")} messaging tools, 4 importance levels, a 24-hour idempotency window.`,
      { width: 470 },
    ),
    ch(
      "leases",
      artTree(),
      "before you touch",
      [
        [String(cluster("file_reservations")), "lease tools"],
        // pre-commit, post-commit and pre-push: what `am guard install` adds by default
        // (mcp-agent-mail-guard/src/lib.rs, install_guard).
        ["3", "Git hooks"],
        ["100k", "leases per snapshot"],
      ],
      `The Agent Mail repository's crates as a file tree, six of them leased by agents in their colours with the minutes left on each, and RedStone's claim on server/src/** refused because SilverOtter holds src/tui_*.rs. ${cluster("file_reservations")} lease tools, 3 Git hooks, 100k reservations in one snapshot.`,
      { width: 500 },
    ),
    ch(
      "durability",
      artDualWrite(),
      "nothing lost",
      [
        [String(c.failureModes), "failure modes"],
        [String(c.autoFixable), "auto-fixable"],
      ],
      `One send_message forks into SQLite, a table of messages in FrankenSQLite, and into the project's Git archive as Markdown files with inbox and outbox copies. ${fmt(crash.ackedSends)} acknowledged sends, 0 lost after a SIGKILL mid-swarm. am doctor knows ${c.failureModes} failure modes and fixes ${c.autoFixable} by itself.`,
      { width: 520 },
    ),
    ch(
      "atc",
      artRadar(),
      "for your swarm",
      [
        ["4", "rollout modes"],
        ["3σ", "quiet threshold"],
        ["5", "health signals"],
      ],
      `A radar of six agents placed by silence, in standard deviations of each one's own rhythm. SilverOtter has drifted past the 3σ ring, and ATC's card picks the cheapest action by expected loss, a probe, written down but not sent in shadow mode. 4 rollout modes, a 3σ threshold, 5 health signals.`,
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
      `A wall of all ${tui.themes.length} console colour themes, from Cyberpunk Aurora and Nord to Synthwave '84 and High Contrast, each a small window in its own colours. ${c.tuiScreens} TUI screens, ${c.themes} themes, ${c.robotCommands} robot commands.`,
      { width: 520 },
    ),
    ch(
      "speed",
      speed.html,
      "then made fast",
      [
        [times(speed.best), "faster archive writes"],
        [`${Math.round(query.ratio)}×`, "less CPU per lookup"],
      ],
      `Paired bars of archive write p95 before and after one fix, on a log scale, for batches of 1, 10, 100 and 1,000 messages and one attachment. A batch of 100 went from ${dur(batch100.pre.p95)} to ${dur(batch100.post.p95)}, ${times(speed.best)} faster. ${Math.round(query.ratio)}× less CPU per reservation lookup.`,
      { width: 470, readout: `<b>${cold} ms</b> <span class="dim">cold start, p95</span>` },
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
      `A terminal with the one-line curl installer, am setup run and am, and the ${c.clients} coding agents am setup configures beside it, from Claude Code and Codex CLI to Windsurf and GitHub Copilot, each with the config file it reads. ${c.clients} coding agents, 6 signed builds, 1 binary.`,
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
      alt: `Get started with MCP Agent Mail: “From zero to a coordinated swarm.” Four steps: install with one curl line, run am, connect ${c.clients} coding agents with am setup run, and open a session with macro_start_session.`,
    },
    {
      id: "docs",
      path: "/spec-explorer",
      kicker: [`v${facts.version}`, "Documentation"],
      headline: "The manual, *straight from the source.*",
      pills: [
        [String(specDocs.length), `documents in ${specCategories.length} groups`],
        [`${kb} KB`, "of Markdown"],
      ],
      colour: "#6ea8fe",
      art: artDocs(),
      width: 500,
      alt: `MCP Agent Mail documentation: “The manual, straight from the source.” A wall of the ${specDocs.length} documents copied from the Rust repository, in ${specCategories.length} groups (${specCategories.join(", ")}), each with its title and summary. ${kb} KB of Markdown.`,
    },
    {
      id: "glossary",
      path: "/glossary",
      kicker: [String(terms.length), "Glossary"],
      headline: "Every term, *in a sentence or two.*",
      pills: [[String(terms.length), "terms"]],
      readout: `<span class="dim">from</span> ${esc(first.term)} <span class="dim">to</span> ${esc(last.term)}`,
      colour: "#2fd6a8",
      art: artGlossary(),
      width: 480,
      alt: `MCP Agent Mail glossary: “Every term, in a sentence or two.” An A to Z index of the ${terms.length} terms the site uses, from ${first.term} to ${last.term}, each marked in the colour of its chapter, with ${GLOSSARY_OPEN().term} opened: ${GLOSSARY_OPEN().short.replace(/^[A-Z](?=[a-z])/, (a) => a.toLowerCase())}.`,
    },
  ];
}

/* ---------- Drawing ---------- */

type Browser = Awaited<ReturnType<typeof chromium.launch>>;

async function sheet(file: string, ids: string[], browser: Browser) {
  const names = ids.flatMap((i) => [i, `${i}-wide`]).filter((n) => existsSync(join(out, `${n}.jpg`)));
  const page = await browser.newPage({ viewport: { width: 1880, height: 400 }, deviceScaleFactor: 1 });
  await page.setContent(
    `<!doctype html><style>body{margin:0;padding:24px;background:#16181c;display:grid;grid-template-columns:repeat(3,600px);gap:14px 16px;font:500 13px ui-monospace,monospace;color:#9aa}figure{margin:0}img{display:block;width:600px;border-radius:6px}figcaption{margin-top:5px}</style>${names
      .map((n) => `<figure><img src="data:image/jpeg;base64,${readFileSync(join(out, `${n}.jpg`)).toString("base64")}"><figcaption>${n}.jpg</figcaption></figure>`)
      .join("")}`,
    { waitUntil: "load" },
  );
  writeFileSync(file, await page.screenshot({ type: "jpeg", quality: 82, fullPage: true }));
  await page.close();
  console.log(`contact sheet: ${file}`);
}

/**
 * The mark as the site's icons: public/share/icon.png, 64 × 64 on a dark tile with transparent
 * corners, served by app/icon.tsx; and app/apple-icon.png, 180 × 180 and opaque, as iOS wants it.
 */
async function icons(browser: Browser) {
  const shots: [file: string, px: number, body: string][] = [
    [
      join(out, "icon.png"),
      64,
      `<div style="width:64px;height:64px;border-radius:15px;background:linear-gradient(160deg,#122033,${INK} 70%);box-shadow:inset 0 0 0 1px rgb(190 210 235/.22);display:grid;place-items:center"><svg viewBox="0 0 32 32" width="46" height="46" style="overflow:visible;margin:3px 2px 0 0">${markBody("i64")}</svg></div>`,
    ],
    [
      join(root, "app/apple-icon.png"),
      180,
      `<div style="width:180px;height:180px;background:radial-gradient(circle at 50% 42%,rgb(60 203 230/.22),transparent 62%),linear-gradient(160deg,#101926,${INK} 75%);display:grid;place-items:center"><svg viewBox="0 0 32 32" width="116" height="116" style="overflow:visible;margin:10px 6px 0 0">${markBody("i180")}</svg></div>`,
    ],
  ];
  for (const [file, px, body] of shots) {
    const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${body}</body></html>`, { waitUntil: "load" });
    writeFileSync(file, await page.screenshot({ type: "png", omitBackground: true }));
    console.log(`${file.slice(root.length + 1)}  ${px}×${px}`);
    await page.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf("--sheet");
  const sheetFile = at >= 0 ? args[at + 1] : undefined;
  const only = args.filter((a, i) => !a.startsWith("--") && !(at >= 0 && i === at + 1));
  mkdirSync(out, { recursive: true });
  const fontCss = fonts();
  const all = cards();
  const ids = all.map((c) => c.id);
  for (const o of only) if (!ids.includes(o)) throw Error(`no card ${o}; the cards are ${ids.join(", ")}`);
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
        for (const p of await page.evaluate(settle)) console.warn(`${name}: ${p}`);
        const jpg = await page.screenshot({ type: "jpeg", quality: 88 });
        writeFileSync(join(out, `${name}.jpg`), jpg);
        console.log(`public/share/${name}.jpg  ${(jpg.length / 1024).toFixed(0)} KB`);
        await page.close();
      }
    }
    // The alt text each card's routes announce, read by lib/share.ts.
    const manifest = Object.fromEntries(all.map((c) => [c.id, { path: c.path, alt: c.alt }]));
    writeFileSync(join(out, "cards.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    if (!only.length) await icons(browser);
    if (sheetFile) await sheet(resolve(sheetFile), ids, browser);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
