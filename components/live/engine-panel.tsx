"use client";

import { Cpu } from "lucide-react";
import { engineManifest } from "@/lib/engine/client";
import { useEngineStats } from "@/lib/engine/use-engine";
import { formatMs } from "./tile";
import s from "./engine-panel.module.css";

const kb = (n: number) => `${Math.round(n / 1024).toLocaleString("en-US")} KB`;

/**
 * What runs the lab: the module's size, where its code came from, and what it has done on this page
 * so far. The counts update after every call.
 */
export default function EnginePanel({ files }: { files: number }) {
  const st = useEngineStats();
  const m = engineManifest;
  return (
    <aside className={`${s.panel} reveal`} aria-label="The engine behind these figures">
      <span className={s.glyph} aria-hidden="true">
        <Cpu />
      </span>
      <div className={s.what}>
        <p className={s.line}>
          <b>One WebAssembly module, {kb(m.bytes)}</b> ({kb(m.gzipBytes)} over the wire), compiled from{" "}
          {files} source files of mcp_agent_mail_rust at{" "}
          <a href={`https://github.com/Dicklesworthstone/mcp_agent_mail_rust/tree/${m.rustCommit}`} rel="noopener">
            {m.rustCommit.slice(0, 7)}
          </a>
          . It runs in a worker of its own, so the page never waits on it.
        </p>
      </div>
      <dl className={s.counts}>
        <div>
          <dt>Calls</dt>
          <dd>{st.calls.toLocaleString("en-US")}</dd>
        </div>
        <div>
          <dt>Engine time</dt>
          <dd>{st.calls ? formatMs(st.ms) : "–"}</dd>
        </div>
        <div>
          <dt>Loaded in</dt>
          <dd>{st.loadMs === null ? "–" : formatMs(st.loadMs)}</dd>
        </div>
      </dl>
    </aside>
  );
}
