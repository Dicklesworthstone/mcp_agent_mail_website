"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Figure } from "@/components/home/parts";
import s from "./guard.module.css";

/*
 * One agent's terminal with the guard installed. The hook's words are the installed plugin's own
 * (crates/mcp-agent-mail-guard/src/lib.rs:2207-2221); "Guard installed successfully." is
 * crates/mcp-agent-mail-cli/src/lib.rs:12410; the receipt's fields are `_AdmissionStore.record`
 * (guard lib.rs:1212-1219) and its home `agent-mail-guard-admissions-v1` (lib.rs:1013).
 * Commit ids and line counts are illustrative.
 */

const REPO = "/data/projects/mcp_agent_mail_rust";
const HEAD = "e9041874";
const OWN_COMMIT = "7c41e2a95d0b8f3c61a2e4d7b9f05c1e83a6d214";
const DB_COMMIT = "9b0d3f42c8e17a5d06b39f4e2a71c8d5e0f6b913";
const MAC = "b84f1c07e5d29a63f0c8e4d17a52b9e6c3f08d41a7e95b2c6d10f3e8a4b7c295";

interface Step {
  label: string;
  caption: ReactNode;
  body: ReactNode;
}

function Cmd({ children, exit }: { children: ReactNode; exit?: number }) {
  return (
    <span className={s.cmd}>
      <span className="p">$ </span>
      {children}
      {exit !== undefined && <span className={`${s.exit} ${exit === 0 ? s.exitOk : s.exitBad}`}>exit {exit}</span>}
      {"\n"}
    </span>
  );
}

