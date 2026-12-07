/**
 * The engine's own thread. client.ts starts it once, sends it the module's address, then one
 * request at a time; it fetches and compiles the module, runs each request through the WASI shim,
 * and posts back what the program wrote. A long call then holds up this thread, never the page's.
 */
import type { FromWorker, ToWorker } from "./client";
import { run } from "./wasi";

const send = (m: FromWorker) => postMessage(m);
let compiled: WebAssembly.Module | undefined;
// Requests run one after another, in the order they arrived.
let queue = Promise.resolve();

async function load(url: string) {
  const started = performance.now();
  try {
    try {
      compiled = await WebAssembly.compileStreaming(fetch(url));
    } catch {
      // A server that sends the wrong type: compile from the bytes instead.
      compiled = await WebAssembly.compile(await (await fetch(url)).arrayBuffer());
    }
    send({ kind: "loaded", ms: performance.now() - started });
  } catch {
    send({ kind: "unloaded" });
  }
}

async function exec(id: number, stdin: string) {
  try {
    const r = await run(compiled!, stdin);
    send({ kind: "ran", id, code: r.code, stdout: new TextDecoder().decode(r.stdout), stderr: r.stderr, ms: r.ms });
  } catch {
    send({ kind: "failed", id });
  }
}

onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.kind === "load") void load(data.url);
  else queue = queue.then(() => exec(data.id, data.stdin));
};
