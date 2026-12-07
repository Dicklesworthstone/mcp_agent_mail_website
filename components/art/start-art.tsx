import { siteConfig } from "@/lib/content";
import { clients, tui } from "@/lib/facts";
import { r1 } from "./ops-kit";
import s from "./start-art.module.css";

/*
 * The start chapter's opener: one terminal, from the one-line install to `am`. The command is the
 * site's own (siteConfig.install.unix), wrapped at the terminal's width on a path boundary. The four
 * steps are the installer's (install.sh in mcp_agent_mail_rust: the minisign signature on the
 * release manifest and the archive's SHA-256, ~/.local/bin, an MCP entry for each detected agent,
 * then `am`); the chips are the coding agents `am setup` knows (data/clients.json), lighting up one
 * after another as each is configured; and the strip at the foot is the console's own tab bar, the
 * screens' keys and short names from data/tui.json.
 */

const W = 440;
const H = 352;
/** The terminal window's left edge and width; its height follows from what it shows. */
const TX = 4;
const TW = 410;
const BAR = 22;
/** The two windows behind it, up and to the right. */
const BEHIND: [number, number][] = [
  [24, -18],
  [12, -9],
];
/** Text metrics: 10 px JetBrains Mono advances 6 px a column. */
const PAD = 14;
const CHAR = 6;
const LH = 15;
const COLS = Math.floor((TW - 2 * PAD) / CHAR);

/** The command, wrapped after the last "/" that fits, the way a terminal shows a pasted line. */
function wrap(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > COLS) {
    const cut = rest.lastIndexOf("/", COLS - 1) + 1 || COLS;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...out, rest];
}
const command = wrap(`$ ${siteConfig.install.unix}`);

const STEPS = [
  { verb: "verify", what: "minisign signature · SHA-256" },
  { verb: "install", what: "am → ~/.local/bin" },
  { verb: "configure", what: "MCP → 127.0.0.1:8765/mcp/" },
];
const START = { verb: "start", what: `server :8765 · console, ${tui.screens.length} screens` };

const names = clients.clients.map((c) => c.name);
const CHIP_GAP = 6;
const CHIP_W = (TW - 2 * PAD - 2 * CHIP_GAP) / 3;
const CHIP_ROW = 21;
/** Seconds between one chip lighting and the next. */
const BEAT = 0.42;

/* Lay the session out top to bottom, then stand the window on the art's foot. */
let cursor = BAR + 22;
const next = (gap = 0) => {
  cursor += gap;
  const at = cursor;
  cursor += LH;
  return at;
};
const cmdY = command.map(() => next());
const stepY = STEPS.map((_, i) => next(i === 0 ? 7 : 0));
const chipY = cursor + 1;
cursor = chipY + Math.ceil(names.length / 3) * CHIP_ROW + 13;
const runY = next();
const startY = next();
const tabsY = cursor + 7;
/** The tab bar is the window's foot, as the title bar is its head. */
const TH = tabsY + 18;
const TY = H - 6 - TH;

/** The console's tab bar: key and short name per screen, as many as the width shows. */
let tx = PAD + 6;
const tabs = tui.screens.map((sc) => {
  const label = `${sc.key} ${sc.short}`;
  const at = tx;
  tx += label.length * CHAR + 14;
  return { id: sc.id, key: sc.key, short: sc.short, x: at, w: label.length * CHAR + 8 };
});

