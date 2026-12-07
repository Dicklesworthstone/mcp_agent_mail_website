import type { CSSProperties } from "react";
import { tools, tui } from "@/lib/facts";
import { path, r1 } from "./ops-kit";
import s from "./console-art.module.css";

/*
 * The console chapter's opener: the sixteen screens as a deck, each behind the last with its own key
 * on its tab (tui_screen_registry.rs), the Dashboard in front, drawn with the tiles its header really
 * shows (dashboard.rs:9387). In front of the deck, the answer an agent gets instead: `am robot status`
 * in TOON, from the CLI's golden file (tests/golden/cli/robot/status/toon.toon). The ribbon is the
 * console's themes: every theme's accents from data/tui.json, ordered by hue. The tabs light in turn,
 * the way a keypress steps through the screens.
 */

const W = 440;
const H = 352;
/** The front card, and the step from each card to the one behind it. */
const FX = 6;
const FY = 182;
const CW = 238;
const CH = 164;
const DX = 10.5;
const DY = -11;
/** The robot's panel, beside the Dashboard and in front of the deck. */
const RX = 252;
const RY = 190;
const RW = W - RX - 2;
const RH = H - RY - 2;

const screens = tui.screens;
const back = screens.slice(1);

/** The first header tiles on the Dashboard, in its own order (dashboard.rs:9387). */
const TILES = ["Messages", "Ack Pend", "Locks"];
/** Event rows: real tool names, each with the colour of the agent that made the call. */
const EVENTS: [string, string][] = [
  ["send_message", "var(--a-blue)"],
  ["fetch_inbox", "var(--a-green)"],
  ["reply_message", "var(--a-purple)"],
  ["search_messages", "var(--a-gold)"],
];
const known = new Set(tools.tools.map((t) => t.name));
const events = EVENTS.filter(([n]) => known.has(n));

/** A throughput line: a shape, not a measurement, and the same on the server and in the browser. */
const SPARK = [0.42, 0.5, 0.46, 0.58, 0.55, 0.68, 0.62, 0.74, 0.7, 0.66, 0.8, 0.76, 0.88, 0.82, 0.9, 0.86];

/** `am robot status` in TOON: lines of the CLI's golden file, cut to the panel's width. */
const TOON: [string, string][] = [
  ["_meta", ":"],
  ["  command", ": robot status"],
  ["  format", ": toon"],
  ["  agent", ": RedFox"],
  ["_alerts[1]{severity,summary,action}", ":"],
  ["", "  warn,One reservation expires soon,am robot reservations --expiring=30"],
  ["health", ": ok"],
  ["unread", ": 2"],
  ["urgent", ": 1"],
];
const COLS = Math.floor((RW - 18) / 6);

