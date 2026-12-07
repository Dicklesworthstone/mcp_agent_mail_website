import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import { tui } from "@/lib/facts";
import s from "./theme-wall.module.css";

/*
 * Every built-in theme as a miniature console screen drawn in its declared palette: the surface
 * and tab strip, the accent on the active tab, foreground text and the semantic colours. Dark
 * themes come first, then light (data/tui.json's `light` flag, WCAG luminance of the background),
 * each group ordered by the hue of its accent so the tab strips run round the colour wheel.
 */

interface Palette {
  bg: string;
  fg: string;
  accent: string;
  accent2?: string;
  surface?: string;
  muted?: string;
  success?: string;
  warning?: string;
  error?: string;
  info?: string;
}
interface Theme {
  id: string;
  name: string;
  light?: boolean;
  colors?: Palette;
}

function hue(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const themes = (tui.themes as Theme[]).filter((t): t is Theme & { colors: Palette } => Boolean(t.colors));
const byHue = (a: Theme & { colors: Palette }, b: Theme & { colors: Palette }) => hue(a.colors.accent) - hue(b.colors.accent);
const groups = [
  { label: "Dark", items: themes.filter((t) => !t.light).sort(byHue) },
  { label: "Light", items: themes.filter((t) => t.light).sort(byHue) },
];
const tabs = tui.screens.slice(0, 3);
/** A fixed little histogram for the status bar, in tenths of its height. */
const SPARK = [3, 5, 4, 7, 6, 9, 8, 6];
/**
 * The histogram as one path in px (the bar box is 0.62rem, 9.92 px, tall): 3 px bars 1 px apart,
 * their top corners rounded by 1 px. One path per tile instead of eight boxes.
 */
const SPARK_H = 9.92;
const SPARK_W = SPARK.length * 4 - 1;
const SPARK_PATH = SPARK.map((h, i) => {
  const top = +(SPARK_H * (1 - h / 10)).toFixed(3);
  return `M${i * 4} ${SPARK_H}V${top + 1}a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1V${SPARK_H}z`;
}).join("");

function vars(c: Palette): CSSProperties {
  return {
    "--bg": c.bg,
    "--fg": c.fg,
    "--ac": c.accent,
    "--ac2": c.accent2 ?? c.accent,
    "--sf": c.surface ?? c.bg,
    "--mu": c.muted ?? c.fg,
    "--ok": c.success ?? c.fg,
    "--wa": c.warning ?? c.fg,
    "--er": c.error ?? c.fg,
    "--in": c.info ?? c.accent,
  } as CSSProperties;
}

export default function ThemeWall() {
  return (
    <Figure
      title="Every built-in theme"
      tag="Ctrl+T"
      foot={
        <>
          Declared palettes from frankentui 0.7.0 (<code>ftui-extras/src/theme.rs</code>) and Agent Mail&apos;s own{" "}
          <code>tui_theme.rs</code>, recorded in <code>data/tui.json</code>. Dark and light follow the background&apos;s
          luminance; each row runs by accent hue.
        </>
      }
    >
      <div className={s.root}>
        {groups.map((g) => (
          <section key={g.label} className={s.group} aria-label={`${g.label} themes`}>
            <div className={s.groupHead}>
              <b>{g.label}</b>
              <span>{g.items.length}</span>
            </div>
            <ul className={s.grid}>
              {g.items.map((t) => {
                const c = t.colors;
                return (
                  <li
                    key={t.id}
                    className={`${s.tile} ${t.light ? s.light : ""}`}
                    style={vars(c)}
                    title={`${t.name}: background ${c.bg}, text ${c.fg}, accent ${c.accent}`}
                  >
                    <div className={s.screen} aria-hidden="true">
                      <div className={s.tabs}>
                        {tabs.map((sc, i) => (
                          <span key={sc.id} className={i === 0 ? s.on : undefined}>
                            {sc.key} {sc.short}
                          </span>
                        ))}
                      </div>
                      {/* The same four lines in every tile; their coloured words are drawn by the CSS. */}
                      <div className={s.body}>
                        <span> → GreenCastle</span>
                        <span> auth refactor</span>
                        <span> </span>
                        <span> </span>
                      </div>
                      {/* On a phone the text lines become bars in the same colours (CSS), so nothing drops below 10 px. */}
                      <div className={s.mini}>
                        <span />
                        <span />
                        <span />
                        <span />
                      </div>
                      <div className={s.status}>
                        <span>req 42k</span>
                        <svg className={s.spark} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none">
                          <path d={SPARK_PATH} />
                        </svg>
                      </div>
                    </div>
                    <p className={s.name}>
                      {t.name}
                      {t.id === "default" && <span className={s.badge}>default</span>}
                      {t.id === "frankenstein" && <span className={s.badge}>Agent Mail&apos;s own</span>}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Figure>
  );
}
