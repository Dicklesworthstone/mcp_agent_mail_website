"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LiveTile } from "./tile";
import { fresh, latest, useEngine, useNear } from "@/lib/engine/use-engine";
import { Say } from "./say";
import s from "./names.module.css";

/** models.rs VALID_ADJECTIVES and VALID_NOUNS, in the product's order: generate_agent_name indexes these lists. */
const ADJ = "red orange yellow pink black purple blue brown white green chartreuse lilac fuchsia azure amber coral crimson cyan gold golden gray indigo ivory jade lavender magenta maroon navy olive pearl rose ruby sage scarlet silver teal topaz violet cobalt copper bronze emerald sapphire turquoise beige tan cream peach plum sunny misty foggy stormy windy frosty dusty hazy cloudy rainy snowy icy mossy sandy swift quiet bold calm bright dark wild silent gentle rustic noble proud".split(" ");
const NOUN = "stone lake creek pond mountain hill snow castle river forest valley canyon meadow prairie desert island cliff cave glacier waterfall spring stream reef dune ridge peak gorge marsh brook glen grove fern hollow basin cove bay harbor coast shore bluff knoll summit plateau dog cat bear fox wolf deer elk moose otter beaver badger lynx puma squirrel rabbit hare mouse mink seal horse lion tiger panther leopard jaguar coyote bison ox hawk eagle owl falcon raven heron crane finch robin sparrow duck goose swan dove wren jay lark kite condor osprey pelican gull tern stork ibis cardinal oriole thrush trout salmon bass pike carp turtle frog pine oak maple birch cedar willow aspen elm orchid lotus ivy tower bridge forge mill barn gate anchor lantern beacon compass horizon spire chapel citadel fortress".split(" ");
/** Each adjective's colour, lifted for a dark page; the six agents this site follows keep their own colours. */
const HUE = "ff7a85 ffa14a ffe066 ff9ecb 8d97aa b69cff 6ea8fe c58b5e f3f6fa 5fd38d b8f04a cfa8ee ff5fd7 4aa8ff ffbf3c ff8a5c ff4d6d 3ccbe6 f8c24a ffd46b a3abb8 8d84ff fff4d6 2fc48d c9baff ff52d9 d4637a 7393e0 bdbf52 ede5d6 ff6f8e ff4382 a7c79c ff5c3d c3ccd8 2fd6a8 ffc47c a78bfa 5682ff e38c52 d6a057 3dd99a 4f7ff2 45e0d0 e9dcc0 d9b68c fff1c2 ffbb96 d892dc ffd84d a9c6dc b3bac6 8396bd a2dcec c2eaff cbb9a1 d6c6a9 cad4e2 80b2e3 eef5ff a6e8ff 93c26d e8ca91 6fe6f0 aab6d3 ff7d4d 8fdccb fff27d 8c93b3 ff9a3d b6becd f6b9d2 cc8a5c 9f8cff ffb04a".split(" ");
/** The lists' own grouping: colours, weather, temperament; places, mammals, birds, fish, plants, structures. */
const ADJ_GROUPS = [49, 14, 12];
const NOUN_GROUPS = [43, 28, 28, 7, 11, 15];

/** split_valid_agent_name: the longest adjective prefix whose remainder is a noun. */
const ADJ_BY_LENGTH = ADJ.map((_, i) => i).sort((a, b) => ADJ[b]!.length - ADJ[a]!.length);
function split(name: string): [number, number] | null {
  const lower = name.toLowerCase();
  for (const a of ADJ_BY_LENGTH) {
    const adj = ADJ[a]!;
    if (lower.length <= adj.length || !lower.startsWith(adj)) continue;
    const n = NOUN.indexOf(lower.slice(adj.length));
    if (n >= 0) return [a, n];
  }
  return null;
}
const cap = (w: string) => w[0]!.toUpperCase() + w.slice(1);
const hue = (a: number) => `#${HUE[a]}`;

/**
 * The name space as a dot field: a row per adjective, a column per noun, a gap between groups. The
 * rows grow on a narrow screen, so the labels keep room.
 */
