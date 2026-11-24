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
 * says what a press landed on, and it answers what a guide looks like.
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

import type { GridView } from "@/render/metrics";

export interface Point {
  x: number;
  y: number;
}

export type SplineId = string;

export interface Spline {
  id: SplineId;
  points: Point[];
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

/** Ids are sequential rather than random, so a test can predict them. */
let nextSplineSeq = 1;

export function newSplineId(): SplineId {
  return `spline-${nextSplineSeq++}`;
}

/** Reset the id counter. Test-only, so ids are deterministic per case. */
export function resetSplineIds(): void {
  nextSplineSeq = 1;
}

export function splinePoint(x: number, y: number): Point {
  return { x: clampReach(x), y: clampReach(y) };
}

export function createSpline(points: readonly Point[]): Spline {
  return {
    id: newSplineId(),
    points: points.map((p) => splinePoint(p.x, p.y)),
  };
}

export function cloneSpline(spline: Spline): Spline {
  return { ...spline, points: spline.points.map((p) => ({ ...p })) };
}

export function cloneSplines(splines: readonly Spline[]): Spline[] {
  return splines.map(cloneSpline);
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

/**
 * True when the path ends on the point it began at.
 *
 * Nothing is stored to say so: the ring is the two end points in one
 * place, and the edits below keep them together so a corner of it moves
 * as one. Three points at least, or it is a line drawn there and back.
 */
export function isClosed(spline: Spline): boolean {
  const { points } = spline;
  if (points.length < 3) return false;
  const first = points[0]!;
  const last = points.at(-1)!;
  return first.x === last.x && first.y === last.y;
}

/** The indices that move together with this one: both ends of a ring. */
function joined(spline: Spline, index: number): number[] {
  const last = spline.points.length - 1;
  if ((index === 0 || index === last) && isClosed(spline)) return [0, last];
  return [index];
}

export function movePoint(spline: Spline, index: number, to: Point): Spline {
  const moved = joined(spline, index);
  const points = spline.points.map((p, i) => (moved.includes(i) ? splinePoint(to.x, to.y) : p));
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
 * tool that made it can see. The corner where a ring closes is both its
 * ends, so taking it off takes both and leaves the path open.
 */
export function removePoint(spline: Spline, index: number): Spline | null {
  const removed = joined(spline, index);
  const points = spline.points.filter((_, i) => !removed.includes(i));
  if (points.length < MIN_SPLINE_POINTS) return null;
  return { ...spline, points };
}

export function translateSpline(spline: Spline, dx: number, dy: number): Spline {
  return {
    ...spline,
    points: spline.points.map((p) => splinePoint(p.x + dx, p.y + dy)),
  };
}

// ---------------------------------------------------------------- the line

/**
 * The guide as a polyline, in cell coordinates: a copy of its points.
 *
 * Always straight between points. The centre line, the thirds and the
 * diagonals that classical composition is built on are all straight, and
 * an arc can be sighted from a few short runs. There was once a curve
 * here, with a tension and corner points to kink it; it was dropped.
 */
export function splinePolyline(spline: Spline): Point[] {
  return spline.points.map((p) => ({ x: p.x, y: p.y }));
}

/**
 * The stretch of line a point placed here would add: from the last point
 * to the pointer, which is what trails behind it while a path is drawn.
 */
export function splineTail(spline: Spline, to: Point): Point[] {
  const anchor = spline.points.at(-1);
  if (!anchor) return [];
  return [
    { x: anchor.x, y: anchor.y },
    { x: clampReach(to.x), y: clampReach(to.y) },
  ];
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
 * Where on the line a press landed, as the index a point put there would
 * take -- or -1 for a press that missed.
 *
 * Measured in pixels against each span, so the reach is the same at every
 * zoom and on the short axis of a cell as on the long one.
 */
export function curveAt(spline: Spline, px: number, py: number, view: GridView): number {
  if (spline.points.length < 2) return -1;

  let best = -1;
  let bestDistance = SPLINE_CURVE_REACH;

  for (let i = 0; i < spline.points.length - 1; i++) {
    const a = cellToView(spline.points[i]!, view);
    const b = cellToView(spline.points[i + 1]!, view);
    const distance = distanceToSegment(px, py, a, b);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i + 1;
    }
  }
  return best;
}

/** How far a pixel is from the nearest point of a segment. */
function distanceToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t =
    length === 0 ? 0 : Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / length));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}
