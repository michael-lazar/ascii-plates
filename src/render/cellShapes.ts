/**
 * What the characters the app draws itself are drawn as, beyond the
 * block elements' rectangles: the box-drawing rules, the wedges and
 * triangles, and braille.
 *
 * Measured in dots, the squares the shades are drawn in, counted from
 * the cell's corner. A rule one dot thick is one dot thick in every cell,
 * so a run of them joins with nothing between. The cell's edges are on
 * device pixels, not on dots, so its far edges need not be a whole number
 * of dots away; what is placed in the cell is placed by its size before
 * that rounding, which is the same in every cell, so a rule sits the same
 * distance from the cell's corner in every column. The same shapes
 * measured on a fixed eight by sixteen draw the key caps in the chrome
 * (see `CellGlyph`).
 */

/** A point, in dots from the cell's corner. */
export type Point = readonly [number, number];

/** A closed outline. */
export type Ring = readonly Point[];

export type CellShape =
  /** A rectangle in dots, its edges rounded to pixels: x, y, w, h. */
  | { readonly rect: readonly [number, number, number, number] }
  /** A polygon, filled even-odd, so a second ring is a hole in the first. */
  | { readonly rings: readonly Ring[] };

/**
 * The cell being drawn into.
 *
 * `across` and `down` are where its far edges are, in dots. `width` and
 * `height` are its size before its edges were rounded, the same in every
 * cell, which is what a part in the middle is placed by. `x` and `y` give
 * where a line drawn at a fraction of the cell falls, rounded the way the
 * block elements round theirs, so that a wedge meets a sextant beside it
 * on the same dot.
 */
export interface CellDots {
  across: number;
  down: number;
  width: number;
  height: number;
  x(at: number): number;
  y(at: number): number;
}

/**
 * Where a line at a fraction of a cell falls, in whole dots from its near
 * edge.
 *
 * Counted from whichever edge is nearer, so that a part touching an edge
 * is the same number of dots thick in every cell, and at least one: an
 * eighth rounded where it fell would be two dots in one row and three in
 * the next. The middle is counted from the near edge, so two halves
 * always meet. `size` is the cell in dots before rounding, which is the
 * same in every cell where `across` is not.
 */
export function partLine(at: number, across: number, size: number): number {
  if (at <= 0) return 0;
  if (at >= 1) return across;
  const thick = (part: number) => Math.max(1, Math.round(part * size));
  const dots = at <= 0.5 ? thick(at) : across - thick(1 - at);
  return Math.min(across, Math.max(0, dots));
}

/** A cell measured in exact fractions, for the chrome's fixed key caps. */
export function evenCell(across: number, down: number): CellDots {
  return {
    across,
    down,
    width: across,
    height: down,
    x: (at) => at * across,
    y: (at) => at * down,
  };
}

/**
 * The part of a convex polygon on one side of the line through `a` and
 * `b`: the side `keep` is on.
 */
export function clipToLine(ring: Ring, a: Point, b: Point, keep: Point): Point[] {
  const side = (p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const sign = Math.sign(side(keep));
  const inside = (p: Point) => side(p) * sign >= -1e-9;
  const out: Point[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) {
      const sp = side(p);
      const t = sp / (sp - side(q));
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** A convex polygon cut down to the rectangle from the corner to `w`, `h`. */
export function clipToBox(ring: Ring, w: number, h: number): Point[] {
  let out: Point[] = [...ring];
  const edges: [Point, Point][] = [
    [
      [0, 0],
      [1, 0],
    ],
    [
      [w, 0],
      [w, 1],
    ],
    [
      [0, h],
      [1, h],
    ],
    [
      [0, 0],
      [0, 1],
    ],
  ];
  const middle: Point = [w / 2, h / 2];
  for (const [a, b] of edges) {
    if (out.length === 0) break;
    out = clipToLine(out, a, b, middle);
  }
  return out;
}

/**
 * A convex polygon with every edge moved in by `by`, for the inside of an
 * outline drawn that thick.
 */
export function insetRing(ring: Ring, by: number): Point[] {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = ring[i]!;
    const [x1, y1] = ring[(i + 1) % n]!;
    area += x0 * y1 - x1 * y0;
  }
  const turn = Math.sign(area);
  // Each edge as a point on it, moved inward, and its direction.
  const lines = ring.map((p, i) => {
    const q = ring[(i + 1) % n]!;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const length = Math.hypot(dx, dy);
    const nx = (-dy / length) * turn;
    const ny = (dx / length) * turn;
    return { x: p[0] + nx * by, y: p[1] + ny * by, dx, dy };
  });
  return lines.map((line, i) => {
    const prev = lines[(i + n - 1) % n]!;
    const cross = prev.dx * line.dy - prev.dy * line.dx;
    const t = ((line.x - prev.x) * line.dy - (line.y - prev.y) * line.dx) / cross;
    return [prev.x + prev.dx * t, prev.y + prev.dy * t] as Point;
  });
}
