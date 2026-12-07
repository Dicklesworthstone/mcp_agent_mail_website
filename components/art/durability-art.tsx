import { facts, fmt, perf } from "@/lib/facts";
import { bez, path, r1, travel, view, type Pt } from "./cmld-kit";
import s from "./durability-art.module.css";

/*
 * The durability opener: one message written twice, into SQLite's B-tree (root → interior → leaf,
 * where the row lands) and into the Git archive (Markdown files in a new commit), over a readout of
 * the release smoke test that SIGKILLs a 60-agent swarm (data/perf.json crashDurability).
 */

const W = 480;
const H = 400;
const L = view(120, 158, 4.9);
const R = view(292, 186, 4.6);
const ENV: Pt = [246, 44];

/** The B-tree: one root, three interior pages, nine leaves; the new row lands in leaf (2, 1). */
const PAGE = 6;
const LEAF_Z = 0;
const MID_Z = 12;
const ROOT_Z = 24;
const HIT = { i: 2, j: 1 };
const centre = (i: number, j: number, z: number) => L.p(i * 8 + PAGE / 2, j * 8 + PAGE / 2, z);

/** The archive: commits along the main line, and a burst the coalescer folded into one merge. */
const MAIN = [0, 1, 2, 3, 4, 5, 6];
const LANE = [1.6, 2.6, 3.6];
const STEP = 6;
const CUBE = 3.1;

/** The run the chapter quotes: the first smoke test of main after v0.3.39. */
const run = perf.crashDurability.runs.find((r) => r.release.startsWith("main@")) ?? perf.crashDurability.runs[0]!;

function Page({ i, j, z, hot = false }: { i: number; j: number; z: number; hot?: boolean }) {
  const [right, left, top] = L.box(i * 8, j * 8, PAGE, PAGE, 1, z);
  const rows = [1.5, 3, 4.5].map((y) => path([L.p(i * 8 + 0.9, j * 8 + y, z + 1), L.p(i * 8 + PAGE - 0.9, j * 8 + y, z + 1)]));
  return (
    <g>
      {hot && <path d={top} fill="var(--chapter)" filter="url(#du-glow)" className={s.flash} />}
      <path d={right} fill={hot ? "color-mix(in srgb, var(--chapter) 45%, #0a1018)" : "#0f1822"} />
      <path d={left} fill={hot ? "color-mix(in srgb, var(--chapter) 28%, #0a1018)" : "#0b121b"} />
      <path d={top} fill={hot ? "var(--chapter)" : "#142030"} fillOpacity={hot ? 0.9 : 1} stroke={hot ? "none" : "var(--line-3)"} strokeWidth="0.6" />
      {rows.map((d, k) => (
        <path key={k} d={d} stroke={hot ? "#05080d" : "var(--line-2)"} strokeOpacity={hot ? 0.35 : 1} strokeWidth="0.8" />
      ))}
    </g>
  );
}

/** One digit of the readout, on a split flap. */
function Cell({ x, d }: { x: number; d: string }) {
  return (
    <g transform={`translate(${x} 12)`}>
      <rect width="24" height="34" rx="4" fill="#0b1520" stroke="color-mix(in srgb, var(--chapter) 35%, transparent)" />
      <path d="M0 17H24" stroke="#05080d" strokeWidth="1.2" />
      <text x="12" y="25.5" textAnchor="middle" className={s.digit}>
        {d}
      </text>
    </g>
  );
}

function Commit({ x, y, head = false, lane = false, age = 0 }: { x: number; y: number; head?: boolean; lane?: boolean; age?: number }) {
  const c = lane ? CUBE * 0.75 : CUBE;
  const [right, left, top] = R.box(x - c / 2, y - c / 2, c, c, c);
  const tone = head ? 100 : lane ? 34 : 18;
  return (
    <g opacity={1 - age * 0.6}>
      {head && <path d={top} fill="var(--chapter)" filter="url(#du-glow)" className={s.flash} />}
      <path d={right} fill={`color-mix(in srgb, var(--chapter) ${tone * 0.45}%, #0d1520)`} />
      <path d={left} fill={`color-mix(in srgb, var(--chapter) ${tone * 0.28}%, #0a1018)`} />
      <path d={top} fill={`color-mix(in srgb, var(--chapter) ${tone}%, #162231)`} stroke={head ? "none" : "var(--line-3)"} strokeWidth="0.6" />
    </g>
  );
}

