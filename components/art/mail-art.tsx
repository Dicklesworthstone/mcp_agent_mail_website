import { bez3, path, r1, travel, view, type Pt } from "./cmld-kit";
import s from "./mail-art.module.css";

/*
 * The mail opener: BlueLake's inbox seen from above at an angle. Each card is a message from the
 * inbox figure's session, edged in its importance, with its receipt (persisted → signaled →
 * acknowledged) and an ack tick; a thread line ties the two br-412 messages together.
 */

const W = 480;
const H = 400;
const CW = 284;
const CD = 48;
const PITCH = 68;
const T = 5;
const v = view(210, 80, 0.86, 21, 54);

type Imp = "urgent" | "high" | "normal" | "low";
const IMP: Record<Imp, string> = {
  urgent: "var(--refuse)",
  high: "var(--warn)",
  normal: "var(--chapter)",
  low: "var(--faint)",
};

/** Newest first. `got`: how far the receipt has come (1 persisted, 2 signaled, 3 acknowledged). */
const MAIL: { tid: string; subject: string; from: string; colour: string; imp: Imp; got: number }[] = [
  { tid: "br-412", subject: "Review the new SessionStore trait", from: "GreenCastle", colour: "var(--a-green)", imp: "high", got: 3 },
  { tid: "br-431", subject: "Token refresh rejects expired sessions", from: "RedStone", colour: "var(--a-red)", imp: "urgent", got: 2 },
  { tid: "br-420", subject: "Rate limits moved to config/limits.toml", from: "GoldFox", colour: "var(--a-gold)", imp: "normal", got: 3 },
  { tid: "br-418", subject: "Async fixture loader landed", from: "SilverOtter", colour: "var(--a-silver)", imp: "low", got: 2 },
  { tid: "br-412", subject: "Session API changes", from: "GreenCastle", colour: "var(--a-green)", imp: "normal", got: 3 },
];

const LIFT = 14;
const z0 = (i: number) => (i === 0 ? LIFT : 0);

