/**
 * Splines: the construction lines a plate is composed on.
 *
 * A plate is composed before it is drawn. Classical plates are built on
 * arcs, diagonals and thirds, and on a grid of fifty columns none of those
 * can be sketched in the medium itself -- by the time enough glyphs are
 * placed to see the curve, the curve has been committed to. So a spline is
 * a line drawn over the artwork that is not part of it: the pencil under
 * the ink, and never anything that reaches an export.
 *
 * Like `crop.ts`, this knows nothing about the editor. It measures, it
 * says what a press landed on, and it answers what a curve looks like.
 * Everything else is the gesture layer's business.
 *
 * Points are in fractional cell coordinates. A guide at `x = 12.5` is down
 * the middle of column 12 at any zoom, in any font, and still means that
 * when the font size changes under it -- which pixels would not survive,
 * and which whole cells would make too lumpy to be worth drawing over.
 *
 * Hit-testing is in pixels, for the reason the crop handles are: a mark on
 * the curve is chrome, the same size at 25% as at 1200%, so the cell it
 * happens to sit on says nothing about whether the pointer is on it.
 */

import { type GridView, gridAspect } from "@/render/metrics";

export interface Point {
  x: number;
  y: number;
}

export interface SplinePoint extends Point {
  /** A hard kink: the curve meets this point from both sides, bent. */
  corner: boolean;
}

export type SplineId = string;

export interface Spline {
  id: SplineId;
  points: SplinePoint[];
  /** The last point joins back to the first. */
  closed: boolean;
  /**
   * How far the curve leans away from the straight line between its
   * points: 0 is the polyline through them, 1 the ordinary curve.
   */
  tension: number;
}

/** Below this a spline is not a line, and is thrown away rather than kept. */
export const MIN_SPLINE_POINTS = 2;

/**
 * How far outside the plate a guide may reach, in cells.
 *
 * The same answer the shape tools and the crop frame give, and for the
 * same reason: an arc across a plate is a slice of a circle much bigger
 * than it, so a guide is not pinned to the canvas. It is pinned to
 * something, though -- a pointer dragged onto a second monitor should not
 * leave a control point in the next county.
 */
export const SPLINE_REACH = 512;

/**
 * The curve's character, as two whole settings rather than a number.
 *
 * The same choice `NIBS` makes: the product of the parameters is mostly
 * combinations nobody wants, so what is offered is the ones worth having.
 * Straight is not a throwaway rung -- a tension of nought is the polyline
 * through the points, which is how the centre line, the thirds and the
 * diagonals that classical composition is actually built on get drawn,
 * out of the same tool.
 *
 * There was a third, Gentle, at a half. It sat too close to Smooth to be
 * chosen on purpose, and it cost the options bar a button's width. A
 * spline saved with it keeps its curve; neither button shows pressed for
 * it, and choosing one sets it to that.
 */
export interface TensionPreset {
  name: string;
  value: number;
  hint: string;
}

export const TENSIONS: readonly TensionPreset[] = [
  { name: "Straight", value: 0, hint: "Straight lines between points" },
  { name: "Smooth", value: 1, hint: "Smooth curves through the points" },
];

/**
 * Straight, because that is what most guides are: the centre line, the
 * thirds, a diagonal. A curve is the exception, and asking for it is one
 * click on the bar; asking for a straight line when the tool started
 * curved meant every guide began with a correction.
 */
export const DEFAULT_TENSION = 0;

/** Ids are sequential rather than random, so a test can predict them. */
let nextSplineSeq = 1;

export function newSplineId(): SplineId {
  return `spline-${nextSplineSeq++}`;
}

/** Reset the id counter. Test-only, so ids are deterministic per case. */
export function resetSplineIds(): void {
  nextSplineSeq = 1;
}

export function splinePoint(x: number, y: number, corner = false): SplinePoint {
  return { x: clampReach(x), y: clampReach(y), corner };
}

export function createSpline(
  points: readonly SplinePoint[],
  closed = false,
  tension = DEFAULT_TENSION,
): Spline {
  return {
    id: newSplineId(),
    points: points.map((p) => splinePoint(p.x, p.y, p.corner)),
    closed,
    tension: clampTension(tension),
  };
}

export function cloneSpline(spline: Spline): Spline {
  return { ...spline, points: spline.points.map((p) => ({ ...p })) };
}