const W = 400;
const FX = 9;
const COL = (W - FX) / (NOUN.length + NOUN_GROUPS.length - 1);
const ROWS = ADJ.length + ADJ_GROUPS.length - 1;
const rowFor = (fw: number) => 2.6 * Math.min(Math.max(386 / fw, 1), 1.35);
const gapsBefore = (i: number, groups: number[]) => {
  let gaps = 0;
  for (let g = 0, end = 0; g < groups.length - 1; g++) if (i >= (end += groups[g]!)) gaps++;
  return gaps;
};
const cx = (n: number) => FX + (n + gapsBefore(n, NOUN_GROUPS)) * COL + COL / 2;
const cy = (a: number, row: number) => (a + gapsBefore(a, ADJ_GROUPS)) * row + row / 2;
const blocks = (groups: number[]) => groups.map((len, g) => ({ start: groups.slice(0, g).reduce((x, y) => x + y, 0), len }));
const NOUN_BLOCKS = blocks(NOUN_GROUPS);
const ADJ_BLOCKS = blocks(ADJ_GROUPS);

/**
 * Labels go beside their star where they cover no other label or star, inside the field (px): beside
 * it first, then a row or two up or down. Widths are estimates, so a label is pinned by the edge that
 * faces its star; `ax, ay` is the point of the label nearest the star, for a leader when it moved off.
 */
const LH = 17;
type Spot = { x: number; y: number; w: number; pin: CSSProperties; ax: number; ay: number };
function placeLabels(points: { x: number; y: number; w: number }[], fw: number, fh: number): Spot[] {
  const options = points.map(({ x, y, w }) => {
    const raw: [number, number, "l" | "r" | "c", number][] = [];
    [0, -(LH / 2 + 3), LH / 2 + 3, -(LH + 4), LH + 4, -(1.5 * LH + 6), 1.5 * LH + 6].forEach((dy, i) => {
      raw.push([x + 6, y - LH / 2 + dy, "l", i], [x - 6 - w, y - LH / 2 + dy, "r", i + 0.2]);
    });
    raw.push([x - w / 2, y - 6 - LH, "c", 1], [x - w / 2, y + 6, "c", 1]);
    raw.push([x - 10, y - 6 - LH, "l", 1.5], [x - 10, y + 6, "l", 1.5], [x + 10 - w, y - 6 - LH, "r", 1.5], [x + 10 - w, y + 6, "r", 1.5]);
    return raw.map(([tx, ty, edge, rank]) => {
      const bx = Math.min(Math.max(tx, 0), fw - w);
      const by = Math.min(Math.max(ty, 0), fh - LH);
      const moved = Math.abs(bx - tx) > 0.5;
      const pin: CSSProperties =
        edge === "r" && !moved
          ? { right: fw - (bx + w), top: by }
          : edge === "c" && !moved
            ? { left: x, top: by, translate: "-50% 0" }
            : { left: bx, top: by };
      const ax = Math.min(Math.max(x, bx), bx + w);
      const ay = Math.min(Math.max(y, by), by + LH);
      return { x: bx, y: by, w, pin, ax, ay, base: rank * 3 + (Math.abs(bx - tx) + Math.abs(by - ty)) * 4 };
    });
  });
  const chosen: (Spot | null)[] = points.map(() => null);
  const cost = (i: number, b: Spot & { base: number }) => {
    let c = b.base;
    chosen.forEach((o, j) => {
      if (!o || j === i) return;
      const ox = Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x) + 4;
      const oy = Math.min(b.y, o.y) + LH - Math.max(b.y, o.y) + 2;
      if (ox > 0 && oy > 0) c += 200 + ox * oy;
    });
    for (const p of points) if (p.x > b.x - 3 && p.x < b.x + b.w + 3 && p.y > b.y - 3 && p.y < b.y + LH + 3) c += 60;
    return c;
  };
  // Crowded stars choose first; then each label in turn moves to its best spot given the others.
  const crowd = points.map((p) => points.filter((q) => Math.abs(q.x - p.x) < 90 && Math.abs(q.y - p.y) < 40).length);
  const order = points.map((_, i) => i).sort((a, b) => crowd[b]! - crowd[a]! || a - b);
  for (let pass = 0; pass < 6; pass++)
    for (const i of order) chosen[i] = options[i]!.reduce((best, b) => (cost(i, b) < cost(i, best) ? b : best));
  return chosen as Spot[];
}

