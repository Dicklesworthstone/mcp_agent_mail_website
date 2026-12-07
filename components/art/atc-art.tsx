import { iso, phase, polar, r1, wedge, type Pt } from "./ops-kit";
import s from "./atc-art.module.css";

/*
 * The ATC chapter's opener: a radar scope laid on the floor. Five agents answer the sweep; one has
 * gone quiet past three standard deviations of its own rhythm (AM_ATC_SUSPICION_K = 3) and is held
 * as a suspect. The panel is ATC's default liveness loss matrix, L(action, state) from
 * default_liveness_core() in mcp_agent_mail_rust (crates/mcp-agent-mail-server/src/atc_engine.rs:446):
 * the cheapest action in each state sits on the diagonal, and Suspect is the cheapest for a flaky agent.
 * Pure SVG and CSS; the sweep and the blips' echoes share one period, so each blip lights as the
 * beam passes it.
 */

const W = 440;
const H = 352;
/** Scope radius in floor units, and its centre on screen. */
const R = 120;
const O = iso(206, 246);
/** Seconds per sweep. */
const T = 9;

const STATES = ["Alive", "Flaky", "Dead"] as const;
const LOSS = [
  { action: "DeclareAlive", cost: [0, 3, 50] },
  { action: "Suspect", cost: [8, 2, 6] },
  { action: "ReleaseReservations", cost: [100, 20, 1] },
] as const;

interface Blip {
  name: string;
  /** The agent's own colour (it keeps one colour everywhere on the site). */
  colour: string;
  /** Distance from the centre (0–1) and screen bearing (degrees, 0 = right, 90 = towards you). */
  r: number;
  at: number;
  /** Height of the label's stem in px. */
  stem: number;
  suspect?: boolean;
}

const BLIPS: Blip[] = [
  { name: "GreenCastle", colour: "var(--a-green)", r: 0.74, at: 198, stem: 40 },
  { name: "BlueLake", colour: "var(--a-blue)", r: 0.5, at: 252, stem: 54 },
  { name: "RedStone", colour: "var(--a-red)", r: 0.72, at: -16, stem: 46, suspect: true },
  { name: "GoldFox", colour: "var(--a-gold)", r: 0.8, at: 138, stem: 30 },
  { name: "PurpleBear", colour: "var(--a-purple)", r: 0.66, at: 64, stem: 36 },
];

/** Floor coordinates of a point at screen bearing `at` and radius `r` of the scope. */
function floorAt(r: number, at: number): Pt {
  const [u, v] = polar(r * R, at);
  return [(u + v) / Math.SQRT2, (v - u) / Math.SQRT2];
}
/** A floor point's bearing as the sweep sees it, in degrees. */
const bearing = ([x, y]: Pt) => (Math.atan2(y, x) * 180) / Math.PI;

const placed = BLIPS.map((b) => {
  const f = floorAt(b.r, b.at);
  const [x, y] = O.p(f[0], f[1]);
  return { ...b, f, x, y, deg: bearing(f) };
});
const suspect = placed.find((b) => b.suspect)!;

/** Bearing ticks every 5°, longer every 30°. */
const ticks = Array.from({ length: 72 }, (_, i) => {
  const major = i % 6 === 0;
  const [x0, y0] = polar(R, i * 5);
  const [x1, y1] = polar(R * (major ? 0.9 : 0.955), i * 5);
  return { d: `M${r1(x0)} ${r1(y0)}L${r1(x1)} ${r1(y1)}`, major };
});

/** The fading trail behind the beam: nested slices that all end on the beam, so they pile up there. */
const TRAIL = 22;
const trail = Array.from({ length: TRAIL }, (_, i) => wedge(R, r1(-74 * ((i + 1) / TRAIL) ** 1.7), 0.2));

/** The silence arc: 1σ, 2σ and 3σ of the suspect's rhythm, and the quiet that has run past the third. */
const SIGMA = 13;
const sigmaTicks = [1, 2, 3].map((k) => {
  const a = -90 + k * 84;
  const [x0, y0] = polar(SIGMA - 3, a);
  const [x1, y1] = polar(SIGMA + 3.5, a);
  return { k, d: `M${r1(x0)} ${r1(y0)}L${r1(x1)} ${r1(y1)}` };
});
const silence = (() => {
  const [x0, y0] = polar(SIGMA, -90);
  const [x1, y1] = polar(SIGMA, -90 + 300);
  return `M${r1(x0)} ${r1(y0)}A${SIGMA} ${SIGMA} 0 1 1 ${r1(x1)} ${r1(y1)}`;
})();

/* The loss panel, top right. */
const PX = 200;
const PY = 12;
const PW = W - PX - 2;
const COL = [PX + 152, PX + 188, PX + 219];
const ROW0 = PY + 50;
const ROW = 16;