export function cloneSplines(splines: readonly Spline[]): Spline[] {
  return splines.map(cloneSpline);
}

export function clampTension(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TENSION;
  return Math.min(2, Math.max(0, value));
}

export function clampReach(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(SPLINE_REACH, Math.max(-SPLINE_REACH, value));
}

/** The spline with that id, or undefined. */
export function findSpline(splines: readonly Spline[], id: SplineId): Spline | undefined {
  return splines.find((s) => s.id === id);
}

// ------------------------------------------------------------------ edits

/** Replace one spline in a list, leaving the rest alone. */
export function replaceSpline(splines: readonly Spline[], next: Spline): Spline[] {
  return splines.map((s) => (s.id === next.id ? next : s));
}

export function movePoint(spline: Spline, index: number, to: Point): Spline {
  const points = spline.points.map((p, i) => (i === index ? splinePoint(to.x, to.y, p.corner) : p));
  return { ...spline, points };
}

export function insertPoint(spline: Spline, index: number, at: Point): Spline {
  const points = spline.points.slice();
  points.splice(index, 0, splinePoint(at.x, at.y));
  return { ...spline, points };
}

/**
 * Drop a point, or report that nothing is left worth keeping.
 *
 * Two points are a line and one is nothing, so taking a point off a pair
 * removes the guide rather than leaving a dot on the canvas that only the
 * tool that made it can see.
 */
export function removePoint(spline: Spline, index: number): Spline | null {
  if (spline.points.length <= MIN_SPLINE_POINTS) return null;
  return { ...spline, points: spline.points.filter((_, i) => i !== index) };
}

export function setCorner(spline: Spline, index: number, corner: boolean): Spline {
  return {
    ...spline,
    points: spline.points.map((p, i) => (i === index ? { ...p, corner } : p)),
  };
}

export function translateSpline(spline: Spline, dx: number, dy: number): Spline {
  return {
    ...spline,
    points: spline.points.map((p) => splinePoint(p.x + dx, p.y + dy, p.corner)),
  };
}

// --------------------------------------------------------------- the curve

/**
 * How far apart two samples may fall, in pixels, and the bounds on how
 * many one segment gets.
 *
 * Taken from the chord in pixels rather than in cells, so a curve does not
 * go faceted when it is zoomed in on, and a guide that spans the plate is
 * not sampled a thousand times at 25%.
 */
const SAMPLE_SPACING = 4;
const MIN_SAMPLES = 4;
const MAX_SAMPLES = 64;

/** How finely a segment of this length is sampled, in the view it is drawn in. */
function sampleCount(view: GridView): (a: Point, b: Point) => number {
  return (a, b) =>
    Math.min(
      MAX_SAMPLES,
      Math.max(
        MIN_SAMPLES,
        Math.ceil(
          Math.hypot((b.x - a.x) * view.cellWidth, (b.y - a.y) * view.cellHeight) / SAMPLE_SPACING,
        ),
      ),
    );
}

/**
 * The curve as a polyline, in cell coordinates.
 *
 * One sampler, used to draw it and to hit-test it both, so the curve that
 * can be grabbed is exactly the curve that can be seen.
 *
 * **Centripetal** Catmull-Rom. It interpolates its control points -- which
 * is the whole reason it is here rather than a Bézier, since a guide is a
 * sighting line and placing a point should be placing the curve -- and,
 * unlike the uniform kind, it does not form cusps or loops when two points
 * sit close together, which they will.
 *
 * The geometry is done in aspect-corrected space. A cell is about half as
 * wide as it is tall, so a curve computed in cell space and then stretched
 * into pixels is not the curve that was drawn: the parameterisation is
 * wrong, and the curvature piles up on the horizontal runs. The same
 * correction `shapes.ts` makes for a squared-off drag, for the same
 * reason. (Uniform Catmull-Rom is affine-invariant and could skip this;
 * centripetal is not, and centripetal is the one worth having.)
 */
