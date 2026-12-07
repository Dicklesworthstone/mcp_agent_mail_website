import { perf } from "@/lib/facts";
import { iso, r1, times } from "./ops-kit";
import s from "./speed-art.module.css";

/*
 * The speed chapter's opener: a skyline of fixes. Each tower is one workload from the repository's
 * performance artifacts: the glass envelope is how long it took before the fix, the solid tower
 * inside is how long it takes after, and the label is the ratio. Every tower stands on one base line
 * and one log-time axis, 1 ms to 20 s (the axis perf-wins.tsx draws), so a decade is the same height
 * everywhere and the wall behind reads true for all of them.
 *   archive writes at p95, the batch-write fix (perf.archiveWrite, remeasured rows only)
 *   CPU per lookup (perf.queryPath), the canonical-ID cache (perf.canonicalIdCache, median p50), and
 *   fetch_inbox p99 under the write soak, v0.3.37 against v0.3.38 (perf.soakFetchInbox)
 * The wrapper is a size container, so the small labels under the towers go when the art is narrow.
 */

const W = 440;
const H = 352;
/** The log-time axis, and the base line every tower stands on. */
const LO_MS = 1;
const HI_MS = 20_000;
const TALL = 228;
const BASE = 286;
const zOf = (ms: number) => (Math.log10(ms / LO_MS) / Math.log10(HI_MS / LO_MS)) * TALL;
const DECADES = [1, 10, 100, 1000, 10_000];
const decade = (ms: number) => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`);

interface Tower {
  name: string;
  before: number;
  after: number;
}

/** Short names under the towers: batch sizes, and the two lookups. */
const SHORT: Record<string, string> = {
  "batch-1": "1",
  "batch-10": "10",
  "batch-100": "100",
  "batch-1000": "1k",
  "single-attachment": "att.",
  "reservation lookup": "lease",
  "message lookup": "msg",
};
const soak = perf.soakFetchInbox.rows;
const v38 = soak.find((r) => r.release === "v0.3.38")!;
const v37 = soak.find((r) => r.pair === v38.pair && r.release === "v0.3.37")!;
const cache = perf.canonicalIdCache.summary;

/** Each group's towers, with what was measured written under them. */
const GROUPS: { name: string; towers: Tower[] }[] = [
  {
    name: "archive write p95",
    towers: perf.archiveWrite.rows
      .filter((r) => r.remeasured)
      .map((r) => ({ name: SHORT[r.point] ?? r.point, before: r.pre.p95 / 1000, after: r.post.p95 / 1000 })),
  },
  {
    name: "CPU/lookup",
    towers: perf.queryPath.rows.map((r) => ({ name: SHORT[r.query] ?? r.query, before: r.legacyCpuMs, after: r.candidateCpuMs })),
  },
  { name: "p50", towers: [{ name: "cache", before: cache.controlMedianP50Ms, after: cache.candidateMedianP50Ms }] },
  { name: "p99", towers: [{ name: "inbox", before: v37.p99S * 1000, after: v38.p99S * 1000 }] },
];

/** Screen spacing of the towers, the extra gap between groups, and each tower's footprint. */
const STEP = 37;
const GAP = 11;
const SIDE = 14.5;
const LEFT = 64;
const O = iso(0, 0);

let cursor = LEFT;
const groups = GROUPS.map((g) => {
  const towers = g.towers.map((t) => {
    const cx = cursor;
    cursor += STEP;
    return { ...t, cx };
  });
  cursor += GAP;
  return { ...g, towers, from: towers[0].cx, to: towers[towers.length - 1].cx };
});
const RIGHT = cursor - GAP - STEP;
const all = groups.flatMap((g) => g.towers);
const best = Math.max(...all.map((t) => t.before / t.after));

/** A tower's three faces, standing on the base line with its footprint centred on screen x = cx. */
function faces(cx: number, side: number, z: number) {
  // Floor (x, y) whose projection is (cx, BASE) at the footprint's centre.
  const [fx, fy] = [cx / 2 + BASE, BASE - cx / 2];
  return O.box(fx - side / 2, fy - side / 2, side, side, z);
}

export default function SpeedArt() {
  const wallL = LEFT - 26;
  const wallR = RIGHT + 26;
  return (
    <div className={s.art}>
      <svg
        className={s.svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`A skyline of measured fixes on a log-time axis from 1 ms to 20 s: each glass tower is a workload before its fix, the solid tower inside it the same workload after, up to ${times(best, 1)} faster.`}
      >
        <defs>
          <linearGradient id="speed-art-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="speed-art-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--chapter)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0.07" />
          </linearGradient>
          <radialGradient id="speed-art-pool">
            <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
          </radialGradient>
          <filter id="speed-art-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <ellipse cx={(wallL + wallR) / 2} cy={BASE + 6} rx={230} ry={46} fill="url(#speed-art-pool)" />

        {/* The wall behind: one line per decade of time, and a line of light that climbs it. */}
        <rect x={wallL} y={BASE - TALL - 8} width={wallR - wallL} height={TALL + 8} className={s.wall} />
        {DECADES.map((ms) => {
          const y = r1(BASE - zOf(ms));
          return (
            <g key={ms}>
              <path d={`M${wallL} ${y}H${wallR}`} className={ms === 1 ? s.baseLine : s.decade} />
              <text x={wallL - 6} y={y + 3.5} className={s.axis}>
                {decade(ms)}
              </text>
            </g>
          );
        })}
        <g className={s.scan}>
          <path d={`M${wallL} ${BASE}H${wallR}`} className={s.scanLine} />
        </g>

        {/* The towers: the solid "after" inside the glass "before", and a dimension line for the drop. */}
        {all.map((t) => {
          const zb = zOf(t.before);
          const za = zOf(t.after);
          const [ar, al, at] = faces(t.cx, SIDE - 5, za);
          const [gr, gl, gt] = faces(t.cx, SIDE, zb);
          const hero = t.before / t.after >= 30;
          const top = BASE - SIDE / 2 - zb;
          const dx = r1(t.cx + SIDE + 2.5);
          return (
            <g key={t.name + t.cx}>
              <path d={ar} className={s.afterRight} />
              <path d={al} className={s.afterLeft} />
              <path d={at} className={s.afterTop} filter="url(#speed-art-glow)" />
              <path d={gr} className={s.glassRight} />
              <path d={gl} className={s.glassLeft} />
              <path d={gt} className={s.glassTop} />
              <path
                d={`M${dx} ${r1(BASE - zb)}V${r1(BASE - za)}M${dx - 2.5} ${r1(BASE - zb)}h5M${dx - 2.5} ${r1(BASE - za)}h5`}
                className={s.drop}
              />
              <text x={t.cx} y={r1(top - 8)} className={hero ? s.factorHero : s.factor}>
                {times(t.before, t.after)}
              </text>
              <text x={t.cx} y={BASE + SIDE + 14} className={`${s.tower} ${s.fine}`}>
                {t.name}
              </text>
            </g>
          );
        })}

        {/* Group captions under the floor line. */}
        {groups.map((g) => (
          <g key={g.name} className={s.fine}>
            <path d={`M${g.from - 12} ${BASE + SIDE + 22}H${g.to + 12}`} className={s.bracket} />
            <text x={(g.from + g.to) / 2} y={BASE + SIDE + 35} className={s.group}>
              {g.name}
            </text>
          </g>
        ))}

        <text x={8} y={20} className={s.micro}>
          SPEED · BEFORE → AFTER
        </text>
        <rect x={8} y={29} width={9} height={9} rx={1.5} className={s.keyGlass} />
        <text x={22} y={37} className={s.legend}>
          before
        </text>
        <rect x={72} y={29} width={9} height={9} rx={1.5} className={s.keyAfter} />
        <text x={86} y={37} className={s.legend}>
          after the fix
        </text>
      </svg>
    </div>
  );
}
