/**
 * Regenerates public/images/agent-mail-dashboard-poster-placeholder.svg from
 * the dashboard runner's real first frame.
 *
 * It loads the published runner (public/agent-mail-dashboard/runner/) and the
 * published demo pack, initializes the runner exactly as the hero terminal
 * does (new -> loadDemoPack -> setReducedMotion -> setPaused -> init), takes
 * the first full-frame patch, and draws its cells the way FrankenTerm's
 * Canvas2D path does (cell background, then glyph; reverse/dim/bold).
 * Box-drawing, block and braille glyphs become vector paths so borders join
 * whatever monospace font the browser substitutes inside an <img> SVG; text
 * runs are pinned to the cell grid with textLength.
 *
 *   bun scripts/dashboard-poster.ts [--cols 167] [--rows 41] \
 *     [--box-width 1342] [--box-height 671] [--out <svg>]
 *
 * Use the geometry the hero actually gets on a 1440px-wide desktop, read from
 * the live page: data-terminal-cols / data-terminal-rows, and the CSS size of
 * the [data-terminal-cols] container (the canvas is fitted to whole cells and
 * pinned to the container's top-left; the remainder shows the container
 * background). Redesigned home page: 167x41 in 1342x671. Previous layout:
 * 144x36 in about 1152x576. Re-run whenever the hero box, runner or pack changes.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateDashboardDemoPack, validateDashboardManifest } from "../lib/agent-mail-wasm";

const ROOT = join(__dirname, "..");
const DASHBOARD = join(ROOT, "public/agent-mail-dashboard");
const DEFAULT_OUT = join(ROOT, "public/images/agent-mail-dashboard-poster-placeholder.svg");

// Hero terminal geometry: 8x16 CSS px cells (agent-mail-terminal.tsx) and
// FrankenTerm's Canvas2D font size of 0.82 x cell height.
const CELL_W = 8;
const CELL_H = 16;
const FONT_PX = CELL_H * 0.82;
const TEXT_BASELINE = 12;
// The terminal container paints this behind transparent cells.
const BASE_BG = 0x020611;
// 1600 CSS px wide at the container's aspect, so the hero's object-cover box
// shows the whole frame at 1:1 instead of cropping it.
const POSTER_W = 1600;
const FONT_STACK =
  "'Pragmasevka NF','Iosevka Term','JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono',monospace";

const ATTR_BOLD = 1 << 0;
const ATTR_DIM = 1 << 1;
const ATTR_ITALIC = 1 << 2;
const ATTR_UNDERLINE = 1 << 3;
const ATTR_BLINK = 1 << 4;
const ATTR_REVERSE = 1 << 5;
const ATTR_STRIKE = 1 << 6;
const ATTR_HIDDEN = 1 << 7;

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface Cell {
  bg: number;
  fg: number;
  glyph: number;
  attrs: number;
}

interface RunnerModule {
  initSync(input: { module: BufferSource }): unknown;
  AgentMailDashboardRunner: new (cols: number, rows: number) => {
    loadDemoPack(json: string): void;
    setReducedMotion(value: boolean): void;
    setPaused(value: boolean): void;
    init(): void;
    statusJson(): string;
    takeFlatPatches(): { spans: Uint32Array; cells: Uint32Array };
    free(): void;
  };
}

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const unpack = (packed: number): Rgba => ({
  r: (packed >>> 24) & 0xff,
  g: (packed >>> 16) & 0xff,
  b: (packed >>> 8) & 0xff,
  a: (packed & 0xff) / 255,
});
const BASE: Rgba = { r: (BASE_BG >> 16) & 0xff, g: (BASE_BG >> 8) & 0xff, b: BASE_BG & 0xff, a: 1 };
const scaleRgb = (c: Rgba, f: number): Rgba => ({
  r: Math.min(255, c.r * f),
  g: Math.min(255, c.g * f),
  b: Math.min(255, c.b * f),
  a: c.a,
});
const over = (top: Rgba, under: Rgba): Rgba => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
});
const hex = (c: Rgba): string => {
  const h = ((Math.round(c.r) << 16) | (Math.round(c.g) << 8) | Math.round(c.b)).toString(16).padStart(6, "0");
  return h[0] === h[1] && h[2] === h[3] && h[4] === h[5] ? `#${h[0]}${h[2]}${h[4]}` : `#${h}`;
};
const escapeXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Box drawing (U+2500-U+257F): arms [left, right, up, down]; 0 none, 1 light,
// 2 heavy, 3 double. Dashed variants are drawn as light lines.
const BOX: Record<number, [number, number, number, number]> = {};
const box = (chars: string, arms: [number, number, number, number]) => {
  for (const ch of chars) BOX[ch.codePointAt(0)!] = arms;
};
box("─┄┈╌", [1, 1, 0, 0]);
box("━┅┉╍", [2, 2, 0, 0]);
box("│┆┊╎", [0, 0, 1, 1]);
box("┃┇┋╏", [0, 0, 2, 2]);
box("┌╭", [0, 1, 0, 1]);
box("┐╮", [1, 0, 0, 1]);
box("└╰", [0, 1, 1, 0]);
box("┘╯", [1, 0, 1, 0]);
box("├", [0, 1, 1, 1]);
box("┤", [1, 0, 1, 1]);
box("┬", [1, 1, 0, 1]);
box("┴", [1, 1, 1, 0]);
box("┼", [1, 1, 1, 1]);
box("┏", [0, 2, 0, 2]);
box("┓", [2, 0, 0, 2]);
box("┗", [0, 2, 2, 0]);
box("┛", [2, 0, 2, 0]);
box("┣", [0, 2, 2, 2]);
box("┫", [2, 0, 2, 2]);
box("┳", [2, 2, 0, 2]);
box("┻", [2, 2, 2, 0]);
box("╋", [2, 2, 2, 2]);
box("═", [3, 3, 0, 0]);
box("║", [0, 0, 3, 3]);
box("╔", [0, 3, 0, 3]);
box("╗", [3, 0, 0, 3]);
box("╚", [0, 3, 3, 0]);
box("╝", [3, 0, 3, 0]);
box("╠", [0, 3, 3, 3]);
box("╣", [3, 0, 3, 3]);
box("╦", [3, 3, 0, 3]);
box("╩", [3, 3, 3, 0]);
box("╬", [3, 3, 3, 3]);
box("╴", [1, 0, 0, 0]);
box("╶", [0, 1, 0, 0]);
box("╵", [0, 0, 1, 0]);
box("╷", [0, 0, 0, 1]);
const ROUNDED: Record<number, string> = { 0x256d: "╭", 0x256e: "╮", 0x256f: "╯", 0x2570: "╰" };
const DASHED_V = new Set([0x2506, 0x250a, 0x254e, 0x2507, 0x250b, 0x254f]);
const DASHED_H = new Set([0x2504, 0x2508, 0x254c, 0x2505, 0x2509, 0x254d]);

// Block elements (U+2580-U+259F) as [x, y, w, h] fractions of a cell, plus shades.
function blockRects(cp: number): { rects: [number, number, number, number][]; alpha: number } | null {
  const full: [number, number, number, number] = [0, 0, 1, 1];
  if (cp === 0x2588) return { rects: [full], alpha: 1 };
  if (cp === 0x2591) return { rects: [full], alpha: 0.25 };
  if (cp === 0x2592) return { rects: [full], alpha: 0.5 };
  if (cp === 0x2593) return { rects: [full], alpha: 0.75 };
  if (cp === 0x2580) return { rects: [[0, 0, 1, 0.5]], alpha: 1 };
  if (cp === 0x2594) return { rects: [[0, 0, 1, 0.125]], alpha: 1 };
  if (cp >= 0x2581 && cp <= 0x2587) {
    const h = (cp - 0x2580) / 8;
    return { rects: [[0, 1 - h, 1, h]], alpha: 1 };
  }
  if (cp >= 0x2589 && cp <= 0x258f) {
    const w = (0x2590 - cp) / 8;
    return { rects: [[0, 0, w, 1]], alpha: 1 };
  }
  if (cp === 0x2590) return { rects: [[0.5, 0, 0.5, 1]], alpha: 1 };
  if (cp === 0x2595) return { rects: [[0.875, 0, 0.125, 1]], alpha: 1 };
  // Quadrants U+2596-U+259F: bits UL, UR, LL, LR.
  const quadrants: Record<number, number> = {
    0x2596: 0b0010, 0x2597: 0b0001, 0x2598: 0b1000, 0x2599: 0b1011, 0x259a: 0b1001,
    0x259b: 0b1110, 0x259c: 0b1101, 0x259d: 0b0100, 0x259e: 0b0110, 0x259f: 0b0111,
  };
  const q = quadrants[cp];
  if (q === undefined) return null;
  const rects: [number, number, number, number][] = [];
  if (q & 0b1000) rects.push([0, 0, 0.5, 0.5]);
  if (q & 0b0100) rects.push([0.5, 0, 0.5, 0.5]);
  if (q & 0b0010) rects.push([0, 0.5, 0.5, 0.5]);
  if (q & 0b0001) rects.push([0.5, 0.5, 0.5, 0.5]);
  return { rects, alpha: 1 };
}

// Wide glyphs occupy two cells; the second cell arrives as glyph 0.
const isWide = (cp: number): boolean =>
  (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) ||
  (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd);

class PathGroups {
  private readonly groups = new Map<string, string[]>();
  add(key: string, d: string) {
    const list = this.groups.get(key);
    if (list) list.push(d);
    else this.groups.set(key, [d]);
  }
  entries() {
    return [...this.groups.entries()];
  }
}

async function main(): Promise<void> {
  const cols = Number(arg("cols", "167"));
  const rows = Number(arg("rows", "41"));
  const out = arg("out", DEFAULT_OUT);
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 20 || rows < 8 || cols > 400 || rows > 200) {
    throw new Error("--cols/--rows must be integers in 20..400 / 8..200");
  }
  const defaultBox = cols === 167 && rows === 41;
  const boxW = Number(arg("box-width", defaultBox ? "1342" : String(cols * CELL_W)));
  const boxH = Number(arg("box-height", defaultBox ? "671" : String(rows * CELL_H)));
  if (!(boxW >= cols * CELL_W && boxH >= rows * CELL_H)) {
    throw new Error("--box-width/--box-height must be at least the canvas size (cols*8 x rows*16)");
  }

  const manifest = validateDashboardManifest(
    JSON.parse(readFileSync(join(DASHBOARD, "manifest.v1.json"), "utf8")),
  );
  const packJson = readFileSync(join(DASHBOARD, "demo_pack.v1.json"), "utf8");
  const pack = validateDashboardDemoPack(JSON.parse(packJson), manifest.runner_source_revision);
  const runnerModule = (await import(
    pathToFileURL(join(DASHBOARD, "runner/agent_mail_dashboard.js")).href
  )) as RunnerModule;
  runnerModule.initSync({ module: readFileSync(join(DASHBOARD, "runner/agent_mail_dashboard_bg.wasm")) });

  const runner = new runnerModule.AgentMailDashboardRunner(cols, rows);
  runner.loadDemoPack(packJson);
  runner.setReducedMotion(false);
  runner.setPaused(false);
  runner.init();
  const status = JSON.parse(runner.statusJson()) as Record<string, unknown>;
  const { spans, cells } = runner.takeFlatPatches();
  runner.free();

  const grid: Cell[] = Array.from({ length: cols * rows }, () => ({ bg: 0, fg: 0, glyph: 0, attrs: 0 }));
  let cursor = 0;
  for (let s = 0; s < spans.length; s += 2) {
    for (let i = 0; i < spans[s + 1]; i += 1, cursor += 1) {
      const target = spans[s] + i;
      if (target < grid.length) {
        grid[target] = {
          bg: cells[cursor * 4],
          fg: cells[cursor * 4 + 1],
          glyph: cells[cursor * 4 + 2],
          attrs: cells[cursor * 4 + 3],
        };
      }
    }
  }

  // Resolve each cell to final opaque colors, as FrankenTerm's Canvas2D path does.
  const resolved = grid.map((cell) => {
    const style = cell.attrs & 0xff;
    let bg = unpack(cell.bg);
    let fg = unpack(cell.fg);
    if (style & ATTR_REVERSE) [bg, fg] = [fg, bg];
    if (style & ATTR_DIM) fg = scaleRgb(fg, 0.6);
    if (style & ATTR_BOLD) fg = scaleRgb(fg, 1.2);
    if (style & ATTR_BLINK) fg = { ...fg, a: fg.a * 0.85 };
    if (style & ATTR_HIDDEN) fg = { ...fg, a: 0 };
    const bgFinal = over(bg, BASE);
    return { bg: hex(bgFinal), fg: fg.a > 0 ? hex(over(fg, bgFinal)) : null, glyph: cell.glyph, style };
  });

  // 1. Backgrounds: horizontal runs, then merged vertically.
  const baseHex = hex(BASE);
  const bgCount = new Map<string, number>();
  for (const c of resolved) bgCount.set(c.bg, (bgCount.get(c.bg) ?? 0) + 1);
  const canvasBg = [...bgCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? baseHex;
  type Rect = { x: number; y: number; w: number; h: number; color: string };
  let open = new Map<string, Rect>();
  const bgRects: Rect[] = [];
  for (let y = 0; y < rows; y += 1) {
    const next = new Map<string, Rect>();
    let x = 0;
    while (x < cols) {
      const color = resolved[y * cols + x].bg;
      let end = x + 1;
      while (end < cols && resolved[y * cols + end].bg === color) end += 1;
      if (color !== canvasBg) {
        const key = `${x}:${end}:${color}`;
        const previous = open.get(key);
        const rect = previous ?? { x, y, w: end - x, h: 0, color };
        rect.h += 1;
        if (!previous) bgRects.push(rect);
        next.set(key, rect);
      }
      x = end;
    }
    open = next;
  }
  const bgPaths = new PathGroups();
  for (const r of bgRects) {
    bgPaths.add(r.color, `M${r.x * CELL_W} ${r.y * CELL_H}h${r.w * CELL_W}v${r.h * CELL_H}h-${r.w * CELL_W}z`);
  }

  // 2. Box drawing as line segments, block elements and braille as rects.
  type Seg = { a: number; b: number; at: number; color: string; weight: number; dashed: boolean };
  const hSegs: Seg[] = [];
  const vSegs: Seg[] = [];
  const corners: { d: string; color: string; weight: number }[] = [];
  const blockPaths = new PathGroups();
  const textCells = new Set<number>();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const index = y * cols + x;
      const { glyph, fg } = resolved[index];
      if (!glyph || !fg) continue;
      const px = x * CELL_W;
      const py = y * CELL_H;
      const cx = px + CELL_W / 2;
      const cy = py + CELL_H / 2;
      const rounded = ROUNDED[glyph];
      if (rounded) {
        const d =
          rounded === "╭" ? `M${px + CELL_W} ${cy}Q${cx} ${cy} ${cx} ${py + CELL_H}` :
          rounded === "╮" ? `M${px} ${cy}Q${cx} ${cy} ${cx} ${py + CELL_H}` :
          rounded === "╯" ? `M${px} ${cy}Q${cx} ${cy} ${cx} ${py}` :
          `M${px + CELL_W} ${cy}Q${cx} ${cy} ${cx} ${py}`;
        corners.push({ d, color: fg, weight: 1 });
        continue;
      }
      const arms = BOX[glyph];
      if (arms) {
        const [left, right, up, down] = arms;
        const dashed = DASHED_V.has(glyph) || DASHED_H.has(glyph);
        if (left && left === right) hSegs.push({ a: px, b: px + CELL_W, at: cy, color: fg, weight: left, dashed });
        else {
          if (left) hSegs.push({ a: px, b: cx, at: cy, color: fg, weight: left, dashed });
          if (right) hSegs.push({ a: cx, b: px + CELL_W, at: cy, color: fg, weight: right, dashed });
        }
        if (up && up === down) vSegs.push({ a: py, b: py + CELL_H, at: cx, color: fg, weight: up, dashed });
        else {
          if (up) vSegs.push({ a: py, b: cy, at: cx, color: fg, weight: up, dashed });
          if (down) vSegs.push({ a: cy, b: py + CELL_H, at: cx, color: fg, weight: down, dashed });
        }
        continue;
      }
      const block = blockRects(glyph);
      if (block) {
        // Shades (░▒▓) blend the glyph color over the cell background.
        const color = block.alpha < 1 ? hex(over({ ...hexToRgb(fg), a: block.alpha }, hexToRgb(resolved[index].bg))) : fg;
        for (const [fx, fy, fw, fh] of block.rects) {
          blockPaths.add(color, `M${px + fx * CELL_W} ${py + fy * CELL_H}h${fw * CELL_W}v${fh * CELL_H}h-${fw * CELL_W}z`);
        }
        continue;
      }
      if (glyph >= 0x2800 && glyph <= 0x28ff) {
        const bits = glyph - 0x2800;
        const dots: [number, number][] = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]];
        dots.forEach(([dx, dy], bit) => {
          if (bits & (1 << bit)) blockPaths.add(fg, `M${px + 1 + dx * 4} ${py + 1 + dy * 4}h2v2h-2z`);
        });
        continue;
      }
      if (String.fromCodePoint(glyph).trim() !== "") textCells.add(index);
    }
  }
  const mergeSegs = (segs: Seg[]) => {
    segs.sort((p, q) => p.at - q.at || p.color.localeCompare(q.color) || p.weight - q.weight || Number(p.dashed) - Number(q.dashed) || p.a - q.a);
    const merged: Seg[] = [];
    for (const s of segs) {
      const last = merged[merged.length - 1];
      if (last && last.at === s.at && last.color === s.color && last.weight === s.weight && last.dashed === s.dashed && last.b === s.a) last.b = s.b;
      else merged.push({ ...s });
    }
    return merged;
  };
  const linePaths = new PathGroups();
  const lineKey = (color: string, weight: number, dashed: boolean) => `${color}|${weight}|${dashed ? 1 : 0}`;
  for (const s of mergeSegs(hSegs)) {
    if (s.weight === 3) {
      linePaths.add(lineKey(s.color, 1, s.dashed), `M${s.a} ${s.at - 1.5}H${s.b}M${s.a} ${s.at + 1.5}H${s.b}`);
    } else linePaths.add(lineKey(s.color, s.weight, s.dashed), `M${s.a} ${s.at}H${s.b}`);
  }
  for (const s of mergeSegs(vSegs)) {
    if (s.weight === 3) {
      linePaths.add(lineKey(s.color, 1, s.dashed), `M${s.at - 1.5} ${s.a}V${s.b}M${s.at + 1.5} ${s.a}V${s.b}`);
    } else linePaths.add(lineKey(s.color, s.weight, s.dashed), `M${s.at} ${s.a}V${s.b}`);
  }
  for (const c of corners) linePaths.add(lineKey(c.color, c.weight, false), c.d);

  // 3. Text runs: same style, joined across single spaces, pinned to the grid.
  type Run = { x0: number; x1: number; y: number; text: string };
  const textGroups = new Map<string, Run[]>();
  const styleKey = (i: number) => {
    const c = resolved[i];
    return `${c.fg}|${c.style & (ATTR_BOLD | ATTR_ITALIC | ATTR_UNDERLINE | ATTR_STRIKE)}`;
  };
  for (let y = 0; y < rows; y += 1) {
    let x = 0;
    while (x < cols) {
      const i = y * cols + x;
      if (!textCells.has(i)) {
        x += 1;
        continue;
      }
      const key = styleKey(i);
      let text = "";
      let end = x;
      while (end < cols) {
        const j = y * cols + end;
        if (textCells.has(j) && styleKey(j) === key) {
          const cp = resolved[j].glyph;
          text += String.fromCodePoint(cp);
          end += isWide(cp) ? 2 : 1;
          continue;
        }
        // Join across one blank cell when the run continues in the same style.
        const k = j + 1;
        if (end + 1 < cols && !textCells.has(j) && !resolved[j].glyph && textCells.has(k) && styleKey(k) === key) {
          text += " ";
          end += 1;
          continue;
        }
        if (end + 1 < cols && !textCells.has(j) && resolved[j].glyph === 0x20 && textCells.has(k) && styleKey(k) === key) {
          text += " ";
          end += 1;
          continue;
        }
        break;
      }
      const runs = textGroups.get(key) ?? [];
      runs.push({ x0: x, x1: end, y, text });
      textGroups.set(key, runs);
      x = end;
    }
  }

  const posterH = Math.round((POSTER_W * boxH) / boxW);
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${POSTER_W}" height="${posterH}" viewBox="0 0 ${boxW} ${boxH}" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="t">`,
    `<title id="t">Agent Mail dashboard: first frame of the replay (${pack.bootstrap.db_stats.projects} projects, ${pack.bootstrap.db_stats.agents} agents, ${pack.bootstrap.db_stats.messages} messages)</title>`,
    `<!-- Generated by scripts/dashboard-poster.ts from the runner's first frame at ${cols}x${rows} in a ${boxW}x${boxH} box; runner ${manifest.runner_source_revision.slice(0, 12)}, pack ${pack.provenance.content_sha256.slice(0, 12)} captured ${pack.provenance.captured_at}. -->`,
    `<rect width="100%" height="100%" fill="${baseHex}"/>`,
  );
  if (canvasBg !== baseHex) {
    parts.push(`<rect width="${cols * CELL_W}" height="${rows * CELL_H}" fill="${canvasBg}"/>`);
  }
  for (const [color, ds] of bgPaths.entries()) parts.push(`<path fill="${color}" d="${ds.join("")}"/>`);
  for (const [color, ds] of blockPaths.entries()) parts.push(`<path fill="${color}" d="${ds.join("")}"/>`);
  parts.push(`<g fill="none" stroke-linecap="square">`);
  for (const [key, ds] of linePaths.entries()) {
    const [color, weight, dashed] = key.split("|");
    const dash = dashed === "1" ? ` stroke-dasharray="3 3"` : "";
    parts.push(`<path stroke="${color}" stroke-width="${weight === "2" ? 2 : 1}"${dash} d="${ds.join("")}"/>`);
  }
  parts.push(`</g>`);
  parts.push(`<g font-family="${FONT_STACK}" font-size="${FONT_PX.toFixed(2)}" style="white-space:pre" xml:space="preserve">`);
  for (const [key, runs] of textGroups.entries()) {
    const [color, styleBits] = key.split("|");
    const style = Number(styleBits);
    const attrs = [`fill="${color}"`];
    if (style & ATTR_BOLD) attrs.push(`font-weight="700"`);
    if (style & ATTR_ITALIC) attrs.push(`font-style="italic"`);
    if (style & (ATTR_UNDERLINE | ATTR_STRIKE)) {
      attrs.push(`text-decoration="${[style & ATTR_UNDERLINE ? "underline" : "", style & ATTR_STRIKE ? "line-through" : ""].filter(Boolean).join(" ")}"`);
    }
    parts.push(`<g ${attrs.join(" ")}>`);
    for (const run of runs) {
      const width = (run.x1 - run.x0) * CELL_W;
      const fit = run.x1 - run.x0 > 1 ? ` textLength="${width}" lengthAdjust="spacing"` : "";
      parts.push(`<text x="${run.x0 * CELL_W}" y="${run.y * CELL_H + TEXT_BASELINE}"${fit}>${escapeXml(run.text)}</text>`);
    }
    parts.push(`</g>`);
  }
  parts.push(`</g>`, `</svg>`, ``);
  const svg = parts.join("\n");
  writeFileSync(out, svg);
  console.log(
    JSON.stringify({
      out,
      bytes: Buffer.byteLength(svg),
      cols,
      rows,
      frame_index: status.frame_index,
      active_screen: status.active_screen,
      counts: {
        projects: status.projects,
        agents: status.agents,
        messages: status.messages,
        active_reservations: status.active_reservations,
        pending_acknowledgements: status.pending_acknowledgements,
      },
    }),
  );
}

function hexToRgb(value: string): Rgba {
  const h = value.length === 4 ? value.slice(1).split("").map((c) => c + c).join("") : value.slice(1);
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