export default function AtcArt() {
  const top = (b: (typeof placed)[number]) => b.y - b.stem;
  return (
    <svg
      className={s.art}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="A radar scope with five agents. RedStone has gone quiet past three standard deviations of its rhythm and is held as a suspect; beside it, ATC's loss matrix shows Suspect as the cheapest action for a flaky agent."
    >
      <defs>
        <radialGradient id="atc-art-disc">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.16" />
          <stop offset="0.55" stopColor="var(--chapter)" stopOpacity="0.05" />
          <stop offset="1" stopColor="var(--chapter)" stopOpacity="0.01" />
        </radialGradient>
        <radialGradient id="atc-art-pool">
          <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.14" />
          <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
        </radialGradient>
        <filter id="atc-art-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* A pool of light on the floor, and the scope's edge seen from above: a thin slab. */}
      <ellipse cx={O.p(0, 0)[0]} cy={O.p(0, 0)[1] + 18} rx={R * 1.85} ry={R * 0.72} fill="url(#atc-art-pool)" />
      <g transform={O.floor(-7)}>
        <circle r={R} className={s.slab} />
      </g>

      <g transform={O.floor()}>
        <circle r={R} className={s.face} />
        <circle r={R} fill="url(#atc-art-disc)" />
        {[0.25, 0.5, 0.75].map((k) => (
          <circle key={k} r={R * k} className={s.ring} />
        ))}
        <path d={`M${-R} 0L${R} 0M0 ${-R}L0 ${R}`} className={s.axis} />
        <path
          d={`M${r1(-R * 0.7071)} ${r1(-R * 0.7071)}L${r1(R * 0.7071)} ${r1(R * 0.7071)}M${r1(R * 0.7071)} ${r1(-R * 0.7071)}L${r1(-R * 0.7071)} ${r1(R * 0.7071)}`}
          className={s.cross}
        />
        {ticks.map((t, i) => (
          <path key={i} d={t.d} className={t.major ? s.tickMajor : s.tick} />
        ))}
        <circle r={R} className={s.rim} />

        {/* The beam starts on the suspect, so a still page shows ATC looking at it. */}
        <g transform={`rotate(${r1(suspect.deg)})`}>
          <g className={s.sweep}>
            <circle r={R} fill="none" />
            {trail.map((d, i) => (
              <path key={i} d={d} className={s.trail} />
            ))}
            <path d={`M0 0L${R} 0`} className={s.beamHalo} />
            <path d={`M0 0L${R} 0`} className={s.beam} />
          </g>
        </g>

        {placed.map((b) => {
          // When the beam reaches this blip, as a fraction of the sweep.
          const hit = (((b.deg - suspect.deg) % 360) + 360) % 360 / 360;
          return (
            <g key={b.name} transform={`translate(${r1(b.f[0])} ${r1(b.f[1])})`}>
              {b.suspect ? (
                <>
                  <circle r={SIGMA} className={s.sigmaTrack} />
                  <path d={silence} className={s.silence} />
                  {sigmaTicks.map((t) => (
                    <path key={t.k} d={t.d} className={t.k === 3 ? s.sigmaHot : s.sigmaTick} />
                  ))}
                  <g className={s.ping}>
                    <circle r={5} className={s.pingRing} />
                  </g>
                </>
              ) : (
                <circle r={7} className={s.halo} />
              )}
              <circle r={9} className={b.suspect ? s.echoHot : s.echo} style={{ animationDelay: phase(1 - hit, T) }} />
              <circle r={3.4} className={b.suspect ? s.dotHot : s.dot} filter="url(#atc-art-glow)" />
            </g>
          );
        })}
        <circle r={2.2} className={s.hub} />
      </g>

      {/* Stems and name tags, upright above the floor. */}
      {placed.map((b) => {
        const label = b.name;
        const w = label.length * 6.6 + 22;
        const y = top(b);
        return (
          <g key={b.name} className={b.suspect ? s.tagHot : undefined}>
            <path d={`M${r1(b.x)} ${r1(b.y - 4)}V${r1(y)}`} className={s.stem} />
            <rect x={r1(b.x - 7)} y={r1(y - 17)} width={r1(w)} height={17} rx={3.5} className={s.tagBox} />
            <rect x={r1(b.x - 1)} y={r1(y - 11)} width={5} height={5} rx={1.2} style={{ fill: b.colour }} />
            <text x={r1(b.x + 9)} y={r1(y - 5)} className={s.name}>
              {label}
            </text>
            {b.suspect && (
              <text x={r1(b.x - 7 + w)} y={r1(y - 23)} className={s.status}>
                suspect · silent &gt; 3σ
              </text>
            )}
          </g>
        );
      })}

      {/* ATC's loss matrix: the price of each action in each state. */}
      <g>
        <path d={`M${r1(suspect.x)} ${r1(top(suspect) - 30)}V${PY + 96}`} className={s.leader} />
        <rect x={PX} y={PY} width={PW} height={92} rx={7} className={s.panel} />
        <text x={PX + 11} y={PY + 17} className={s.micro}>
          COST OF EACH ACTION
        </text>
        <rect x={COL[1] - 15} y={PY + 24} width={30} height={64} rx={4} className={s.column} />
        {STATES.map((st, j) => (
          <text key={st} x={COL[j]} y={PY + 35} className={j === 1 ? s.headHot : s.head}>
            {st}
          </text>
        ))}
        {LOSS.map((row, i) => (
          <g key={row.action}>
            <text x={PX + 11} y={ROW0 + i * ROW} className={i === 1 ? s.actionHot : s.action}>
              {row.action}
            </text>
            {row.cost.map((c, j) => {
              // The cheapest action in each state: the diagonal.
              const best = Math.min(...LOSS.map((r) => r.cost[j])) === c;
              const hot = i === 1 && j === 1;
              return (
                <text key={j} x={COL[j]} y={ROW0 + i * ROW} className={hot ? s.costHot : best ? s.costBest : s.cost}>
                  {c}
                </text>
              );
            })}
          </g>
        ))}
        <rect x={COL[1] - 11} y={ROW0 + ROW - 11} width={22} height={15} rx={3} className={s.pick} />
      </g>

      <text x={8} y={20} className={s.micro}>
        ATC · LIVENESS SCOPE
      </text>
    </svg>
  );
}
