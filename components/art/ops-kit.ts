/**
 * Drawing helpers shared by the four chapter-opener pieces for ATC, the console, speed and start.
 * Pure functions of their inputs, so every piece renders the same on the server and in the browser.
 * The projection is the 2:1 isometric the other chapter openers use (x runs down to the right, y
 * down to the left, z up), so the eight openers share one floor.
 */

export type Pt = [number, number];

/** One decimal place: short, stable SVG numbers. */
export const r1 = (n: number) => Math.round(n * 10) / 10;

/** An SVG path through `pts`, closed when `close` is set. */
export const path = (pts: Pt[], close = true) =>
  pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("") + (close ? "Z" : "");

/** The point at `deg` degrees (0 = +x, clockwise on screen) on a circle of radius `r` about the origin. */
export const polar = (r: number, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
};

/** A pie slice of radius `r` about the origin from `a0` to `a1` degrees. */
export const wedge = (r: number, a0: number, a1: number) => {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  return `M0 0L${r1(x0)} ${r1(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${r1(x1)} ${r1(y1)}Z`;
};

/**
 * A parallel projection about (ox, oy): x runs down to the right, y down to the left, z straight up,
 * scaled by `s`; `k` is how far a step along x or y drops (0.5 is the 2:1 isometric).
 */
export function iso(ox: number, oy: number, s = 1, k = 0.5) {
  const p = (x: number, y: number, z = 0): Pt => [ox + (x - y) * s, oy + (x + y) * k * s - z * s];
  /** The three visible faces of a box: [right side (+x), left side (+y), top]. */
  const box = (x: number, y: number, w: number, d: number, h: number, z = 0) =>
    [
      path([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)]),
      path([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)]),
      path([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)]),
    ] as const;
  /** The SVG matrix that lays a drawing in (x, y) floor units onto the plane at height z. */
  const floor = (z = 0) => `matrix(${s} ${k * s} ${-s} ${k * s} ${r1(ox)} ${r1(oy - z * s)})`;
  return { p, box, floor };
}

/** The speed-up of `before` over `after`, written the way perf-wins.tsx writes it: 36×, 4.3×. */
export const times = (before: number, after: number) => {
  const r = before / after;
  return r >= 10 ? `${Math.round(r)}×` : `${r.toFixed(1)}×`;
};

/** A negative animation delay that puts a `period`-long loop at phase `at` (0–1) when the page loads. */
export const phase = (at: number, period: number) => `${Math.round(-(((at % 1) + 1) % 1) * period * 100) / 100}s`;