export default function DurabilityArt() {
  // B-tree edges: root to each interior page, each interior page to its row of leaves.
  const root = centre(1, 1, ROOT_Z);
  const edges: { a: Pt; b: Pt; on: boolean }[] = [];
  for (let j = 0; j < 3; j++) {
    edges.push({ a: root, b: centre(1, j, MID_Z + 1), on: j === HIT.j });
    for (let i = 0; i < 3; i++) edges.push({ a: centre(1, j, MID_Z), b: centre(i, j, LEAF_Z + 1), on: j === HIT.j && i === HIT.i });
  }
  // The archive's floor line, its folded burst, and three Markdown copies above the newest commit.
  const at = (x: number, y = 0, z = 0) => R.p(x * STEP, y, z);
  const head = at(MAIN.length - 1, 0, CUBE);
  const sheets = [0, 1, 2].map((k) => ({ k, top: R.tile((MAIN.length - 1) * STEP - 2.4 + k * 0.5, -2.8 - k * 0.5, 4.8, 6.2, 9 + k * 3.2) }));
  const sheetTop = R.p((MAIN.length - 1) * STEP + 0.5, 0.6, 15.4 + 1);

  // The write, split: down the beam to the root and through the tree; down the other to the files.
  const toRoot = L.p(11, 11, ROOT_Z + 1);
  const cL: Pt = [ENV[0] - 70, ENV[1] + 4];
  const cR: Pt = [ENV[0] + 80, ENV[1] + 6];
  const sqlRoute = [0, 0.25, 0.5, 0.75, 1].map((t) => bez(ENV, cL, toRoot, t)).concat([centre(1, HIT.j, MID_Z + 1), centre(1, HIT.j, MID_Z + 1), centre(HIT.i, HIT.j, LEAF_Z + 1)]);
  const gitRoute = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => bez(ENV, cR, sheetTop, t)).concat([head]);
  const pad = (r: Pt[]) => [...r, ...Array(11 - r.length).fill(r[r.length - 1])] as Pt[];
  const q = (a: Pt, c: Pt, b: Pt) => `M${r1(a[0])} ${r1(a[1])}Q${r1(c[0])} ${r1(c[1])} ${r1(b[0])} ${r1(b[1])}`;

  const digits = fmt(run.ackedSends).split("");
  return (
    <div className={s.art}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label={`One message written twice: into SQLite's B-tree, from the root page down to the leaf where its row lands, and into the Git archive as Markdown files in a new commit. Below, the release smoke test: ${fmt(run.ackedSends)} acknowledged sends from ${run.agents} agents, ${run.lostAfterRestart} lost after a SIGKILL mid-swarm.`}
      >
        <defs>
          <filter id="du-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <radialGradient id="du-halo">
            <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.4" />
            <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Floors. */}
        <path d={L.tile(-3, -3, 28, 28)} fill="#070b11" stroke="var(--line)" />
        <path d={R.tile(-4, -4, (MAIN.length - 1) * STEP + 8, 14)} fill="#070b11" stroke="var(--line)" />

        {/* The beams the write takes. */}
        <path d={q(ENV, cL, toRoot)} fill="none" stroke="var(--chapter)" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="3 3" />
        <path d={q(ENV, cR, sheetTop)} fill="none" stroke="var(--chapter)" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="3 3" />

        {/* SQLite: leaves first, then the edges, the interior pages and the root above them. */}
        {[0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => <Page key={`${i}${j}`} i={i} j={j} z={LEAF_Z} hot={i === HIT.i && j === HIT.j} />))}
        {edges.map((e, k) => (
          <path key={k} d={path([e.a, e.b])} stroke={e.on ? "var(--chapter)" : "var(--line-2)"} strokeWidth={e.on ? 1.4 : 0.8} />
        ))}
        {[0, 1, 2].map((j) => (
          <Page key={j} i={1} j={j} z={MID_Z} />
        ))}
        <Page i={1} j={1} z={ROOT_Z} />

        {/* Git: the main line, the coalesced burst merging back, and the new commit's files. */}
        <path d={path([at(-1.2), ...MAIN.map((x) => at(x))])} stroke="var(--line-3)" strokeWidth="1.4" fill="none" />
        <path d={path([at(1), at(1.6, 6), ...LANE.map((x) => at(x, 6)), at(4.4, 6), at(5)])} stroke="var(--chapter)" strokeOpacity="0.6" strokeWidth="1.2" fill="none" />
        {LANE.map((x) => (
          <Commit key={x} x={x * STEP} y={6} lane />
        ))}
        {MAIN.map((x) => (
          <Commit key={x} x={x * STEP} y={0} head={x === MAIN.length - 1} age={Math.max(0, 3 - x) / 3} />
        ))}
        <path d={path([head, R.p((MAIN.length - 1) * STEP, 0.3, 9)])} stroke="var(--chapter)" strokeOpacity="0.6" strokeDasharray="2 2.5" />
        {sheets.map(({ k, top }) => (
          <path key={k} d={top} fill={k === 2 ? "#e9eef6" : "#9fb0c4"} fillOpacity={0.14 + k * 0.1} stroke="var(--chapter)" strokeOpacity={0.4 + k * 0.25} strokeWidth="0.8" />
        ))}
        {[1.4, 2.6, 3.8, 5].map((y, n) => (
          <path key={y} d={path([R.p((MAIN.length - 1) * STEP - 0.7, y - 3.8, 15.4), R.p((MAIN.length - 1) * STEP + (n % 2 ? 1.4 : 2.6), y - 3.8, 15.4)])} stroke="#e9eef6" strokeOpacity="0.55" strokeWidth="0.9" />
        ))}

        {/* The message, and the two packets it becomes. */}
        <circle cx={ENV[0]} cy={ENV[1]} r="34" fill="url(#du-halo)" />
        <g transform={`translate(${ENV[0]} ${ENV[1]})`}>
          <rect x="-15" y="-10.5" width="30" height="21" rx="3" fill="#0a111b" stroke="var(--chapter)" strokeWidth="1.8" />
          <path d="M-13.5 -8.5 0 2 13.5 -8.5" fill="none" stroke="var(--chapter)" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
        {[sqlRoute, gitRoute].map((route, k) => (
          <g key={k} className={s.packet} style={travel(pad(route), route[route.length - 1]!)}>
            <circle r="6.5" fill="var(--chapter)" opacity="0.5" filter="url(#du-glow)" />
            <circle r="2.6" fill="#fff" />
          </g>
        ))}

        <g className={s.tag}>
          <text x={ENV[0]} y={ENV[1] - 22} textAnchor="middle" className={s.mono}>
            send_message
          </text>
          <text x="22" y="291" className={s.title}>
            SQLite
          </text>
          <text x="22" y="308" className={s.mono}>
            fsqlite {facts.stack.fsqlite} · WAL
          </text>
          <text x={W - 22} y="291" textAnchor="end" className={s.title}>
            Git archive
          </text>
          <text x={W - 22} y="308" textAnchor="end" className={s.mono}>
            messages/YYYY/MM/*.md
          </text>
        </g>

        {/* The readout: the smoke test's count, digit by digit, and what was lost. */}
        <g transform={`translate(22 ${H - 72})`}>
          <rect width={W - 44} height="58" rx="12" fill="rgb(0 0 0 / 0.3)" stroke="var(--line-2)" />
          {digits.map((d, k) => {
            const x = 14 + digits.slice(0, k).reduce((w, c) => w + (c === "," ? 9 : 27), 0);
            return d === "," ? (
              <text key={k} x={x + 1.5} y="40" textAnchor="middle" className={s.digit}>
                ,
              </text>
            ) : (
              <Cell key={k} x={x} d={d} />
            );
          })}
          <text x="142" y="26" className={s.label}>
            acknowledged sends
          </text>
          <text x="142" y="43" className={`${s.mono} ${s.small}`}>
            {run.agents} agents · SIGKILL mid-run
          </text>
          <path d="M352 12V46" stroke="var(--line-2)" />
          <Cell x={W - 44 - 82} d={String(run.lostAfterRestart)} />
          <text x={W - 44 - 50} y="34" className={s.label}>
            lost
          </text>
        </g>
      </svg>
    </div>
  );
}
