/**
 * The engine the live lab runs: public/engine/am-engine.wasm, Agent Mail's own Rust compiled to a
 * WASI command (engine/), run here through the same shim the page uses (lib/engine/wasi.ts). Each
 * test asks one op a question whose answer the product's code decides, so a module rebuilt from a
 * changed product, or a broken shim, fails here before it reaches the page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { run } from "@/lib/engine/wasi";
import manifest from "@/lib/engine-manifest.json";

let engine: WebAssembly.Module;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each op has its own reply shape
async function ask(op: string, request: Record<string, unknown> = {}): Promise<any> {
  const r = await run(engine, JSON.stringify({ op, ...request }));
  expect(r.code, r.stderr).toBe(0);
  const reply = JSON.parse(new TextDecoder().decode(r.stdout));
  expect(reply.ok, reply.error).toBe(true);
  return reply;
}

beforeAll(async () => {
  const bytes = readFileSync(join(process.cwd(), "public", manifest.file));
  expect(bytes.length).toBe(manifest.bytes);
  engine = await WebAssembly.compile(bytes);
});

describe("am-engine.wasm", () => {
  it("reports the commit it was built from, as the manifest records it", async () => {
    const info = await ask("engine.info");
    expect(info.commit).toBe(manifest.rustCommit);
  });

  it("answers bad requests with an error instead of stopping", async () => {
    const r = await run(engine, "not json");
    expect(JSON.parse(new TextDecoder().decode(r.stdout))).toMatchObject({ ok: false });
    const unknown = JSON.parse(new TextDecoder().decode((await run(engine, '{"op":"nope.nope"}')).stdout));
    expect(unknown.ok).toBe(false);
  });

  it("finds lease conflicts with the reservation tool's index", async () => {
    const held = [
      { agent: "GreenCastle", pattern: "src/auth/**", exclusive: true },
      { agent: "BlueLake", pattern: "src/db/*.rs", exclusive: true },
      { agent: "RedStone", pattern: "docs/guide.md", exclusive: false },
    ];
    const ask1 = await ask("claims.request", { agent: "PurpleBear", exclusive: true, paths: ["src/**", "tests/**", "docs/*.md"], held });
    expect(ask1.results.map((r: { conflicts: number[] }) => r.conflicts)).toEqual([[0, 1], [], [2]]);
    // A shared claim only conflicts with exclusive leases.
    const ask2 = await ask("claims.request", { agent: "PurpleBear", exclusive: false, paths: ["docs/*.md"], held });
    expect(ask2.results[0].conflicts).toEqual([]);
    // An agent's own lease never blocks it.
    const ask3 = await ask("claims.request", { agent: "GreenCastle", exclusive: true, paths: ["src/auth/session.rs"], held });
    expect(ask3.results[0].conflicts).toEqual([]);
  });

  it("applies the overlap rule in both directions", async () => {
    const r = await ask("claims.overlap", { patterns: ["src/**", "src/lib.rs", "*.md"] });
    expect(r.overlap).toEqual([
      [true, true, false],
      [true, true, false],
      [false, false, true],
    ]);
  });

  it("names agents and catches the classic mistakes", async () => {
    const g = await ask("names.generate", { count: 5 });
    expect(g.names).toHaveLength(5);
    expect(g.adjectives * g.nouns).toBeGreaterThan(1000);
    for (const n of g.names) expect((await ask("names.check", { value: n })).valid).toBe(true);
    expect((await ask("names.check", { value: "claude-code" })).mistake.kind).toBe("PROGRAM_NAME_AS_AGENT");
    expect((await ask("names.check", { value: "all" })).mistake.kind).toBe("BROADCAST_ATTEMPT");
    expect((await ask("names.check", { value: "AirTrafficControl" })).reserved).toBe(true);
  });

  it("grades an agent's health", async () => {
    const r = await ask("health.grade", {
      inputs: {
        ack_on_time_count: 45,
        ack_late_count: 2,
        ack_pending_count: 1,
        ack_p50_latency_micros: 540_000_000,
        reservation_clean_count: 31,
        reservation_late_release_count: 0,
        reservation_expired_count: 0,
        reservation_active_count: 2,
        contact_policy_respected_count: 64,
        contact_policy_violation_count: 0,
        last_active_age_micros: 120_000_000,
        decision_count: 3,
      },
    });
    expect(r.cards[0].grade).toBe("a");
    expect(r.cards[0].metrics).toHaveLength(5);
  });

  it("finds a deadlock cycle and leaves a chain alone", async () => {
    const held = [
      { agent: "GreenCastle", pattern: "src/auth/**" },
      { agent: "BlueLake", pattern: "src/db/*.rs" },
    ];
    const cyc = await ask("atc.deadlock", {
      held,
      wants: [
        { agent: "GreenCastle", pattern: "src/db/schema.rs" },
        { agent: "BlueLake", pattern: "src/auth/session.rs" },
      ],
    });
    expect(cyc.cycles).toEqual([["BlueLake", "GreenCastle"]]);
    const chain = await ask("atc.deadlock", { held, wants: [{ agent: "GreenCastle", pattern: "src/db/schema.rs" }] });
    expect(chain.edges).toHaveLength(1);
    expect(chain.cycles).toEqual([]);
  });

  it("names a cycle in waits-for order, as the advisory's arrows read", async () => {
    // GreenCastle waits for BlueLake's db, BlueLake for RedStone's docs, RedStone for GreenCastle's auth.
    const held = [
      { agent: "GreenCastle", pattern: "src/auth/**" },
      { agent: "BlueLake", pattern: "src/db/*.rs" },
      { agent: "RedStone", pattern: "docs/**" },
    ];
    const wants = [
      { agent: "GreenCastle", pattern: "src/db/schema.rs" },
      { agent: "BlueLake", pattern: "docs/api.md" },
      { agent: "RedStone", pattern: "src/auth/session.rs" },
    ];
    for (let run = 0; run < 3; run++) {
      const r = await ask("atc.deadlock", { held, wants });
      expect(r.cycles).toEqual([["BlueLake", "RedStone", "GreenCastle"]]);
    }
  });

  it("suspects a quiet agent before it releases its leases", async () => {
    const activity = Array.from({ length: 20 }, (_, i) => i * 55);
    const reviews = Array.from({ length: 80 }, (_, i) => i * 30);
    const r = await ask("atc.liveness", { program: "claude-code", activity, reviews });
    const actions = r.reviews.map((x: { action: string | null }) => x.action).filter(Boolean);
    expect(r.prior).toBe(60);
    expect(actions.indexOf("Suspect")).toBeGreaterThanOrEqual(0);
    expect(actions.indexOf("ReleaseReservations")).toBeGreaterThan(actions.indexOf("Suspect"));
  });

  it("prices the default liveness decision across the belief simplex", async () => {
    const r = await ask("atc.surface", { n: 10 });
    expect(r.points).toHaveLength(66);
    expect(r.loss_table.map((x: { action: string }) => x.action)).toEqual(["DeclareAlive", "Suspect", "ReleaseReservations"]);
    const dead = r.points.find((p: unknown[]) => p[2] === 1);
    expect(dead[3]).toBe("ReleaseReservations");
  });

  it("detects a latency regime change the way the console does", async () => {
    let seed = 7;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 8;
    const latencies = [...Array.from({ length: 150 }, () => 40 + noise()), ...Array.from({ length: 100 }, () => 95 + noise())];
    const r = await ask("metrics.stream", { latencies });
    expect(r.changes.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(r.changes[0].at - 150)).toBeLessThanOrEqual(3);
    expect(r.intervals[0]).toBeNull();
    expect(r.intervals[200]).toHaveLength(2);
  });

  it("encodes robot output as TOON in fewer tokens", async () => {
    const r = await ask("robot.toon", { value: { inbox: [{ id: 1, from: "BlueLake" }, { id: 2, from: "GoldFox" }] } });
    expect(r.toon).toContain("inbox[2]{id,from}:");
    expect(r.tokens.toon).toBeLessThan(r.tokens.json);
  });

  it("scrubs secrets before a mailbox is shared", async () => {
    const key = "sk-" + "ant-" + "x".repeat(24);
    const r = await ask("share.scrub", { text: `use ${key} and postgres://app:${"p".repeat(8)}@db/main` });
    expect(r.redactions).toBe(2);
    expect(r.text).not.toContain(key);
    expect(r.text).toContain("[REDACTED]");
  });
});
