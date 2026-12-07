/**
 * The engine on the server: the same public/engine/am-engine.wasm the live lab runs in the browser,
 * run through the same WASI shim while a page is prerendered. Figures that show a fixed scenario
 * call it from a server component, so their numbers come from Agent Mail's own Rust rather than a
 * port of it, and the page still ships them as static HTML.
 *
 * Only for pages that are prerendered at build time: a serverless function would not carry the
 * module (its file trace holds no public/ files).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import manifest from "@/lib/engine-manifest.json";
import { run } from "./wasi";

let compiled: Promise<WebAssembly.Module> | undefined;
const engine = () =>
  (compiled ??= readFile(join(process.cwd(), "public", manifest.file)).then((bytes) => WebAssembly.compile(bytes)));

/** One request to the engine; throws with the engine's own message if it refuses. */
export async function engineAtBuild<T>(op: string, request: Record<string, unknown>): Promise<T> {
  const r = await run(await engine(), JSON.stringify({ op, ...request }));
  let reply: { ok?: boolean; error?: string } & T;
  try {
    reply = JSON.parse(new TextDecoder().decode(r.stdout));
  } catch {
    // A panic prints to stderr and leaves stdout empty.
    throw new Error(`engine ${op}: no reply (exit ${r.code}) ${r.stderr}`.trim());
  }
  if (r.code !== 0 || !reply.ok) throw new Error(`engine ${op}: ${reply.error ?? (r.stderr || `exit ${r.code}`)}`);
  return reply;
}