/** What the page shows before the engine's first draw: names from across the vocabulary, BlueLake first. */
const INITIAL = ["BlueLake", "GreenCastle", "PurpleBear", "GoldFox", "SilverOtter", "AzureHawk", "JadeHeron", "CopperForge", "MistyRiver", "SwiftLantern", "SnowyOwl", "CoralTrout"];
const COUNT = INITIAL.length;
const PRESETS = ["claude-code", "gpt-5", "all", "me@corp.io", "BackendDev", "AirTrafficControl", "backend-dev", "bluelake"];
const RESERVED: Record<string, string> = {
  airtrafficcontrol: "is ATC's own identity, which Agent Mail inserts for itself",
  humanoverseer: "is the human operator's identity, the one the web mail UI writes as",
};

interface GenerateReply {
  names: string[];
  adjectives: number;
  nouns: number;
}
interface CheckReply {
  valid: boolean;
  normalized: string | null;
  reserved: boolean;
  mistake: { kind: string; message: string } | null;
}
type Verdict = { tone: "ok" | "warn" | "bad"; label: string; kind: string; body: ReactNode };

/**
 * register_agent's order (tools/src/identity.rs): normalize_agent_name first, then
 * detect_agent_name_mistake, else INVALID_AGENT_NAME. A reserved identity that no mistake rule names
 * falls to INVALID_AGENT_NAME too; the card says why.
 */
function verdictOf(asked: string, c: CheckReply): Verdict {
  if (c.valid && c.normalized) {
    const parts = split(c.normalized);
    const from = c.normalized !== asked ? <> (from &ldquo;{asked}&rdquo;)</> : null;
    return parts
      ? {
          tone: "ok",
          label: "Accepted",
          kind: "adjective + noun",
          body: (
            <>
              Registers as <b>{c.normalized}</b>
              {from}: {ADJ[parts[0]]} &times; {NOUN[parts[1]]}, the white star above, one of{" "}
              {(ADJ.length * NOUN.length).toLocaleString("en-US")} vocabulary names.
            </>
          ),
        }
      : {
          tone: "ok",
          label: "Accepted",
          kind: "explicit task ID",
          body: (
            <>
              Registers as <b>{c.normalized}</b>, spelled as typed: a task ID of ASCII letters and digits joined by . _ or -,
              up to 128 characters, outside the vocabulary.
            </>
          ),
        };
  }
  if (c.mistake) return { tone: "bad", label: "Refused", kind: c.mistake.kind, body: c.mistake.message };
  if (c.reserved)
    return {
      tone: "warn",
      label: "Reserved",
      kind: "INVALID_AGENT_NAME",
      body: (
        <>
          <b>{asked}</b> {RESERVED[asked.toLowerCase()] ?? "is a reserved operator identity"}, so register_agent refuses
          it to any agent.
        </>
      ),
    };
  return { tone: "bad", label: "Refused", kind: "INVALID_AGENT_NAME", body: invalidMessage(asked) };
}

/** register_agent's message when a name is neither valid nor a known mistake (tools/src/identity.rs). */
const invalidMessage = (n: string) =>
  `Invalid agent name format: '${n}'. Use an adjective+noun name (e.g., 'GreenLake') or a safe task identifier (e.g., 'app-x-refactor', 'worker_42'). Task identifiers must start with an ASCII letter or digit, contain '.', '_' or '-', and use only ASCII letters, digits and those separators (at most 128 characters). Reserved identities, template placeholders, '..', trailing dots and device names are not allowed. Omit the 'name' parameter to auto-generate a valid name.`;

