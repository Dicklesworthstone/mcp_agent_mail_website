/**
 * The page's engine: Agent Mail's own Rust compiled to WebAssembly (engine/, a WASI command). It
 * runs in a worker of its own (worker.ts) so that a call never holds up the page. The worker
 * fetches and compiles the module once, when a figure first needs it; every call then runs it on
 * one JSON request, one call after another in the order they were made.
 */
import manifest from "@/lib/engine-manifest.json";
import type { Run } from "./wasi";

/** What the page sends the worker: the module to fetch and compile, or one request to run on it. */
export type ToWorker = { kind: "load"; url: string } | { kind: "run"; id: number; stdin: string };
type Ran = Omit<Run, "stdout"> & { stdout: string };
/** What the worker sends back. */
export type FromWorker =
  | { kind: "loaded"; ms: number }
  | { kind: "unloaded" }
  | ({ kind: "ran"; id: number } & Ran)
  | { kind: "failed"; id: number };

export const engineManifest = manifest;
export const engineUrl = `${manifest.file}?v=${manifest.version}`;

/** What the engine has done on this page, for the panel that reports it. */
export interface EngineStats {
  calls: number;
  /** Milliseconds the engine itself ran, summed over every call. */
  ms: number;
  /** Milliseconds from the first fetch to a compiled module, once it has loaded. */
  loadMs: number | null;
  failures: number;
}
let stats: EngineStats = { calls: 0, ms: 0, loadMs: null, failures: 0 };
const listeners = new Set<() => void>();
const publish = (next: Partial<EngineStats>) => {
  stats = { ...stats, ...next };
  for (const fn of listeners) fn();
};
/** For useSyncExternalStore. */
export const subscribeStats = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const getStats = () => stats;
const serverStats: EngineStats = { calls: 0, ms: 0, loadMs: null, failures: 0 };
export const getServerStats = () => serverStats;

let worker: Worker | undefined;
let loaded: Promise<Worker> | undefined;
let loading: { resolve(): void; reject(): void } | undefined;
const waiting = new Map<number, { resolve(r: Ran): void; reject(): void }>();
let ids = 0;

/** Ends a worker that threw: its load and its calls fail, and the next call starts another. */
function stop(w: Worker) {
  w.terminate();
  if (worker !== w) return;
  worker = undefined;
  loaded = undefined;
  loading?.reject();
  loading = undefined;
  for (const p of waiting.values()) p.reject();
  waiting.clear();
}

function start() {
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
    if (m.kind === "loaded") {
      publish({ loadMs: m.ms });
      loading?.resolve();
      loading = undefined;
    } else if (m.kind === "unloaded") {
      loading?.reject();
      loading = undefined;
    } else {
      const p = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.kind === "ran") p?.resolve(m);
      else p?.reject();
    }
  };
  w.onerror = (e) => {
    e.preventDefault();
    stop(w);
  };
  return w;
}

function load() {
  if (!loaded) {
    loaded = new Promise<Worker>((resolve, reject) => {
      const w = (worker ??= start());
      loading = { resolve: () => resolve(w), reject };
      // Absolute: a bundler may start the worker from a blob: URL, against which a path resolves nowhere.
      w.postMessage({ kind: "load", url: new URL(engineUrl, location.href).href } satisfies ToWorker);
    });
    loaded.catch(() => (loaded = undefined));
  }
  return loaded;
}

/** Starts fetching the engine early, for a figure that is about to need it. */
export const warmEngine = () => void load().catch(() => {});

export interface Reply {
  ok: boolean;
  error?: string;
  /** Milliseconds the engine ran this request, measured around its `_start`. */
  ms: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each op has its own reply shape
  [key: string]: any;
}

/**
 * One request to the engine. It never rejects: an engine that could not be fetched or that stopped
 * comes back as `{ok: false, error}` with a sentence a figure can show as it is.
 */
export async function call(op: string, request: Record<string, unknown> = {}): Promise<Reply> {
  let r: Ran;
  try {
    const w = await load();
    r = await new Promise<Ran>((resolve, reject) => {
      if (w !== worker) return reject();
      const id = ++ids;
      waiting.set(id, { resolve, reject });
      w.postMessage({ kind: "run", id, stdin: JSON.stringify({ op, ...request }) } satisfies ToWorker);
    });
  } catch {
    publish({ failures: stats.failures + 1 });
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return {
      ok: false,
      ms: 0,
      error: offline
        ? "You appear to be offline, so the engine could not be downloaded. Reconnect and reload the page."
        : "The engine could not be downloaded or started in this browser. Reloading the page usually fixes it.",
    };
  }
  let reply: Reply;
  try {
    reply = JSON.parse(r.stdout);
  } catch {
    const why = r.stderr.trim().split("\n").filter(Boolean).at(-1);
    reply = { ok: false, error: why ? `The engine stopped: ${why}` : `The engine exited with code ${r.code}.`, ms: 0 };
  }
  reply.ms = r.ms;
  publish({ calls: stats.calls + 1, ms: stats.ms + r.ms, failures: stats.failures + (reply.ok ? 0 : 1) });
  return reply;
}