export function splinePolyline(spline: Spline, view: GridView): Point[] {
  const { points, closed, tension } = spline;
  if (points.length < 2) return points.map((p) => ({ x: p.x, y: p.y }));

  const aspect = gridAspect(view);
  const steps = sampleCount(view);

  const kinked = points.some((p) => p.corner);

  // A closed curve with no corner in it is cyclic, so it is sampled with a
  // point carried round from each end: without them the seam at the first
  // point would be the only place on the ring with no curve either side of
  // it, and would come out as a kink nobody asked for.
  if (closed && !kinked) {
    const n = points.length;
    const ext = [points[n - 1]!, ...points, points[0]!, points[1]!];
    const segments = sampleSegments(ext, tension, aspect, steps);
    const kept = segments.slice(1, n + 1);
    return [...kept.flat(), { x: points[0]!.x, y: points[0]!.y }];
  }

  // Otherwise the list is broken at every corner and each run splined on
  // its own, the corner belonging to both runs -- which is the whole of
  // what makes a corner a kink rather than a point the curve sweeps past.
  const ring = closed ? [...points, points[0]!] : points;
  const runs = splitAtCorners(ring);
  const out: Point[] = [];
  for (const run of runs) out.push(...sampleSegments(run, tension, aspect, steps).flat());
  const last = runs.at(-1)?.at(-1);
  if (last) out.push({ x: last.x, y: last.y });
  return out;
}

/**
 * The stretch of curve a point placed here would add.
 *
 * What the pointer trails behind it while a path is being drawn. It is
 * the real last segment and not a straight line to the cursor: with a
 * curve that interpolates its points, where the next one lands changes
 * the shape of the stretch before it, and a preview that showed a chord
 * would be promising something else.
 *
 * Only three points decide that segment -- the one before the anchor, the
 * anchor, and the point in prospect -- so only those are splined, and the
 * answer is the same one the whole curve would give. Unless the anchor is
 * a corner, which is where the curve breaks: then the stretch begins
 * there and nothing before it has a say.
 */
export function splineTail(spline: Spline, to: Point, view: GridView): Point[] {
  const points = spline.points;
  const anchor = points.at(-1);
  if (!anchor) return [];

  const end = splinePoint(to.x, to.y);
  const before = points.length >= 2 ? points.at(-2)! : null;
  const run = before && !anchor.corner ? [before, anchor, end] : [anchor, end];

  const segments = sampleSegments(run, spline.tension, gridAspect(view), sampleCount(view));
  const last = segments.at(-1);
  return last ? [...last, { x: end.x, y: end.y }] : [];
}

/** Break a list at every corner, the corner belonging to both runs. */
function splitAtCorners(points: readonly SplinePoint[]): SplinePoint[][] {
  const runs: SplinePoint[][] = [];
  let run: SplinePoint[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    run.push(points[i]!);
    if (points[i]!.corner && i < points.length - 1) {
      runs.push(run);
      run = [points[i]!];
    }
  }
  runs.push(run);
  return runs.filter((r) => r.length > 1);
}

/**
 * One array of samples per segment, each half-open: it holds its own start
 * and stops short of its end, which is the next segment's start.
 *
 * Half-open so the caller can keep or drop whole segments -- which is what
 * the cyclic case does with the two it carried round -- without having to
 * reason about which sample is shared with which neighbour.
 */
function sampleSegments(
  points: readonly Point[],
  tension: number,
  aspect: number,
  steps: (a: Point, b: Point) => number,
): Point[][] {
  const n = points.length;
  const out: Point[][] = [];
  const ax = (p: Point) => p.x * aspect;

  for (let i = 0; i < n - 1; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    // The ends are reflected rather than duplicated: a duplicate leaves
    // the knot spacing at nought, which the centripetal parameterisation
    // divides by.
    const p0 = i > 0 ? points[i - 1]! : reflect(p1, p2);
    const p3 = i + 2 < n ? points[i + 2]! : reflect(p2, p1);

    const knot = (a: Point, b: Point) =>
      Math.max(1e-4, Math.sqrt(Math.hypot(ax(b) - ax(a), b.y - a.y)));
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const span = t2 - t1;

    // Tangents scaled to this segment's parameter, then by the tension:
    // at nought they vanish and the cubic collapses to the straight line.
    const tangent = (a: Point, b: Point, ta: number, tb: number) => ({
      x: ((ax(b) - ax(a)) / (tb - ta)) * span * tension,
      y: ((b.y - a.y) / (tb - ta)) * span * tension,
    });
    const m1 = tangent(p0, p2, t0, t2);
    const m2 = tangent(p1, p3, t1, t3);

    const count = steps(p1, p2);
    const samples: Point[] = [];
    for (let s = 0; s < count; s++) {
      const u = s / count;
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      samples.push({
        x: (h00 * ax(p1) + h10 * m1.x + h01 * ax(p2) + h11 * m2.x) / aspect,
        y: h00 * p1.y + h10 * m1.y + h01 * p2.y + h11 * m2.y,
      });
    }
    out.push(samples);
  }
  return out;
}