/** Hue of a #rrggbb colour, 0–360. */
function hue(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
/** Every theme's two accents, as one ribbon ordered by hue. */
const withColours = tui.themes.filter((t) => t.colors);
const ribbon = withColours
  .flatMap((t) => [t.colors!.accent, "accent2" in t.colors! ? (t.colors as { accent2: string }).accent2 : null])
  .filter((c): c is string => !!c)
  .sort((a, b) => hue(a) - hue(b));

export default function ConsoleArt() {
  const card = (k: number) => ({ x: FX + k * DX, y: FY + k * DY });
  const chart = { x: FX + 10, y: FY + 88, w: 104, h: 42 };
  const pts = SPARK.map((v, i): [number, number] => [chart.x + (i / (SPARK.length - 1)) * chart.w, chart.y + chart.h - v * chart.h]);

  return (
    <svg
      className={s.art}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`The console's ${screens.length} screens as a deck of cards, each with its key, the Dashboard in front; beside it, am robot status answering an agent in TOON.`}
    >
      <defs>
        <linearGradient id="console-art-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="console-art-pool">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.16" />
          <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
        </radialGradient>
        <filter id="console-art-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <ellipse cx={230} cy={200} rx={230} ry={150} fill="url(#console-art-pool)" />

      {/* The deck, back to front: every screen but the first, each on its key. */}
      {back
        .map((sc, i) => ({ sc, k: i + 1 }))
        .reverse()
        .map(({ sc, k }) => {
          const { x, y } = card(k);
          const depth = k / back.length;
          return (
            <g key={sc.id} style={{ "--depth": r1(1 - depth * 0.55) } as CSSProperties}>
              <rect x={r1(x)} y={r1(y)} width={CW} height={CH} rx={6} className={s.sheet} />
              <path d={`M${r1(x + 1)} ${r1(y + 11.5)}H${r1(x + CW - 1)}`} className={s.tabRule} />
              <text x={r1(x + 8)} y={r1(y + 9)} className={s.tab}>
                <tspan className={s.key}>{sc.key}</tspan>
                <tspan dx={6}>{sc.name}</tspan>
              </text>
              <rect
                x={r1(x + 3)}
                y={r1(y + 1.5)}
                width={sc.name.length * 6 + 26}
                height={9}
                rx={2}
                className={s.cursor}
                style={{ animationDelay: `${r1(k * 0.55)}s` }}
              />
            </g>
          );
        })}

      {/* The Dashboard, in front. */}
      <rect x={FX} y={FY} width={CW} height={CH} rx={7} className={s.glow} filter="url(#console-art-blur)" />
      <rect x={FX} y={FY} width={CW} height={CH} rx={7} className={s.front} />
      <path d={`M${FX + 1} ${FY + 20}H${FX + CW - 1}`} className={s.tabRule} />
      <rect x={FX + 7} y={FY + 5} width={12} height={11} rx={2.5} className={s.keyCap} />
      <text x={FX + 13} y={FY + 13.6} className={s.keyCapText}>
        {screens[0].key}
      </text>
      <text x={FX + 25} y={FY + 14} className={s.title}>
        {screens[0].name}
      </text>
      <circle cx={FX + CW - 12} cy={FY + 10.5} r={2.6} className={s.live} />

      {TILES.map((t, i) => {
        const w = (CW - 20 - 2 * 6) / 3;
        const x = FX + 10 + i * (w + 6);
        const y = FY + 28;
        return (
          <g key={t}>
            <rect x={r1(x)} y={y} width={r1(w)} height={44} rx={4} className={s.tile} />
            <text x={r1(x + 7)} y={y + 13} className={s.tileLabel}>
              {t}
            </text>
            <rect x={r1(x + 7)} y={y + 20} width={r1(w * (0.3 + i * 0.08))} height={7} rx={2} className={s.value} />
            <path
              d={path(
                [0, 1, 2, 3, 4, 5].map((j): [number, number] => [x + 7 + j * ((w - 14) / 5), y + 38 - ((j * 7 + i * 3) % 5)]),
                false,
              )}
              className={s.trend}
            />
          </g>
        );
      })}

      <text x={chart.x} y={chart.y - 3} className={s.tileLabel}>
        Throughput
      </text>
      {[0, 0.5, 1].map((g) => (
        <path key={g} d={`M${chart.x} ${r1(chart.y + 6 + g * (chart.h - 6))}H${chart.x + chart.w}`} className={s.grid} />
      ))}
      <path d={`${path(pts, false)}L${chart.x + chart.w} ${chart.y + chart.h}L${chart.x} ${chart.y + chart.h}Z`} fill="url(#console-art-area)" />
      <path d={path(pts, false)} className={s.line} />

      {events.map(([name, colour], i) => {
        const y = FY + 92 + i * 13.5;
        return (
          <g key={name}>
            <circle cx={FX + 126} cy={y - 3.5} r={2.6} style={{ fill: colour }} />
            <text x={FX + 133} y={y} className={s.event}>
              {name}
            </text>
          </g>
        );
      })}

      {/* The themes: every accent, ordered by hue. */}
      <text x={8} y={20} className={s.micro}>
        CONSOLE · {screens.length} SCREENS
      </text>
      {ribbon.map((c, i) => (
        <rect key={i} x={r1(8 + i * 1.4)} y={30} width={1.9} height={9} style={{ fill: c }} />
      ))}
      <text x={8} y={54} className={s.micro}>
        {withColours.length} THEMES
      </text>

      {/* The screen keys, along the Dashboard's foot. */}
      {screens.map((sc, i) => (
        <g key={sc.id}>
          <rect x={FX + 10 + i * 13.6} y={FY + CH - 22} width={11} height={13} rx={2.5} className={i === 0 ? s.keyCap : s.keyOff} />
          <text x={FX + 15.5 + i * 13.6} y={FY + CH - 12.3} className={i === 0 ? s.keyCapText : s.keyOffText}>
            {sc.key}
          </text>
        </g>
      ))}

      {/* The robot's answer. */}
      <rect x={RX} y={RY} width={RW} height={RH} rx={7} className={s.robot} />
      <path d={`M${RX + 1} ${RY + 20}H${RX + RW - 1}`} className={s.tabRule} />
      <text x={RX + 9} y={RY + 14} className={s.prompt}>
        <tspan className={s.dollar}>$</tspan> am robot status
      </text>
      {TOON.map(([k, v], i) => {
        const full = k + v;
        const cut = full.length > COLS ? full.slice(0, COLS - 1) + "…" : full;
        const key = cut.slice(0, Math.min(k.length, cut.length));
        return (
          <text key={i} x={RX + 9} y={RY + 35 + i * 12.4} className={s.toon}>
            <tspan className={s.toonKey}>{key}</tspan>
            {cut.slice(key.length)}
          </text>
        );
      })}
      <text x={RX + 9} y={r1(RY + 35 + TOON.length * 12.4)} className={s.prompt}>
        <tspan className={s.dollar}>$</tspan>
      </text>
      <rect x={RX + 21} y={r1(RY + 35 + TOON.length * 12.4 - 9)} width={6} height={11} className={s.caret} />
    </svg>
  );
}
