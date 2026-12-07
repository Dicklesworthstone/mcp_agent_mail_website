"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/components/motion";
import AgentMailTerminal, {
  type AgentMailTerminalHandle,
} from "@/components/agent-mail-terminal";
import {
  loadDashboardArtifacts,
  type DashboardRunnerStatus,
} from "@/lib/agent-mail-wasm";
import {
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";

const DEFAULT_DASHBOARD_ZOOM = 1;
const MIN_DASHBOARD_ZOOM = 0.55;
const MAX_DASHBOARD_ZOOM = 1.15;
const DASHBOARD_ZOOM_STEP = 0.1;

function clampDashboardZoom(zoom: number): number {
  return Math.min(MAX_DASHBOARD_ZOOM, Math.max(MIN_DASHBOARD_ZOOM, Number(zoom.toFixed(2))));
}

/**
 * Starts the verified artifact download the first time a terminal renders in the browser, ahead of
 * the terminal's own mount effect. It used to start when this module was evaluated, which also
 * happened on pages that only prefetched the home page, so every page paid for the WebAssembly.
 * The loader memoizes, so later renders reuse the same download. It is requested once: after a
 * failure the loader drops its cache, and the terminal's own start or its Retry fetches again.
 */
let artifactsRequested = false;
function requestArtifactsEarly() {
  if (artifactsRequested || typeof window === "undefined") return;
  artifactsRequested = true;
  void loadDashboardArtifacts().catch(() => {
    // AgentMailTerminal owns the visible fallback and retry path. Clearing the flag here would
    // start a second, unseen download on the very next render, which the failure itself causes.
  });
}

/**
 * How far below the view the terminal may sit and still start at once: a quarter of the window's
 * height. On a desktop the console is in view, or a few pixels under the fold (39 px at 1280x720), so
 * it starts with the page as before; on a phone it sits a third of a screen below (371 px at
 * 390x844) and starts once the reader scrolls toward it, which keeps the WebAssembly start out of
 * the phone's first seconds. The verified download above still begins with the page.
 */
const TERMINAL_START_MARGIN = "0px 0px 25% 0px";

export default function HeroMedia() {
  requestArtifactsEarly();
  const hostRef = useRef<HTMLDivElement>(null);
  // Browsers without IntersectionObserver start the terminal at once.
  const [near, setNear] = useState(
    () => typeof window !== "undefined" && typeof IntersectionObserver === "undefined",
  );
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const wasDashboardFullscreenRef = useRef(false);
  const terminalRef = useRef<AgentMailTerminalHandle>(null);
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<DashboardRunnerStatus | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_DASHBOARD_ZOOM);
  const effectivePaused = paused || prefersReducedMotion;
  const dashboardReady = status !== null && !loadError;
  const replayControlLabel = prefersReducedMotion
    ? "Dashboard replay is paused because reduced motion is enabled"
    : effectivePaused
      ? "Play dashboard replay"
      : "Pause dashboard replay";
  const replayControlTitle = prefersReducedMotion
    ? "Replay stays paused while reduced motion is enabled"
    : !dashboardReady
      ? "Replay controls become available when the interactive dashboard is ready"
      : effectivePaused
        ? "Play replay"
        : "Pause replay";

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setNear(true);
      },
      { rootMargin: TERMINAL_START_MARGIN },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = document.fullscreenElement === hostRef.current;
      const wasDashboardFullscreen = wasDashboardFullscreenRef.current;
      wasDashboardFullscreenRef.current = active;
      setIsFullscreen(active);
      window.requestAnimationFrame(() => {
        terminalRef.current?.refit();
        if (active) terminalRef.current?.focus();
        else if (wasDashboardFullscreen) fullscreenButtonRef.current?.focus();
      });
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    let settledFrame = 0;
    const layoutFrame = window.requestAnimationFrame(() => {
      terminalRef.current?.refit();
      settledFrame = window.requestAnimationFrame(() => terminalRef.current?.refit());
    });
    return () => {
      window.cancelAnimationFrame(layoutFrame);
      if (settledFrame) window.cancelAnimationFrame(settledFrame);
    };
  }, [isFullscreen]);

  async function toggleFullscreen() {
    setFullscreenError(null);
    try {
      if (document.fullscreenElement === hostRef.current) {
        await document.exitFullscreen();
      } else if (hostRef.current) {
        await hostRef.current.requestFullscreen();
      }
    } catch {
      setFullscreenError("Fullscreen is unavailable in this browser context.");
    }
  }

  return (
    <div
      ref={hostRef}
      className={`group relative bg-[#020611] ${isFullscreen ? "flex h-dvh w-screen flex-col overflow-hidden" : "w-full overflow-visible"}`}
      data-testid="hero-tui-demo"
      data-fullscreen={isFullscreen ? "true" : "false"}
      data-active-screen={loadError ? "error" : status?.active_screen ?? "loading"}
      data-dashboard-filter={loadError ? "error" : status?.dashboard_filter ?? "loading"}
      data-frame-index={status?.frame_index ?? 0}
      data-reduced-motion={prefersReducedMotion ? "true" : "false"}
      data-zoom={zoom.toFixed(2)}
    >
      <div
        className={`relative min-h-0 bg-black ${
          isFullscreen ? "flex-1" : "aspect-[2/1] min-h-[340px] w-full sm:min-h-[440px]"
        }`}
      >
        <AgentMailTerminal
          ref={terminalRef}
          start={near}
          paused={effectivePaused}
          reducedMotion={prefersReducedMotion}
          fullscreen={isFullscreen}
          zoom={zoom}
          onError={() => {
            setLoadError(true);
            setStatus(null);
          }}
          onReady={(nextStatus) => {
            setLoadError(false);
            setStatus(nextStatus);
          }}
          onRetry={() => {
            setLoadError(false);
            setStatus(null);
          }}
          onStatus={setStatus}
        />
      </div>

      <div
        className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#050a14] px-2 py-1.5 sm:px-3"
        data-testid="hero-dashboard-controls"
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPaused((current) => !current)}
            className="grid h-9 w-9 place-items-center text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={replayControlLabel}
            disabled={prefersReducedMotion || !dashboardReady}
            title={replayControlTitle}
          >
            {effectivePaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => terminalRef.current?.reset()}
            disabled={!dashboardReady}
            className="grid h-9 w-9 place-items-center text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label="Reset dashboard replay"
            title={dashboardReady ? "Reset replay" : "Available when the interactive dashboard is ready"}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Dashboard zoom controls">
          <button
            type="button"
            onClick={() => setZoom((current) => clampDashboardZoom(current - DASHBOARD_ZOOM_STEP))}
            disabled={!dashboardReady || zoom <= MIN_DASHBOARD_ZOOM}
            className="grid h-9 w-9 place-items-center text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label="Zoom dashboard out"
            title="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(DEFAULT_DASHBOARD_ZOOM)}
            disabled={!dashboardReady}
            className="h-9 min-w-14 px-2 font-mono text-xs font-bold tabular-nums text-cyan-100 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label={`Reset dashboard zoom to ${Math.round(DEFAULT_DASHBOARD_ZOOM * 100)} percent`}
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((current) => clampDashboardZoom(current + DASHBOARD_ZOOM_STEP))}
            disabled={!dashboardReady || zoom >= MAX_DASHBOARD_ZOOM}
            className="grid h-9 w-9 place-items-center text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label="Zoom dashboard in"
            title="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {fullscreenError && (
            <p role="status" className="max-w-52 text-right text-[10px] font-medium leading-tight text-rose-300">
              {fullscreenError}
            </p>
          )}
          <button
            ref={fullscreenButtonRef}
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex h-9 items-center gap-1.5 bg-blue-500/15 px-2.5 text-xs font-bold text-blue-100 transition-colors hover:bg-blue-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            aria-label={isFullscreen ? "Exit dashboard fullscreen" : "Open dashboard fullscreen"}
            title={isFullscreen ? "Exit fullscreen" : "Fill browser window"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      <p
        className="pointer-events-none absolute bottom-[3.25rem] left-2 z-10 bg-[#020611]/90 px-2 py-1 font-mono text-[9px] text-cyan-100 opacity-0 transition-opacity group-focus-within:opacity-100"
      >
        Ctrl+Esc returns keyboard focus to the page
      </p>

      <p data-testid="hero-dashboard-runtime-status" className="sr-only" aria-live="polite">
        {loadError
          ? "Interactive terminal unavailable; static preview shown."
          : status
            ? `Agent Mail ${status.active_screen} screen ready.`
            : "Verifying Agent Mail browser assets."}
      </p>
      <p data-testid="hero-dashboard-data-summary" className="sr-only">
        {status
          ? `${status.projects} projects, ${status.agents} agents, ${status.messages} messages. `
          : ""}
        Current replay counters start from a read-only Agent Mail SQLite aggregate export and may
        change as synthetic events run; names, paths, messages, and replay events are synthetic
        public-demo details.
      </p>
    </div>
  );
}
