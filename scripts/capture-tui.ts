/**
 * Captures every screen of the console from the live hero terminal (the real
 * FrankenTUI build running in WebAssembly) and writes one optimised WebP per
 * screen to public/images/tui/<id>.webp, plus public/images/tui/capture.json
 * recording what was captured and from which runner build.
 *
 * The hero replay carries populated views of all sixteen screens and switches
 * between them on the shell keys (1-9, 0, ! @ # $ % ^), so the script focuses
 * the canvas, presses each key, waits for the terminal to report the screen,
 * lets the frame settle and screenshots the canvas. Each PNG is scaled to the
 * target width and encoded as WebP inside the same headless Chrome (no image
 * tooling needed), lowering the quality until it fits the byte budget.
 *
 *   bun scripts/capture-tui.ts [--base http://127.0.0.1:8783/] [--width 960] \
 *     [--max-bytes 61440] [--viewport 1032] [--dpr 2] [--out public/images/tui]
 *
 * The default 1032 px viewport gives the hero a 120 x 30 cell terminal
 * (960 x 480 CSS px), rendered at 2x and scaled to 960 px wide.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright-core";

interface Screen {
  id: string;
  key: string;
  name: string;
}

const ROOT = join(__dirname, "..");
const args = process.argv.slice(2);
function arg(name: string, fallback: string): string {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const BASE = arg("base", "http://127.0.0.1:8783/");
const WIDTH = Number(arg("width", "960"));
const MAX_BYTES = Number(arg("max-bytes", String(60 * 1024)));
const VIEWPORT = Number(arg("viewport", "1032"));
const DPR = Number(arg("dpr", "2"));
// resolve, not join: an absolute --out is used as given rather than nested under the repo.
const OUT = resolve(ROOT, arg("out", "public/images/tui"));

const TERMINAL = '[data-testid="hero-agent-mail-terminal"]';
const CANVAS = '[data-testid="hero-agent-mail-canvas"]';

/** The shell key for a screen, as Playwright names it on a US layout. */
function keyFor(key: string): string {
  const shifted: Record<string, string> = {
    "!": "Shift+Digit1",
    "@": "Shift+Digit2",
    "#": "Shift+Digit3",
    $: "Shift+Digit4",
    "%": "Shift+Digit5",
    "^": "Shift+Digit6",
  };
  return shifted[key] ?? key;
}

/**
 * Scale a PNG to `width` and encode it as WebP under `maxBytes`, in the page's own canvas. The
 * source is cropped to the terminal's exact cell grid (`aspect` = rows*16 / cols*8), so a
 * fractional element box never adds a stray pixel row.
 */
async function toWebp(page: Page, png: Buffer, width: number, aspect: number, maxBytes: number) {
  return page.evaluate(
    async ({ b64, width, aspect, maxBytes }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const height = Math.round(width * aspect);
      const srcH = Math.min(img.naturalHeight, Math.round(img.naturalWidth * aspect));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, 0, 0, width, height);
      let out = { b64: "", bytes: 0, quality: 0 };
      for (const quality of [0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4]) {
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/webp", quality),
        );
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        out = { b64: btoa(bin), bytes: buf.length, quality };
        if (buf.length <= maxBytes) break;
      }
      return { ...out, width, height };
    },
    { b64: png.toString("base64"), width, aspect, maxBytes },
  );
}

const tui = JSON.parse(readFileSync(join(ROOT, "data/tui.json"), "utf8")) as { screens: Screen[] };
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: VIEWPORT, height: 900 },
    deviceScaleFactor: DPR,
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  // A dev server may compile the page on first request; give it time.
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(
    (sel) => document.querySelector(sel)?.getAttribute("data-active-screen") === "dashboard",
    TERMINAL,
    { timeout: 120_000 },
  );
  const manifest = (await page.evaluate(async () => {
    const r = await fetch("/agent-mail-dashboard/manifest.v1.json", { cache: "no-store" });
    return r.json();
  })) as { built_at: string; runner_source_revision: string };
  const geometry = await page.evaluate(() => {
    const box = document.querySelector("[data-terminal-cols]") as HTMLElement | null;
    return { cols: Number(box?.dataset.terminalCols), rows: Number(box?.dataset.terminalRows) };
  });

  const canvas = page.locator(CANVAS);
  await canvas.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1_200);
  await canvas.focus();
  // The hero shows a "Ctrl+Esc returns keyboard focus" hint over the canvas while it has focus.
  await page.evaluate(() => {
    for (const p of document.querySelectorAll("p")) {
      if (p.textContent?.includes("Ctrl+Esc")) (p as HTMLElement).style.display = "none";
    }
  });

  const shots: { id: string; key: string; name: string; file: string; width: number; height: number; bytes: number; quality: number }[] = [];
  // Visit the dashboard last so the replay has moved on from its first frame when it is captured.
  const order = [...tui.screens.slice(1), tui.screens[0]];
  for (const screen of order) {
    await page.keyboard.press(keyFor(screen.key));
    await page.waitForFunction(
      ({ sel, id }) => document.querySelector(sel)?.getAttribute("data-active-screen") === id,
      { sel: TERMINAL, id: screen.id },
      { timeout: 10_000 },
    );
    await page.waitForTimeout(900);
    await page.mouse.move(0, 0);
    const png = await canvas.screenshot({ type: "png" });
    const webp = await toWebp(page, png, WIDTH, (geometry.rows * 16) / (geometry.cols * 8), MAX_BYTES);
    const slug = screen.id.replace(/_/g, "-");
    const file = `${slug}.webp`;
    writeFileSync(join(OUT, file), Buffer.from(webp.b64, "base64"));
    shots.push({ id: screen.id, key: screen.key, name: screen.name, file, width: webp.width, height: webp.height, bytes: webp.bytes, quality: webp.quality });
    console.log(`${screen.key.padEnd(2)} ${screen.id.padEnd(16)} ${webp.width}x${webp.height} ${webp.bytes} B q=${webp.quality}`);
  }

  const record = {
    by: "scripts/capture-tui.ts",
    captured_at: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
    from: BASE,
    runner_built_at: manifest.built_at,
    runner_source_revision: manifest.runner_source_revision,
    terminal: { ...geometry, viewport: VIEWPORT, dpr: DPR },
    screens: tui.screens.map((s) => shots.find((x) => x.id === s.id)!),
  };
  writeFileSync(join(OUT, "capture.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`runner built_at ${manifest.built_at}; ${geometry.cols}x${geometry.rows} cells`);
  await context.close();
} finally {
  await browser.close();
}
