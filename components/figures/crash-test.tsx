import type { CSSProperties } from "react";
import { Figure } from "@/components/home/parts";
import { fmt, perf } from "@/lib/facts";
import s from "./crash-test.module.css";

/*
 * The release smoke test's 60-agent swarm, killed halfway with SIGKILL. Bars and counts come from
 * perf.crashDurability (data/perf.json). The timeline's times are not in perf.json yet; they are
 * read from the headline run's evidence file in mcp_agent_mail_rust:
 *   docs/evidence/release_smoke/2026-10-26_main-62740a64_vs_v0.3.39_O1.json
 *     :354 "secs": 480        (the planned swarm phase)
 *     :356 "load_secs": 495.5 (the phase as it ran, clients stopped)
 *     :357 "kill_at_s": 249.9 (SIGKILL, seconds into the phase)
 *     :345 "sqlite_version": "3.46.1" (the independent integrity check)
 *   tests/e2e/lib/release_smoke.py:105 SWARM_PROJECTS = 3; :1645 kill_at = started + SWARM_SECS / 2
 */
const HEADLINE = {
  plannedS: 480,
  ranS: 495.5,
  killAtS: 249.9,
  sqlite: "3.46.1",
  projects: 3,
} as const;

const runs = perf.crashDurability.runs;
const head = runs.find((r) => r.ackedSends === 8090) ?? runs[0]!;
const ordered = [head, ...runs.filter((r) => r !== head).sort((a, b) => b.ackedSends - a.ackedSends)];
const AXIS_MAX = 9000;

/** A restart time, to the hundredth of a second. */
const secs = (v: number) => `${v.toFixed(2)} s`;

function Timeline({ wide }: { wide: boolean }) {
  const W = wide ? 720 : 340;
  const H = wide ? 250 : 236;
  const x0 = wide ? 58 : 44;
  const x1 = W - (wide ? 18 : 14);
  const yTop = 44;
  const y0 = H - 40;
  const X = (sec: number) => x0 + (sec / HEADLINE.ranS) * (x1 - x0);
  const Y = (n: number) => y0 - (n / AXIS_MAX) * (y0 - yTop);
  const restartEnd = HEADLINE.killAtS + head.restartS;
  // Schematic: a steady send rate, nothing acknowledged while the server is down.
  const rate = head.ackedSends / (HEADLINE.ranS - head.restartS);
  const atKill = HEADLINE.killAtS * rate;
  const A: [number, number] = [X(0), Y(0)];
  const K: [number, number] = [X(HEADLINE.killAtS), Y(atKill)];
  const Rs: [number, number] = [X(restartEnd), Y(atKill)];
  const E: [number, number] = [X(HEADLINE.ranS), Y(head.ackedSends)];
  const yTicks = [0, 2000, 4000, 6000, 8000];
  const xTicks = wide ? [0, 100, 200, 300, 400] : [0, 200, 400];
  const label = wide ? 12.5 : 10.5;
  const vb = `0 0 ${W} ${H}`;
  const grad = `ct-fill-${wide ? "w" : "t"}`;
  /* Layers of one drawing, stacked: the axes; the curve, wiped in from the left with a pause at the
     kill; the kill and restart; the recount. Each layer moves by transform or opacity only. */
  return (
    <div
      className={`${s.plotBox} ${wide ? s.wide : s.tall}`}
      style={{ "--k": K[0] / W, "--r": Rs[0] / W } as CSSProperties}
      role="img"
      aria-label={`Schematic of the headline run: acknowledged sends climb until the server is killed at ${HEADLINE.killAtS} seconds, nothing is acknowledged during the ${head.restartS}-second restart, and sends climb again to ${fmt(head.ackedSends)} by ${HEADLINE.ranS} seconds. After the run all ${fmt(head.ackedSends)} acknowledged messages are present and PRAGMA integrity_check returns ok.`}
    >
    <svg className={s.tl} viewBox={vb} aria-hidden="true">
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.base : s.grid} />
          <text x={x0 - 8} y={Y(v) + 4} textAnchor="end" className={s.tick} style={{ fontSize: label }}>
            {v === 0 ? "0" : `${v / 1000}k`}
          </text>
        </g>
      ))}
      {xTicks.map((v) => (
        <text key={v} x={X(v)} y={y0 + 18} textAnchor="middle" className={s.tick} style={{ fontSize: label }}>
          {v} s
        </text>
      ))}
      <text x={x1} y={y0 + 34} textAnchor="end" className={s.axis} style={{ fontSize: label }}>
        seconds into the {HEADLINE.plannedS}-second swarm phase
      </text>
      {wide && (
        <text x={x0 - 8} y={yTop - 22} className={s.axis} style={{ fontSize: label }}>
          acknowledged sends
        </text>
      )}

    </svg>

    {/* The server is down: nothing is acknowledged until it is back. */}
    <svg className={`${s.layer} ${s.killLayer}`} viewBox={vb} aria-hidden="true">
      <rect x={K[0]} y={yTop - 6} width={Math.max(3, Rs[0] - K[0])} height={y0 - yTop + 6} className={s.down} />
      <line x1={K[0]} x2={K[0]} y1={yTop - 14} y2={y0} className={s.kill} />
      <text x={K[0] - 6} y={yTop - 18} textAnchor="end" className={s.killLabel} style={{ fontSize: label + 0.5 }}>
        SIGKILL · {HEADLINE.killAtS} s
      </text>
      <text x={Rs[0] + 6} y={yTop - 18} className={s.restartLabel} style={{ fontSize: label }}>
        restart {secs(head.restartS)}
      </text>
    </svg>

    <div className={s.wipe} aria-hidden="true">
      <div className={s.wipeInner}>
        <svg className={s.layer} viewBox={vb}>
          <defs>
            <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--chapter)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--chapter)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`M${A[0]},${A[1]} L${K[0]},${K[1]} L${Rs[0]},${Rs[1]} L${E[0]},${E[1]} L${E[0]},${Y(0)} Z`}
            fill={`url(#${grad})`}
          />
          <polyline points={`${A.join(",")} ${K.join(",")}`} className={s.line} />
          <line x1={K[0]} y1={K[1]} x2={Rs[0]} y2={Rs[1]} className={s.gap} />
          <polyline points={`${Rs.join(",")} ${E.join(",")}`} className={s.line} />
          <circle cx={K[0]} cy={K[1]} r={4.5} className={s.killDot} />
        </svg>
      </div>
    </div>

    {/* The recount after the run. */}
    <svg className={`${s.layer} ${s.endLayer}`} viewBox={vb} aria-hidden="true">
      <circle cx={E[0]} cy={E[1]} r={11} className={s.endHalo} />
      <circle cx={E[0]} cy={E[1]} r={6} className={s.endDot} />
      <text x={E[0] - 16} y={E[1] - 10} textAnchor="end" className={s.endNote} style={{ fontSize: label }}>
        recount · {head.lostAfterRestart} lost
      </text>
    </svg>
    </div>
  );
}

