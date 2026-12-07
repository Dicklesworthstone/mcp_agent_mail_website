/**
 * Drawing helpers shared by four chapter-opener pieces (coordination, mail, leases, durability).
 * Pure functions of their inputs, so a piece renders the same on the server and in the browser.
 */
import type { CSSProperties } from "react";

export type Pt = [number, number];

/** One decimal place: short, stable SVG numbers. */
export const r1 = (n: number) => Math.round(n * 10) / 10;

/** An SVG path through `pts`, closed when `close` is set. */
export const path = (pts: Pt[], close = false) =>
  pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("") + (close ? "Z" : "");

/** A point on the quadratic Bézier a → b bent towards c. */
export const bez = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
};

/** A point on the cubic Bézier a → b with control points c and d. */
export const bez3 = (a: Pt, c: Pt, d: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [k0 * a[0] + k1 * c[0] + k2 * d[0] + k3 * b[0], k0 * a[1] + k1 * c[1] + k2 * d[1] + k3 * b[1]];
};

/** The control point that bows the segment a → b sideways by `k` (positive bends to its left). */
export const bow = (a: Pt, b: Pt, k: number): Pt => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const n = Math.hypot(dx, dy) || 1;
  return [(a[0] + b[0]) / 2 + (dy / n) * k, (a[1] + b[1]) / 2 - (dx / n) * k];
};

/** A small seeded generator (mulberry32): deterministic "randomness" for SSR. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The eleven stops of a `travel` keyframe (0%, 10% … 100%), as custom properties --x0…--y10 on the
 * moving element, plus its resting place (--rx, --ry) for when motion is off.
 */
export function travel(pts: Pt[], rest: Pt, extra: Record<string, string | number> = {}): CSSProperties {
  const v: Record<string, string | number> = { "--rx": `${r1(rest[0])}px`, "--ry": `${r1(rest[1])}px`, ...extra };
  pts.forEach(([x, y], i) => {
    v[`--x${i}`] = `${r1(x)}px`;
    v[`--y${i}`] = `${r1(y)}px`;
  });
  return v as CSSProperties;
}

/**
 * A parallel projection of a world with z up, seen from a camera turned `yaw` degrees about z and
 * looking down at `pitch` degrees, scaled by `s` about the screen point (ox, oy). x runs down to the
 * right, y down to the left; yaw 45 and pitch 30 is the 2:1 isometric.
 */
export function view(ox: number, oy: number, s: number, yaw = 45, pitch = 30) {
  const [c, n] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)];
  const [sp, cp] = [Math.sin((pitch * Math.PI) / 180), Math.cos((pitch * Math.PI) / 180)];
  const p = (x: number, y: number, z = 0): Pt => [ox + s * (x * c - y * n), oy + s * ((x * n + y * c) * sp - z * cp)];
  /** A flat quad on the plane at height z. */
  const tile = (x: number, y: number, w: number, d: number, z = 0) =>
    path([p(x, y, z), p(x + w, y, z), p(x + w, y + d, z), p(x, y + d, z)], true);
  /** The three visible faces of a box: [right side, left side, top]. */
  const box = (x: number, y: number, w: number, d: number, h: number, z = 0) =>
    [
      path([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)], true),
      path([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)], true),
      tile(x, y, w, d, z + h),
    ] as const;
  /** The SVG matrix that lays a drawing in local (x, y) units onto the plane at height z, from (x, y). */
  const flat = (x: number, y: number, z = 0) => {
    const [ex, ey] = p(x, y, z);
    const m = [s * c, s * n * sp, -s * n, s * c * sp].map((v) => Math.round(v * 1e4) / 1e4);
    return `matrix(${m.join(" ")} ${r1(ex)} ${r1(ey)})`;
  };
  return { p, tile, box, flat };
}
