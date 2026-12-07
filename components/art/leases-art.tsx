import { facts } from "@/lib/facts";
import { CRATE_FILES } from "./cmld-repo";
import { path, r1, view, type Pt } from "./cmld-kit";
import s from "./leases-art.module.css";

/*
 * The leases opener: the Agent Mail repository as a city. One district per crate directory, one
 * tower per source file (its nine longest), as tall as the file is long (components/art/cmld-repo.ts).
 * The leases are the ones the reservation map below shows: GreenCastle holds the db crate,
 * GoldFox storage, BlueLake one file in tools; RedStone's claim on db's pool.rs bounced.
 */

const W = 480;
const H = 400;
const PITCH = 15;
const LOT = 3.5;
const PLATE = 3 * LOT + 2 * 0.55;
const v = view(238, 166, 4.1);

/**
 * `at`: where the label sits in the picture (its end when `end` is set); it hangs from the tallest
 * tower the lease holds, or from `pin`.
 */
type Lease = { agent: string; colour: string; crate: string; file?: string; glob: string; at: Pt; end?: boolean; pin?: string };
const LEASES: Lease[] = [
  { agent: "GreenCastle", colour: "var(--a-green)", crate: "mcp-agent-mail-db", glob: "db/src/**", at: [212, 50], end: true, pin: "reconstruct.rs" },
  { agent: "GoldFox", colour: "var(--a-gold)", crate: "mcp-agent-mail-storage", glob: "storage/src/**", at: [340, 106] },
  { agent: "BlueLake", colour: "var(--a-blue)", crate: "mcp-agent-mail-tools", file: "messaging.rs", glob: "tools/src/messaging.rs", at: [24, 120] },
];
/** The bounced claim: RedStone asked for a file inside GreenCastle's lease. */
const CONTESTED = { crate: "mcp-agent-mail-db", file: "pool.rs", by: "RedStone", holder: "GreenCastle" };

/** Grid slots, back to front, so the largest crates stand at the back of the city. */
const SLOTS: Pt[] = [
  [0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2], [3, 0], [2, 1], [1, 2], [0, 3], [3, 1], [2, 2], [1, 3], [3, 2], [2, 3], [3, 3],
];
/** Lots inside a district, back to front: the longest file takes the back corner. */
const LOTS: Pt[] = [[0, 0], [1, 0], [0, 1], [2, 0], [1, 1], [0, 2], [2, 1], [1, 2], [2, 2]];

const LANDMARKS = ["mcp-agent-mail-guard"];

const height = (lines: number) => 0.36 * lines ** 0.37;
const short = (crate: string) => crate.replace(/^mcp-agent-mail-?/, "") || "mcp-agent-mail";

/**
 * A label for a point in the city: a line rises from `at` and runs along under the two lines of
 * text set at `label` (their start, or their end when `end` is set). Mono text is 0.6em a glyph.
 */
function Callout({ at, label, colour, title, sub, end = false, dot = true }: { at: Pt; label: Pt; colour: string; title: string; sub: string; end?: boolean; dot?: boolean }) {
  const [ax, ay] = at;
  const [tx, ty] = label;
  /** The leader for a label block `w` wide, underlined at `uy`. */
  const leader = (w: number, uy: number) => {
    const [l, r] = end ? [tx - w, tx] : [tx, tx + w];
    return path([[ax, ay], [ax, uy], ...((ax < l ? [[r, uy]] : ax > r ? [[l, uy]] : [[l, uy], [r, uy]]) as Pt[])]);
  };
  return (
    <g className={s.tag}>
      <path d={leader(Math.max(title.length * 7.5, sub.length * 7.2), ty + 22)} fill="none" stroke={colour} strokeOpacity="0.6" className={s.wide} />
      <path d={leader(title.length * 9, ty + 7)} fill="none" stroke={colour} strokeOpacity="0.6" className={s.narrow} />
      {dot && <circle cx={r1(ax)} cy={r1(ay)} r="2.4" fill={colour} />}
      <text x={r1(tx)} y={r1(ty)} textAnchor={end ? "end" : "start"} className={s.who} fill={colour}>
        {title}
      </text>
      <text x={r1(tx)} y={r1(ty + 15)} textAnchor={end ? "end" : "start"} className={s.glob}>
        {sub}
      </text>
    </g>
  );
}