const STEPS: Step[] = [
  {
    label: "Install",
    caption: (
      <>
        One command per repository. Hooks already there keep running in the chain, and <code>--prepush</code> adds the
        push check and the commit receipts.
      </>
    ),
    body: (
      <>
        <Cmd exit={0}>
          am guard install {REPO} . --prepush
        </Cmd>
        <span className="s">Guard installed successfully.</span>
        {"\n"}
      </>
    ),
  },
  {
    label: "Refused",
    caption: (
      <>
        queries.rs sits inside GreenCastle&apos;s exclusive lease on <code>crates/mcp-agent-mail-db/src/**</code>. The hook
        names the file, the glob and the holder, and the commit never happens.
      </>
    ),
    body: (
      <>
        <Cmd>git add crates/mcp-agent-mail-db/src/queries.rs crates/mcp-agent-mail-tools/src/messaging.rs</Cmd>
        <Cmd exit={1}>git commit -m &quot;messaging: bound the reply wait (br-amhym)&quot;</Cmd>
        <span className="e">ERROR: mcp-agent-mail: file reservation conflict detected!</span>
        {"\n"}
        <span className="e">
          {"  "}crates/mcp-agent-mail-db/src/queries.rs conflicts with reservation &apos;crates/mcp-agent-mail-db/src/**&apos; held
          by GreenCastle
        </span>
        {"\n\n"}
        <span className="m">
          Set AGENT_MAIL_GUARD_MODE=warn to allow commit anyway, or AGENT_MAIL_BYPASS=1 to skip this guard.
        </span>
        {"\n"}
      </>
    ),
  },
  {
    label: "Own lease",
    caption: (
      <>
        messaging.rs is under BlueLake&apos;s own lease, and an agent&apos;s own leases never block it. That half of the
        work goes in now.
      </>
    ),
    body: (
      <>
        <Cmd exit={0}>
          git commit -m &quot;messaging: bound the reply wait (br-amhym)&quot; -- crates/mcp-agent-mail-tools/src/messaging.rs
        </Cmd>
        [main {OWN_COMMIT.slice(0, 8)}] messaging: bound the reply wait (br-amhym)
        {"\n"}
        <span className="m"> 1 file changed, 14 insertions(+), 6 deletions(-)</span>
        {"\n"}
      </>
    ),
  },
  {
    label: "Released",
    caption: (
      <>
        GreenCastle finishes and calls <code>release_file_reservations</code>. Nothing else changes, and the same commit
        now goes straight through.
      </>
    ),
    body: (
      <>
        <span className={s.event}>
          GreenCastle · release_file_reservations → {"{ "}
          <span className="k">&quot;released&quot;</span>: <span className="n">1</span>, <span className="k">&quot;released_at&quot;</span>:{" "}
          <span className="s">&quot;2026-12-07T14:31:07.412519Z&quot;</span>
          {" }"}
        </span>
        {"\n"}
        <Cmd exit={0}>git commit -m &quot;db: index reply rows for the bounded wait (br-amhym)&quot;</Cmd>
        [main {DB_COMMIT.slice(0, 8)}] db: index reply rows for the bounded wait (br-amhym)
        {"\n"}
        <span className="m"> 1 file changed, 9 insertions(+)</span>
        {"\n"}
      </>
    ),
  },
  {
    label: "Receipt",
    caption: (
      <>
        Each clean commit leaves a signed admission receipt in <code>.git</code>. Pre-push skips commits that carry one and
        checks the rest, so a lease taken later never blocks publishing work that was already cleared.
      </>
    ),
    body: (
      <>
        <Cmd>jq . .git/agent-mail-guard-admissions-v1/*-{DB_COMMIT.slice(0, 8)}*.json</Cmd>
        {"{\n  "}
        <span className="k">&quot;mac&quot;</span>: <span className="s">&quot;{MAC}&quot;</span>
        {",\n  "}
        <span className="k">&quot;payload&quot;</span>
        {": {\n    "}
        <span className="k">&quot;agent&quot;</span>: <span className="s">&quot;BlueLake&quot;</span>
        {",\n    "}
        <span className="k">&quot;archive_observation&quot;</span>: <span className="s">&quot;present&quot;</span>
        {",\n    "}
        <span className="k">&quot;binding&quot;</span>
        {": {\n      "}
        <span className="k">&quot;project&quot;</span>: <span className="s">&quot;{REPO}&quot;</span>
        {",\n      "}
        <span className="k">&quot;repository&quot;</span>: <span className="s">&quot;{REPO}&quot;</span>
        {",\n      "}
        <span className={s.elide}>… 11 more: archive, policy digest, file identities</span>
        {"\n    },\n    "}
        <span className="k">&quot;commit&quot;</span>: <span className="s">&quot;{DB_COMMIT}&quot;</span>
        {",\n    "}
        <span className="k">&quot;complete&quot;</span>: <span className="n">true</span>
        {",\n    "}
        <span className="k">&quot;mode&quot;</span>: <span className="s">&quot;block&quot;</span>
        {"\n  }\n}\n"}
        <Cmd exit={0}>git push origin main</Cmd>
        To https://github.com/Dicklesworthstone/mcp_agent_mail_rust.git
        {"\n   "}
        {HEAD}..{DB_COMMIT.slice(0, 8)}  main -&gt; main
        {"\n"}
      </>
    ),
  },
];

const LAST = STEPS.length - 1;
const STEP_MS = 2800;

const reduceQuery = "(prefers-reduced-motion: reduce)";
function subscribeReduce(cb: () => void) {
  const mq = window.matchMedia(reduceQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function subscribeVisibility(cb: () => void) {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
}

export default function GuardFigure() {
  const rootRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<HTMLPreElement>(null);
  const blockRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const reduce = useSyncExternalStore(subscribeReduce, () => window.matchMedia(reduceQuery).matches, () => true);
  const shown = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible", () => false);
  /** The page renders the whole session; motion replays it once, a step at a time. */
  const [step, setStep] = useState(LAST);
  const [playing, setPlaying] = useState(false);
  const [near, setNear] = useState(false);
  const armed = useRef(false);

  // Start the replay just before the figure scrolls into view, once.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        const on = Boolean(e?.isIntersecting);
        setNear(on);
        if (on && !armed.current && !window.matchMedia(reduceQuery).matches) {
          armed.current = true;
          setStep(0);
          setPlaying(true);
        }
      },
      { rootMargin: "0px 0px 15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const running = playing && near && shown && !reduce;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => {
      const next = Math.min(LAST, step + 1);
      setStep(next);
      if (next === LAST) setPlaying(false);
    }, STEP_MS);
    return () => window.clearTimeout(t);
  }, [running, step]);

  // Keep the newest step in view inside the terminal (the page itself never scrolls).
  useEffect(() => {
    const term = termRef.current;
    const block = blockRefs.current[step];
    if (!term || !block) return;
    const bottom = block.offsetTop + block.offsetHeight + 16;
    const top = Math.max(0, Math.min(block.offsetTop - 12, bottom - term.clientHeight));
    term.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }, [step, reduce]);

  const pick = (i: number) => {
    setPlaying(false);
    setStep(i);
  };

  return (
    <Figure
      title="git commit, with the guard installed"
      tag="am guard"
      foot={
        <>
          The hook&apos;s messages, exit codes and receipt fields are copied from crates/mcp-agent-mail-guard/src/lib.rs; commit
          ids are illustrative.
        </>
      }
    >
      <div ref={rootRef} className={s.root}>
        <div className={s.bar}>
          <div className={`seg ${s.steps}`} role="group" aria-label="Steps of the session">
            {STEPS.map((st, i) => (
              <button key={st.label} type="button" aria-pressed={i === step} onClick={() => pick(i)}>
                <span className={`num ${s.n}`}>{i + 1}</span>
                {st.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`copy ${s.replay}`}
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
          >
            <RotateCcw aria-hidden="true" />
            Replay
          </button>
        </div>

        <div className={`well ${s.term}`}>
          <div className="well-head">
            <span className={s.dots} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className={s.who}>
              <b>BlueLake</b> · ~/mcp_agent_mail_rust
            </span>
            <span className={s.env}>AGENT_NAME=BlueLake</span>
          </div>
          <pre ref={termRef} tabIndex={0} aria-label="Terminal session">
            {STEPS.map((st, i) => (
              <span
                key={st.label}
                ref={(el) => {
                  blockRefs.current[i] = el;
                }}
                className={`${s.block} ${i < step ? s.past : i === step ? s.now : s.future}`}
                aria-hidden={i > step}
              >
                {st.body}
                {i < LAST && "\n"}
              </span>
            ))}
          </pre>
        </div>

        <p className={s.caption} aria-live="polite">
          <span className={`num ${s.capn}`}>
            {step + 1}/{STEPS.length}
          </span>
          <span>{STEPS[step]!.caption}</span>
        </p>
      </div>
    </Figure>
  );
}