/** A receipt as three dots on a hairline; `live` fills them in turn, on the newest message only. */
function Receipt({ x, y, got, live = false }: { x: number; y: number; got: number; live?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0H36" stroke="var(--line-3)" strokeWidth="1" />
      {[0, 1, 2].map((k) => (
        <circle key={k} cx={k * 18} r={k === 2 ? 5.6 : 3.8} fill="#0b121c" stroke="var(--line-3)" strokeWidth="1" />
      ))}
      {[0, 1].map((k) => k < got && <circle key={k} cx={k * 18} r="3.8" fill="var(--chapter)" className={live ? s[`r${k}`] : undefined} />)}
      {got > 2 && (
        <g className={live ? s.r2 : undefined}>
          <circle cx="36" r="5.6" fill="var(--ok)" />
          <path d="M33.4 0.2l1.9 1.9 3.4-3.6" fill="none" stroke="#05080d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </g>
  );
}

function Card({ m, i }: { m: (typeof MAIL)[number]; i: number }) {
  const y = i * PITCH;
  const z = z0(i);
  const [right, front, top] = v.box(0, y, CW, CD, T, z);
  const first = i === 0;
  return (
    <g className={first ? s.lifted : undefined}>
      <path d={front} fill="#070c13" stroke="var(--line)" strokeWidth="0.6" />
      <path d={right} fill="#0a1019" stroke="var(--line)" strokeWidth="0.6" />
      <path d={top} fill={first ? "#0e1824" : "#0b121c"} stroke={first ? "var(--chapter)" : "var(--line-2)"} strokeOpacity={first ? 0.7 : 1} strokeWidth="1" />
      <g transform={v.flat(0, y, z + T)}>
        <rect x="0" y="0" width="4" height={CD} fill={IMP[m.imp]} className={m.imp === "urgent" ? s.urgent : undefined} />
        <text x="18" y="21" className={s.subj}>
          {m.subject}
        </text>
        <text x="18" y="39" className={s.meta}>
          <tspan fill="color-mix(in srgb, var(--chapter) 75%, #fff)">{m.tid}</tspan>
          <tspan fill={m.colour} dx="8">
            {m.from}
          </tspan>
          {m.imp !== "normal" && (
            <tspan fill={IMP[m.imp]} dx="8">
              {m.imp}
            </tspan>
          )}
        </text>
        {/* The receipt, one fact per dot: persisted, signaled, and acknowledged with its tick. */}
        <Receipt x={CW - 58} y={33} got={m.got} live={first} />
      </g>
    </g>
  );
}

export default function MailArt() {
  // The floor the cards rest on, ruled every 30 units and faded at its edges.
  const grid: string[] = [];
  for (let x = -60; x <= CW + 60; x += 30) grid.push(path([v.p(x, -40), v.p(x, MAIL.length * PITCH + 30)]));
  for (let y = -40; y <= MAIL.length * PITCH + 30; y += 30) grid.push(path([v.p(-60, y), v.p(CW + 60, y)]));

  // The br-412 thread: a line in the air from the newest card back to where the thread began.
  const last = MAIL.length - 1;
  const A = v.p(0, CD / 2, LIFT + T);
  const B = v.p(0, last * PITCH + CD / 2, T);
  const c1 = v.p(-92, 70, LIFT + 60);
  const c2 = v.p(-92, last * PITCH - 40, 50);
  const thread = `M${r1(A[0])} ${r1(A[1])}C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(B[0])} ${r1(B[1])}`;
  const spark: Pt[] = Array.from({ length: 11 }, (_, k) => bez3(A, c1, c2, B, k / 10));
  const apex = bez3(A, c1, c2, B, 0.5);

  return (
    <div className={s.art}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label={`BlueLake's inbox seen from above: ${MAIL.length} messages, newest first, each edged by its importance (urgent, high, normal or low) with its delivery receipt: persisted, signaled, acknowledged. A thread line ties the two br-412 messages together.`}
      >
        <defs>
          <radialGradient id="ml-fade" cx="0.45" cy="0.5" r="0.55">
            <stop offset="0.4" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="ml-floor">
            <rect width={W} height={H} fill="url(#ml-fade)" />
          </mask>
          <filter id="ml-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        <g mask="url(#ml-floor)" stroke="var(--line-2)" strokeWidth="0.7">
          {grid.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* Shadows on the floor, then the cards from the back. */}
        {MAIL.map((_, i) => (
          <path key={i} d={v.tile(4, i * PITCH + 6, CW, CD)} fill="#000" opacity={i === 0 ? 0.5 : 0.35} filter="url(#ml-glow)" />
        ))}
        {MAIL.map((m, i) => (
          <Card key={i} m={m} i={i} />
        ))}

        <path d={thread} fill="none" stroke="var(--chapter)" strokeWidth="5" strokeOpacity="0.18" filter="url(#ml-glow)" />
        <path d={thread} fill="none" stroke="var(--chapter)" strokeWidth="1.4" strokeOpacity="0.9" />
        {[A, B].map(([x, y], k) => (
          <circle key={k} cx={r1(x)} cy={r1(y)} r="3.4" fill="var(--chapter)" stroke="#05080d" strokeWidth="1.5" />
        ))}
        <g className={s.spark} style={travel(spark, apex)}>
          <circle r="7" fill="var(--chapter)" opacity="0.4" filter="url(#ml-glow)" />
          <circle r="2.6" fill="#fff" />
        </g>
        <g transform={`translate(${r1(apex[0] - 30)} ${r1(apex[1] - 12)})`}>
          <rect width="60" height="21" rx="10.5" fill="#05080d" stroke="var(--chapter)" strokeOpacity="0.7" />
          <text x="30" y="14.5" textAnchor="middle" className={s.tag}>
            br-412
          </text>
        </g>

        {/* Whose inbox, and what the dots and the edges mean. */}
        <g className={s.owner}>
          <circle cx="28" cy="18.5" r="4" fill="var(--a-blue)" />
          <text x="39" y="23" fill="var(--a-blue)">
            BlueLake
            <tspan fill="var(--muted)"> inbox</tspan>
          </text>
        </g>
        <g className={s.legend}>
          <Receipt x={28} y={H - 18} got={3} />
          <text x="82" y={H - 14}>
            persisted → signaled → acknowledged
          </text>
          {(Object.keys(IMP) as Imp[]).map((k, n) => {
            const x = W - 24 - (Object.keys(IMP) as Imp[]).slice(n).reduce((w, j) => w + j.length * 7.2 + 22, 0);
            return (
              <g key={k}>
                <rect x={r1(x)} y="12" width="3.5" height="13" rx="1" fill={IMP[k]} />
                <text x={r1(x + 10)} y="23">
                  {k}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
