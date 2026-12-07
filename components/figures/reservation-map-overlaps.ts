import { engineAtBuild } from "@/lib/engine/build-time";
import { GLOBS, LEASES, ROWS, type OverlapTable } from "./reservation-map-data";

/**
 * Which of the reservation map's patterns overlap, answered by pattern_overlap.rs itself: the
 * engine's `claims.overlap` over every claim glob, lease pattern and file in the tree, run once
 * while the page is prerendered.
 */
export async function reservationOverlaps(): Promise<OverlapTable> {
  const heads = [...new Set([...GLOBS, ...LEASES.map((l) => l.pattern)])];
  const all = [...new Set([...heads, ...ROWS.filter((r) => !r.dir).map((r) => r.path)])];
  const { overlap, patterns } = await engineAtBuild<{
    overlap: boolean[][];
    patterns: { normalized: string; glob: boolean; valid: boolean }[];
  }>("claims.overlap", { patterns: all });
  const table: OverlapTable = { meets: {}, info: {} };
  heads.forEach((p, i) => {
    const c = patterns[i]!;
    if (!c.valid) throw new Error(`reservation map: ${p} is not a matchable pattern`);
    table.info[p] = { norm: c.normalized, glob: c.glob };
    table.meets[p] = all.filter((_, j) => overlap[i]![j]);
  });
  return table;
}