export default function StartArt() {
  const x0 = TX + PAD;
  return (
    <svg
      className={s.art}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`A terminal running the one-line installer: it verifies the release signature, installs am, configures ${names.length} coding agents (${names.join(", ")}), and then am starts the server and the console.`}
    >
      <defs>
        <radialGradient id="start-art-pool">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="start-art-bar" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.16" />
          <stop offset="0.6" stopColor="var(--chapter)" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient id="start-art-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.72" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="start-art-tabs" maskUnits="userSpaceOnUse" x={x0} y={TY + tabsY - 2} width={TW - 2 * PAD} height={22}>
          <rect x={x0} y={TY + tabsY - 2} width={TW - 2 * PAD} height={22} fill="url(#start-art-fade)" />
        </mask>
        <filter id="start-art-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      <ellipse cx={TX + TW / 2} cy={TY + TH * 0.6} rx={250} ry={170} fill="url(#start-art-pool)" />
      {BEHIND.map(([dx, dy], i) => (
        <rect key={i} x={TX + dx} y={TY + dy} width={TW} height={TH} rx={9} className={i === 0 ? s.far : s.near} />
      ))}
      <rect x={TX} y={TY} width={TW} height={TH} rx={9} className={s.glow} filter="url(#start-art-blur)" />
      <rect x={TX} y={TY} width={TW} height={TH} rx={9} className={s.window} />
      <path
        d={`M${TX + 9} ${TY}H${TX + TW - 9}A9 9 0 0 1 ${TX + TW} ${TY + 9}V${TY + BAR}H${TX}V${TY + 9}A9 9 0 0 1 ${TX + 9} ${TY}Z`}
        fill="url(#start-art-bar)"
      />
      <path d={`M${TX} ${TY + BAR}H${TX + TW}`} className={s.rule} />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={TX + 14 + i * 12} cy={TY + 11} r={3.6} className={s.light} />
      ))}
      <text x={TX + TW / 2} y={TY + 15} className={s.bar}>
        bash · install.sh
      </text>

      {command.map((t, i) => (
        <text key={i} x={x0} y={TY + cmdY[i]} className={s.cmd}>
          {i === 0 ? (
            <>
              <tspan className={s.dollar}>$</tspan>
              {t.slice(1)}
            </>
          ) : (
            `  ${t}`
          )}
        </text>
      ))}

      {[...STEPS.map((st, i) => ({ ...st, y: stepY[i] })), { ...START, y: startY }].map((st) => (
        <g key={st.verb}>
          <text x={x0} y={TY + st.y} className={s.check}>
            ✓
          </text>
          <text x={x0 + 2 * CHAR} y={TY + st.y} className={s.verb}>
            {st.verb}
          </text>
          <text x={x0 + 13 * CHAR} y={TY + st.y} className={s.what}>
            {st.what}
          </text>
        </g>
      ))}

      {names.map((n, i) => {
        const x = r1(x0 + (i % 3) * (CHIP_W + CHIP_GAP));
        const y = TY + chipY + Math.floor(i / 3) * CHIP_ROW;
        return (
          <g key={n}>
            <rect x={x} y={y} width={r1(CHIP_W)} height={16} rx={8} className={s.chip} />
            <rect x={x} y={y} width={r1(CHIP_W)} height={16} rx={8} className={s.flash} style={{ animationDelay: `${r1(i * BEAT)}s` }} />
            <circle cx={r1(x + 8.5)} cy={y + 8} r={2.5} className={s.dot} />
            <text x={r1(x + 15)} y={y + 11.5} className={s.client}>
              {n}
            </text>
          </g>
        );
      })}

      <text x={x0} y={TY + runY} className={s.cmd}>
        <tspan className={s.dollar}>$</tspan> am
      </text>

      {/* The console takes the terminal: its tab bar. */}
      <path
        d={`M${TX} ${TY + tabsY - 4}H${TX + TW}V${TY + TH - 9}A9 9 0 0 1 ${TX + TW - 9} ${TY + TH}H${TX + 9}A9 9 0 0 1 ${TX} ${TY + TH - 9}Z`}
        className={s.tabBand}
      />
      <path d={`M${TX} ${TY + tabsY - 4}H${TX + TW}`} className={s.rule} />
      <g mask="url(#start-art-tabs)">
        {tabs.map((t, i) => (
          <g key={t.id}>
            {i === 0 && <rect x={TX + t.x - 4} y={TY + tabsY} width={t.w} height={14} rx={3} className={s.tabOn} />}
            <text x={TX + t.x} y={TY + tabsY + 10.5} className={i === 0 ? s.tabTextOn : s.tabText}>
              <tspan className={i === 0 ? undefined : s.tabKey}>{t.key}</tspan> {t.short}
            </text>
          </g>
        ))}
      </g>

      <text x={8} y={20} className={s.micro}>
        START · ONE LINE, ONE COMMAND
      </text>
    </svg>
  );
}