export default function CrashTest() {
  return (
    <Figure
      title="Sixty agents, one SIGKILL"
      tag="Release smoke test"
      foot={
        <>
          From docs/evidence/release_smoke in mcp_agent_mail_rust: {head.agents} agents across {HEADLINE.projects} projects,
          killed halfway through the swarm phase. Integrity is a full PRAGMA integrity_check by C SQLite {HEADLINE.sqlite}{" "}
          with the server stopped. The curve assumes a steady send rate; the counts are measured.
        </>
      }
    >
      <div className={s.root}>
        <div className={s.headline}>
          <div>
            <p className={s.kicker}>
              {head.label} · <span className="num">{head.date}</span>
            </p>
            <p className={s.big}>
              <b className="num">{fmt(head.ackedSends)}</b>
              <span>acknowledged sends</span>
              <span className={s.zero}>
                <b className="num">{head.lostAfterRestart}</b> lost
              </span>
            </p>
          </div>
          <ul className={s.chips}>
            <li className="chip ok">integrity_check: ok</li>
            <li className="chip">restart {secs(head.restartS)}</li>
            <li className="chip">{head.agents} agents</li>
          </ul>
        </div>

        <div className={s.plot}>
          <Timeline wide />
          <Timeline wide={false} />
        </div>

        <div className={s.runs}>
          <p className={s.runsHead}>
            <span>Every recorded run</span>
            <span className="num">0 to {fmt(AXIS_MAX)} acknowledged sends</span>
          </p>
          <ol className={s.list}>
            {ordered.map((r, i) => (
              <li key={r.source} className={`${s.run} ${r === head ? s.lead : ""}`} style={{ "--i": i } as CSSProperties}>
                <p className={s.runLabel}>
                  <span className={s.rel}>{r.label}</span>
                  <span className={`num ${s.date}`}>{r.date}</span>
                </p>
                <div className={s.track} aria-hidden="true">
                  {[2000, 4000, 6000, 8000].map((g) => (
                    <i key={g} style={{ left: `${(g / AXIS_MAX) * 100}%` }} />
                  ))}
                  <span className={s.fill} style={{ "--w": r.ackedSends / AXIS_MAX } as CSSProperties} />
                </div>
                <p className={s.runFacts}>
                  <b className="num">{fmt(r.ackedSends)}</b>
                  <span className={s.ok}>
                    <span className="num">{r.lostAfterRestart}</span> lost
                  </span>
                  <span className={s.ok}>integrity {r.integrityOk ? "ok" : "failed"}</span>
                  <span className={s.restart}>
                    restart <span className="num">{secs(r.restartS)}</span>
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Figure>
  );
}