function city() {
  const crates = [...facts.crates].sort((a, b) => b.lines - a.lines).filter((c) => CRATE_FILES[c.name]);
  const districts = crates.map((c, i) => ({ name: c.name, x: SLOTS[i]![0] * PITCH, y: SLOTS[i]![1] * PITCH }));
  const towers = districts.flatMap((d) =>
    CRATE_FILES[d.name]!.map(([file, lines], k) => ({
      crate: d.name,
      file,
      x: d.x + LOTS[k]![0] * (LOT + 0.55),
      y: d.y + LOTS[k]![1] * (LOT + 0.55),
      h: height(lines),
    })),
  );
  towers.sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
  return { districts, towers };
}

function leaseOf(t: { crate: string; file: string }) {
  return LEASES.find((l) => l.crate === t.crate && (!l.file || l.file === t.file));
}

export default function LeasesArt() {
  const { districts, towers } = city();
  const contested = towers.find((t) => t.crate === CONTESTED.crate && t.file === CONTESTED.file)!;
  const roof = (t: (typeof towers)[number]): Pt => v.p(t.x + LOT / 2, t.y + LOT / 2, t.h);

  /** A lease's boundary on the ground: its district, or the one lot it holds. */
  const bounds = (l: Lease) => {
    const d = districts.find((x) => x.name === l.crate)!;
    const t = l.file ? towers.find((x) => x.crate === l.crate && x.file === l.file)! : null;
    const [x, y, w] = t ? [t.x - 0.6, t.y - 0.6, LOT + 1.2] : [d.x - 0.9, d.y - 0.9, PLATE + 1.8];
    return v.tile(x, y, w, w);
  };
  /** Where a lease's label hangs from: its pinned tower, or the top of its tallest. */
  const anchor = (l: Lease) => {
    const held = towers.filter((t) => leaseOf(t) === l && t !== contested);
    return roof(held.find((t) => t.file === l.pin) ?? held.reduce((a, b) => (b.h > a.h ? b : a)));
  };
  const lock = roof(contested);
  const tallest = Math.max(...towers.map((t) => t.h));

  return (
    <div className={s.art}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label={`The Agent Mail repository as a city: ${districts.length} crate directories, one tower per source file, as tall as the file is long. GreenCastle holds the db crate, GoldFox holds storage and BlueLake holds tools' messaging.rs. RedStone's claim on db's ${CONTESTED.file} bounced off ${CONTESTED.holder}'s lease.`}
      >
        <defs>
          <pattern id="ls-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="color-mix(in srgb, var(--refuse) 22%, #0a0f16)" />
            <path d="M0 0V5" stroke="var(--refuse)" strokeWidth="2" />
          </pattern>
          {/* Floors on the towers' faces, sheared to lie along each face. */}
          {[26.57, -26.57].map((k, i) => (
            <pattern key={k} id={`ls-floors-${i}`} width="8" height="2.6" patternUnits="userSpaceOnUse" patternTransform={`skewY(${k})`}>
              <path d="M0 0.4H8" stroke="#fff" strokeOpacity="0.07" strokeWidth="0.8" />
            </pattern>
          ))}
          <filter id="ls-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        {/* The ground: a plate per district, and the leases drawn on it. */}
        {districts.map((d) => (
          <path key={d.name} d={v.tile(d.x - 1.7, d.y - 1.7, PITCH, PITCH)} fill="#070b11" stroke="var(--line)" strokeWidth="0.7" />
        ))}
        {districts.map((d) => (
          <path key={d.name} d={v.tile(d.x, d.y, PLATE, PLATE)} fill="#0b121b" stroke="var(--line-2)" strokeWidth="0.7" />
        ))}
        {LEASES.map((l) => (
          <path key={l.agent} d={bounds(l)} fill={l.colour} fillOpacity="0.1" stroke={l.colour} strokeWidth="1.3" strokeDasharray="5 3.5" className={s.lease} />
        ))}

        {/* The towers, back to front. */}
        {towers.map((t) => {
          const l = leaseOf(t);
          const hot = t === contested;
          const [right, left, top] = v.box(t.x, t.y, LOT, LOT, t.h);
          const tint = (k: number) => (l ? `color-mix(in srgb, ${l.colour} ${k}%, #080d14)` : k > 20 ? "#121c28" : "#0d151f");
          const glow = Math.round(8 + 34 * (t.h / tallest));
          return (
            <g key={`${t.crate}/${t.file}`}>
              <path d={right} fill={tint(30)} />
              <path d={left} fill={tint(18)} />
              {t.h > 4 && <path d={right} fill="url(#ls-floors-1)" />}
              {t.h > 4 && <path d={left} fill="url(#ls-floors-0)" />}
              <path d={top} fill={l ? l.colour : `color-mix(in srgb, var(--chapter) ${glow}%, #16212d)`} fillOpacity={l ? 0.92 : 1} stroke={l ? "none" : "var(--line-3)"} strokeWidth="0.6" />
              {hot && (
                <g>
                  <path d={right} fill="url(#ls-hatch)" />
                  <path d={left} fill="url(#ls-hatch)" opacity="0.75" />
                  <path d={top} fill="url(#ls-hatch)" stroke="var(--refuse)" strokeWidth="1" />
                </g>
              )}
            </g>
          );
        })}

        <ellipse cx={r1(lock[0])} cy={r1(lock[1])} rx="16" ry="8" fill="none" stroke="var(--refuse)" strokeWidth="1.4" className={s.ripple} />

        {/* A landmark: the guard, whose Git hooks enforce the leases. */}
        {LANDMARKS.map((c) => {
          const t = towers.filter((x) => x.crate === c).reduce((a, b) => (b.h > a.h ? b : a));
          const [x, y] = roof(t);
          return (
            <text key={c} x={r1(x)} y={r1(y - 9)} textAnchor="middle" className={`${s.glob} ${s.mark}`}>
              {short(c)}/{t.file}
            </text>
          );
        })}

        {/* Who holds what: a dot on the roof, a line up to the label, underlining it. */}
        {LEASES.map((l) => (
          <Callout key={l.agent} at={anchor(l)} label={l.at} colour={l.colour} title={l.agent} sub={l.glob} end={l.end} />
        ))}

        {/* The bounced claim: a lock over the file, and who asked for it. */}
        <Callout at={[lock[0], lock[1] - 26]} label={[lock[0] + 18, 50]} colour="var(--refuse)" title={`✕ ${CONTESTED.by} · ${CONTESTED.file}`} sub={`held by ${CONTESTED.holder}`} dot={false} />
        <g transform={`translate(${r1(lock[0])} ${r1(lock[1] - 26)})`}>
          <g className={s.lock}>
            <circle r="15" fill="var(--refuse)" opacity="0.28" filter="url(#ls-glow)" />
            <path d="M-4.6 -3V-7a4.6 4.6 0 0 1 9.2 0V-3" fill="none" stroke="var(--refuse)" strokeWidth="2.2" />
            <rect x="-7.5" y="-3.5" width="15" height="11.5" rx="2.2" fill="var(--refuse)" />
            <circle cy="1.6" r="1.8" fill="#05080d" />
          </g>
        </g>

        <text x="22" y={H - 14} className={s.caption}>
          crates/ · {facts.counts.crateDirs} crates · one tower per file, tall as its lines
        </text>
      </svg>
    </div>
  );
}