/** The point `from` would be if `to` were reflected through it. */
function reflect(from: Point, to: Point): Point {
  return { x: 2 * from.x - to.x, y: 2 * from.y - to.y };
}

// -------------------------------------------------------------- hit-testing

/** How far from a control point still counts as being on it, in pixels. */
export const SPLINE_POINT_REACH = 7;

/** How far from the curve itself still counts as being on it, in pixels. */
export const SPLINE_CURVE_REACH = 5;

/** How wide a control point is drawn, in pixels. */
export const SPLINE_POINT_SIZE = 5;

/**
 * What a press took hold of: one of the control points, or the curve at a
 * place where a point could be put.
 */
export type SplineGrip =
  | { kind: "point"; index: number }
  /** The curve, between the points either side of `index`. */
  | { kind: "curve"; index: number };

export interface SplineGrab {
  id: SplineId;
  grip: SplineGrip;
}

/** A cell position from a pixel one. Fractional: a guide is not on a grid. */
export function viewToCell(px: number, py: number, view: GridView): Point {
  return {
    x: (px - view.offsetX) / view.cellWidth,
    y: (py - view.offsetY) / view.cellHeight,
  };
}

/** The pixel a cell position falls on. */
export function cellToView(point: Point, view: GridView): Point {
  return {
    x: view.offsetX + point.x * view.cellWidth,
    y: view.offsetY + point.y * view.cellHeight,
  };
}

/**
 * What is under a pixel, across every spline on the plate.
 *
 * Points before curves, and later splines before earlier ones. Both
 * orders are about what is on top: a point sits on the curve it belongs
 * to, so testing the curve first would make every point unreachable, and
 * the spline drawn last is the one the eye takes to be in front.
 */
export function splineAt(
  splines: readonly Spline[],
  px: number,
  py: number,
  view: GridView,
): SplineGrab | null {
  for (let i = splines.length - 1; i >= 0; i--) {
    const spline = splines[i]!;
    const index = pointAt(spline, px, py, view);
    if (index >= 0) return { id: spline.id, grip: { kind: "point", index } };
  }
  for (let i = splines.length - 1; i >= 0; i--) {
    const spline = splines[i]!;
    const index = curveAt(spline, px, py, view);
    if (index >= 0) return { id: spline.id, grip: { kind: "curve", index } };
  }
  return null;
}

/** The nearest control point within reach, or -1. */
export function pointAt(spline: Spline, px: number, py: number, view: GridView): number {
  let best = -1;
  let bestDistance = SPLINE_POINT_REACH;
  spline.points.forEach((point, index) => {
    const at = cellToView(point, view);
    const distance = Math.max(Math.abs(at.x - px), Math.abs(at.y - py));
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/**
 * Where on the curve a press landed, as the index a point put there would
 * take -- or -1 for a press that missed.
 *
 * Measured against the sampled polyline rather than solved for, because
 * the polyline is what was drawn, and a press is about the line on screen
 * rather than the ideal one behind it.
 */
export function curveAt(spline: Spline, px: number, py: number, view: GridView): number {
  if (spline.points.length < 2) return -1;

  // Each span of the ring, sampled on its own, so a hit can be reported as
  // the index it falls between rather than as a distance along the whole.
  const spans = spline.closed ? spline.points.length : spline.points.length - 1;
  let best = -1;
  let bestDistance = SPLINE_CURVE_REACH;

  for (let i = 0; i < spans; i++) {
    const a = spline.points[i]!;
    const b = spline.points[(i + 1) % spline.points.length]!;
    // Sampled as a two-point spline of the same tension: near enough the
    // shape of that span of the whole, and it keeps this independent of
    // how the runs happen to be broken up. Built by hand rather than
    // through `createSpline`, which would spend an id on a measurement.
    const span: Spline = { id: spline.id, points: [a, b], closed: false, tension: spline.tension };
    const polyline = splinePolyline(span, view);
    for (const sample of polyline) {
      const at = cellToView(sample, view);
      const distance = Math.hypot(at.x - px, at.y - py);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i + 1;
      }
    }
  }
  return best;
}