export default function Names() {
  const ref = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const near = useNear(ref);
  const [draw, setDraw] = useState(0);
  const [value, setValue] = useState("claude-code");
  const [fw, setFw] = useState(386);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const asked = value.trim();

  useEffect(() => {
    const el = fieldRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setFw(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gen = useEngine<GenerateReply>("names.generate", { count: COUNT, draw }, near);
  const checkReq = asked && asked.length <= 200 ? { value: asked } : null;
  const check = useEngine<CheckReply>("names.check", checkReq, near);
  const g = latest(gen);
  // Only the answer for the name in the box: a reply to an earlier keystroke would rule on the wrong name.
  const c = fresh(check, checkReq);
  const names = g?.names ?? INITIAL;
  const adjectives = g?.adjectives ?? ADJ.length;
  const nouns = g?.nouns ?? NOUN.length;
  const verdict = asked && c ? verdictOf(asked, c) : null;
  const error = gen.status === "error" ? gen.error : check.status === "error" ? check.error : null;

  const k = fw / W;
  const row = rowFor(fw);
  const H = ROWS * row;
  const ay = (a: number) => cy(a, row);
  const at = (name: string, i: number) => {
    const p = split(name);
    return p ? [{ name, i, a: p[0], n: p[1], x: cx(p[1]) * k, y: ay(p[0]) * k, w: name.length * 5.4 + 13 }] : [];
  };
  const stars = names.flatMap(at);
  // A vocabulary name the reader asked for gets a star of its own, placed first so nothing covers it.
  const mine = c?.valid && c.normalized && asked ? at(c.normalized, -1)[0] : undefined;
  const marks = mine ? [mine, ...stars] : stars;
  const spots = placeLabels(marks, fw, H * k);
  const lead = mine ?? stars[0];
  const focus = lead ? ([lead.a, lead.n] as const) : null;

  return (
    <LiveTile
      ref={ref}
      area="Identity"
      colour="var(--k-blue)"
      title="What will your agent be called?"
      blurb="generate_agent_name draws an adjective and a noun with your browser's randomness. Ask for a name and register_agent's own checks rule on it."
      sources={["core/models.rs"]}
      ms={g && c ? g.ms + c.ms : (g?.ms ?? null)}
      busy={gen.status === "loading" || check.status === "loading"}
      error={error}
      controls={
        <>
          <label className={s.field} htmlFor={`${uid}-name`}>
            <span className={s.prefix} aria-hidden="true">
              name
            </span>
            <span className="sr">Ask register_agent for a name</span>
            <input
              id={`${uid}-name`}
              value={value}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              maxLength={200}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <div className={s.presets} role="group" aria-label="Try a name">
            {PRESETS.map((p) => (
              <button key={p} type="button" className={s.preset} aria-pressed={p === asked} onClick={() => setValue(p)}>
                {p}
              </button>
            ))}
          </div>
          <Say text={verdict ? `${verdict.label}: ${c?.valid && c.normalized ? `registers as ${c.normalized}` : verdict.kind}` : ""} />
          <div className={`${s.verdict} ${verdict ? s[verdict.tone] : ""}`}>
            <p className={s.call}>
              <span>
                register_agent <em>name=</em>&ldquo;{asked || "…"}&rdquo;
              </span>
              {verdict && <b>{verdict.label}</b>}
            </p>
            {verdict ? (
              <>
                <p className={s.kind}>{verdict.kind}</p>
                <p className={s.msg}>{verdict.body}</p>
              </>
            ) : (
              <p className={s.msg}>{asked ? "Checking…" : "Leave the name out and register_agent draws one, as above."}</p>
            )}
          </div>
        </>
      }
      stats={[
        { label: "Name space", value: (adjectives * nouns).toLocaleString("en-US"), hot: true },
        { label: "Drawn here", value: g ? (draw + 1) * COUNT : "–" },
        { label: "Verdict", value: verdict?.label ?? "–", hot: verdict?.tone === "ok" },
      ]}
    >
      <div className={s.stage}>
        <p className={s.head}>
          <span>
            <b>{adjectives}</b> adjectives &times; <b>{nouns}</b> nouns
          </span>
          <span>{mine ? `${stars.length} drawn + yours` : `${stars.length} drawn`}</span>
        </p>
        <div ref={fieldRef} className={s.space} style={{ "--c": focus ? hue(focus[0]) : "transparent" } as CSSProperties}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`The name space, ${adjectives} adjectives by ${nouns} nouns, with this draw marked: ${names.join(", ")}.`}
          >
            <defs>
              <pattern id={`${uid}d`} x={FX} y={0} width={COL} height={row} patternUnits="userSpaceOnUse">
                <circle cx={COL / 2} cy={row / 2} r={0.62} fill="#fff" />
              </pattern>
              <mask id={`${uid}m`}>
                {ADJ_BLOCKS.map((a) =>
                  NOUN_BLOCKS.map((n) => (
                    <rect
                      key={`${a.start}-${n.start}`}
                      x={cx(n.start) - COL / 2}
                      y={ay(a.start) - row / 2}
                      width={n.len * COL}
                      height={a.len * row}
                      fill={`url(#${uid}d)`}
                    />
                  )),
                )}
              </mask>
            </defs>
            <g mask={`url(#${uid}m)`} opacity={0.42}>
              {ADJ.map((_, a) => (
                <rect key={a} x={FX} y={ay(a) - row / 2} width={W - FX} height={row} fill={hue(a)} />
              ))}
            </g>
            {ADJ.map((_, a) => (
              <rect key={a} x={0} y={ay(a) - row / 2} width={4.5} height={row} fill={hue(a)} opacity={focus?.[0] === a ? 1 : 0.5} />
            ))}
            {focus && (
              <g className={s.cross} stroke="var(--c)">
                <line x1={6} x2={cx(focus[1])} y1={ay(focus[0])} y2={ay(focus[0])} />
                <line x1={cx(focus[1])} x2={cx(focus[1])} y1={ay(focus[0])} y2={H} />
              </g>
            )}
            {marks.map(({ name, i, a, n, x, y }, j) => {
              const sp = spots[j]!;
              return Math.hypot(sp.ax - x, sp.ay - y) > 10 ? (
                <line key={`${i}-${name}`} x1={cx(n)} y1={ay(a)} x2={sp.ax / k} y2={sp.ay / k} className={s.leader} stroke={hue(a)} />
              ) : null;
            })}
            {stars.map(({ name, i, a, n }) => (
              <g key={`${i}-${name}`} className={s.star} style={{ "--i": i, color: hue(a) } as CSSProperties}>
                <circle cx={cx(n)} cy={ay(a)} r={6} fill="currentColor" opacity={0.2} />
                <circle cx={cx(n)} cy={ay(a)} r={2.4} fill="currentColor" />
              </g>
            ))}
            {mine && (
              <g className={s.ring}>
                <circle cx={cx(mine.n)} cy={ay(mine.a)} r={6.5} fill="none" stroke="#fff" />
                <circle cx={cx(mine.n)} cy={ay(mine.a)} r={2.4} fill="#fff" />
              </g>
            )}
          </svg>
          {marks.map(({ name, i, a, n }, j) => (
            <span
              key={`${i}-${name}`}
              className={`${s.label} ${i < 0 ? s.asked : i === lead?.i ? s.lead : ""}`}
              style={{ "--i": Math.max(i, 0), "--c": hue(a), ...spots[j]!.pin } as CSSProperties}
              aria-hidden="true"
            >
              <span className={s.adj}>{cap(ADJ[a]!)}</span>
              {cap(NOUN[n]!)}
            </span>
          ))}
          {focus && (
            <span
              className={`${s.tag} ${cx(focus[1]) < W * 0.2 ? s.start : cx(focus[1]) > W * 0.8 ? s.end : ""}`}
              style={{ left: `${(cx(focus[1]) / W) * 100}%` }}
              aria-hidden="true"
            >
              {ADJ[focus[0]]} <i>&times;</i> {NOUN[focus[1]]}
            </span>
          )}
        </div>
        <button type="button" className={s.draw} onClick={() => setDraw((d) => d + 1)}>
          Draw again
        </button>
      </div>
    </LiveTile>
  );
}
