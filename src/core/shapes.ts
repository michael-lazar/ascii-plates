/**
 * Rectangles and ellipses.
 *
 * Both tools work the same way: a drag gives a bounding box, the box gives
 * a stencil of covered cells, and an outline is that stencil's edge. Going
 * through the filled form means the outline of an ellipse is exactly the
 * boundary of the shape the fill would produce, so switching between the
 * two never shifts a cell.
 *
 * The box may be larger than the plate -- an arc across a canvas is a slice
 * of a circle much bigger than it -- so the stencil is built a row at a
 * time and only the rows and columns the caller asks for are materialised.
 * A shape the size of a city is then no more expensive than the plate it
 * is drawn on.
 *
 * Points come back in row-major order, which is what `paintRun` wants: it
 * steps along a row to skip the column a double-width glyph already covers.
 */

import type { Rect } from "@/core/border";
import { expandToNib, type Nib, nibReach, SINGLE_CELL } from "@/core/nib";
import { rectFromPoints } from "@/core/selection";

export type ShapeKind = "box" | "ellipse";

/** Whether a shape draws its edge only, or every cell inside it. */
export type ShapeStyle = "fill" | "outline";

interface Point {
  x: number;
  y: number;
}

/**
 * The bounding box of a shape drag.
 *
 * The two shapes are dragged out differently, because they are described
 * differently. A rectangle is named by two opposite corners, so the drag
 * runs corner to corner. An ellipse is named by a centre and two radii --
 * nobody thinks of a circle as the thing inscribed in a square they have
 * not drawn yet -- so the press sets the centre and the drag names a point
 * on the rim, growing the shape outwards in all four directions at once.
 * That also makes every ellipse an odd number of cells across and down,
 * which is the only way a circle can have a cell at its middle.
 *
 * Holding shift squares it off -- on screen, not in cells. A cell is about
 * twice as tall as it is wide in every monospace font, so an equal count of
 * rows and columns draws a tall rectangle and a visibly oval circle.
 * `aspect` is a cell's width over its height, and the constraint is applied
 * in that space, so a constrained drag gives back the shape the name
 * promises.
 *
 * A squared-off box takes the longer of its two sides, so it follows the
 * pointer rather than lagging behind whichever axis moved less. A squared
 * ellipse is a circle through the pointer, which is the same idea written
 * for a shape that has no sides.
 *
 * `span` is the width of the glyph the shape is drawn in. An emoji is two
 * columns wide, so a shape drawn in them is a whole number of emoji
 * across: the box comes back an even number of columns wide, and
 * `shapeStrokePoints` lays its stencil out a glyph at a time.
 */
export function shapeRect(
  kind: ShapeKind,
  from: Point,
  to: Point,
  square: boolean,
  aspect: number,
  span: 1 | 2 = 1,
): Rect {
  if (kind === "ellipse") return radiusRect(from, to, square, aspect, span);
  const rect = cornerRect(from, to, square, aspect);
  if (span === 1) return rect;

  // Rounded up to whole glyphs on the side the pointer is, so the corner
  // the drag began at stays where it was put.
  const width = Math.ceil(rect.width / 2) * 2;
  const x = rect.x === from.x ? rect.x : rect.x + rect.width - width;
  return { ...rect, x, width };
}

/** The box between two corners, in cells. */
function cornerRect(from: Point, to: Point, square: boolean, aspect: number): Rect {
  if (!square) return rectFromPoints(from.x, from.y, to.x, to.y);

  const ratio = aspect > 0 ? aspect : 1;
  const stepX = to.x < from.x ? -1 : 1;
  const stepY = to.y < from.y ? -1 : 1;

  // Measured in cell heights, so the two axes are comparable.
  const side = Math.max((Math.abs(to.x - from.x) + 1) * ratio, Math.abs(to.y - from.y) + 1);
  const columns = Math.max(1, Math.round(side / ratio));
  const rows = Math.max(1, Math.round(side));

  return rectFromPoints(
    from.x,
    from.y,
    from.x + stepX * (columns - 1),
    from.y + stepY * (rows - 1),
  );
}

/**
 * The box around a centre and a point on the rim, in cells.
 *
 * `from` is the middle cell and `to` is a cell the curve has to pass
 * through, so the box is a reach mirrored on both axes: always odd, always
 * centred on the cell the drag began in. Which side of the centre the
 * pointer is on does not matter, only how far away it is.
 *
 * The pointer is on the curve, not at the corner of the box around it.
 * Taking the two offsets as the two radii is the obvious reading of
 * "drag out a radius" and it is wrong everywhere except along an axis: an
 * ellipse is inscribed in its box and touches it only at four points, so
 * a drag out to the corner leaves the curve a long way inside the
 * pointer -- for a circle, a full 41% of the way back to the middle,
 * which is not a shape anyone was aiming at.
 *
 * So the radii are solved for instead, in screen units, from the one
 * thing the gesture actually says: the curve goes through here. That
 * leaves a degree of freedom, since any number of ellipses pass through a
 * point, and it is spent on keeping a drag along an axis meaning exactly
 * what it used to mean -- all reach to that side, nothing to the other.
 * The pair that does both is
 *
 *     a = sqrt(u * (u + v)),  b = sqrt(v * (u + v))
 *
 * for a pointer `u` across and `v` down from the centre, which satisfies
 * `u^2/a^2 + v^2/b^2 = 1` by construction. Drag straight out and `v` is
 * nought, so `a` is `u` and `b` is nothing. Drag at the diagonal and both
 * radii come out `sqrt(2)` times the reach, which is the circle through
 * the pointer.
 *
 * Shift asks for a circle, so there is nothing left to solve: both radii
 * are the distance to the pointer.
 *
 * An ellipse drawn in emoji is a whole number of them across, and that
 * cannot be centred on one column: an odd count puts a glyph in the middle
 * and an even one puts a seam there. So its middle is the edge of the
 * pressed cell nearer the pointer, and it grows a glyph at a time either
 * side of that -- one emoji wider each column the pointer moves, which is
 * the same rate a narrow ellipse grows at.
 */
function radiusRect(from: Point, to: Point, square: boolean, aspect: number, span: 1 | 2): Rect {
  const ratio = aspect > 0 ? aspect : 1;
  // Both reaches in cell heights, so they can be compared and combined.
  const u = Math.abs(to.x - from.x) * ratio;
  const v = Math.abs(to.y - from.y);
  const sum = u + v;

  const a = square ? Math.hypot(u, v) : Math.sqrt(u * sum);
  const b = square ? Math.hypot(u, v) : Math.sqrt(v * sum);

  const ry = radiusCells(b);
  const y = from.y - ry;
  const height = ry * 2 + 1;

  if (span === 2) {
    // Measured from that edge, which is half a cell nearer the pointer
    // than the middle of the pressed cell.
    const glyphs = Math.max(1, radiusCells(a / ratio));
    const middle = to.x < from.x ? from.x : from.x + 1;
    return { x: middle - glyphs, y, width: glyphs * 2, height };
  }

  const rx = radiusCells(a / ratio);
  return { x: from.x - rx, y, width: rx * 2 + 1, height };
}

/**
 * Whole cells of reach, from a radius measured in cells.
 *
 * Two corrections, both of them about the stencil rather than about the
 * geometry. `fillRow` samples cell centres against the ellipse inscribed
 * in the box, and a box of `2r + 1` cells inscribes a radius of `r + 0.5`
 * -- half a cell more than the reach it was built from -- so that half
 * cell comes off here, and the curve lands where it was asked to.
 *
 * What is left is rounded up rather than to the nearest cell. A radius
 * only exists in whole cells, and of the two it can land on, the larger
 * is the one that still has the pointer inside the shape: an ellipse a
 * cell wider than asked for is barely a different shape, and one a cell
 * narrower leaves the pointer outside the curve it drew, which is the
 * thing this whole arrangement is here to stop.
 */
function radiusCells(reach: number): number {
  return Math.max(0, Math.ceil(reach - 0.5));
}

/**
 * Which columns of one row the shape covers.
 *
 * An ellipse is sampled at cell centres against the ellipse inscribed in
 * the box, the same rule the lasso fills a polygon by. At the sizes this is
 * used at it gives the shapes pixel art settled on long ago: a 5x5 circle
 * comes out as the familiar row widths 3, 5, 5, 5, 3.
 *
 * A row outside the box is empty, which is what makes the top and bottom
 * rows of a shape part of its edge.
 */
function fillRow(kind: ShapeKind, rect: Rect, y: number, out: Uint8Array): void {
  if (y < 0 || y >= rect.height) {
    out.fill(0);
    return;
  }
  if (kind === "box") {
    out.fill(1);
    return;
  }

  const rx = rect.width / 2;
  const ry = rect.height / 2;
  const dy = (y + 0.5 - ry) / ry;
  const dySquared = dy * dy;
  for (let x = 0; x < rect.width; x++) {
    const dx = (x + 0.5 - rx) / rx;
    out[x] = dx * dx + dySquared <= 1 ? 1 : 0;
  }
}

/**
 * True when all four of a covered cell's neighbours are covered too, which
 * is what keeps it out of an outline. Columns outside the box count as
 * uncovered, so the left and right ends of a row are always edge.
 */
function isInterior(
  above: Uint8Array,
  current: Uint8Array,
  below: Uint8Array,
  x: number,
  width: number,
): boolean {
  if (x === 0 || current[x - 1] === 0) return false;
  if (x + 1 >= width || current[x + 1] === 0) return false;
  return above[x] === 1 && below[x] === 1;
}

/**
 * The cells a shape covers, in row-major order and in plate coordinates.
 *
 * `clip` limits which cells come back, not the shape itself: the stencil is
 * still reasoned about over the whole box, so a cell at the plate's edge
 * whose neighbour lies off it is correctly judged interior rather than
 * being turned into a false edge.
 */
export function shapePoints(kind: ShapeKind, style: ShapeStyle, rect: Rect, clip?: Rect): Point[] {
  if (rect.width <= 0 || rect.height <= 0) return [];

  const x0 = clip ? Math.max(0, clip.x - rect.x) : 0;
  const y0 = clip ? Math.max(0, clip.y - rect.y) : 0;
  const x1 = clip ? Math.min(rect.width, clip.x + clip.width - rect.x) : rect.width;
  const y1 = clip ? Math.min(rect.height, clip.y + clip.height - rect.y) : rect.height;
  if (x1 <= x0 || y1 <= y0) return [];

  // Three rows is all the edge test ever looks at, and they are rotated
  // rather than reallocated.
  let above = new Uint8Array(rect.width);
  let current = new Uint8Array(rect.width);
  let below = new Uint8Array(rect.width);
  fillRow(kind, rect, y0 - 1, above);
  fillRow(kind, rect, y0, current);

  const points: Point[] = [];
  for (let y = y0; y < y1; y++) {
    fillRow(kind, rect, y + 1, below);
    for (let x = x0; x < x1; x++) {
      if (current[x] === 0) continue;
      if (style === "outline" && isInterior(above, current, below, x, rect.width)) continue;
      points.push({ x: rect.x + x, y: rect.y + y });
    }
    const spare = above;
    above = current;
    current = below;
    below = spare;
  }
  return points;
}

/**
 * The cells a shape drag lays down, nib and all.
 *
 * Shared by the gesture that writes the shape and the preview that shows
 * it, so the two cannot drift apart.
 *
 * Size is the thickness of an outline, and shape is the stamp that
 * thickness is made of. A fill has no thickness to set -- its extent is
 * the box that was dragged -- so the nib is left out of it rather than
 * quietly growing the shape past where the drag ended.
 *
 * `span` is the width of the glyph the nib is measured for, since an
 * emoji nib is counted in whole emoji.
 *
 * The clip grows by the nib's reach before the stencil is taken, so a cell
 * just off the plate still widens into the cells on it. By the reach of
 * the block rather than of the shape: a round nib reaches less far at the
 * diagonals, and working that out per cell to save a handful of them from
 * a clip that is only an optimisation is not worth the arithmetic.
 *
 * A wide glyph is stencilled a glyph at a time rather than a column at a
 * time. Taken by the column, half the edge of a curve lands on the second
 * column of a glyph, where no emoji can start; the run drops those, and
 * the cell beside each one was inside the shape and so never on the edge,
 * which left holes all round it. So the box is read as a row of two-column
 * slots, the stencil is taken over those, and each slot comes back as the
 * column its glyph starts in.
 */
export function shapeStrokePoints(
  kind: ShapeKind,
  style: ShapeStyle,
  rect: Rect,
  nib: Nib,
  clip: Rect,
  span: 1 | 2 = 1,
): Point[] {
  const pen = style === "outline" ? nib : SINGLE_CELL;
  const reach = nibReach(pen, span);
  const grown: Rect = {
    x: clip.x - reach,
    y: clip.y - reach,
    width: clip.width + reach * 2,
    height: clip.height + reach * 2,
  };
  if (span === 1) return expandToNib(shapePoints(kind, style, rect, grown), pen, span);

  const slots: Rect = { ...rect, x: 0, width: Math.ceil(rect.width / 2) };
  const first = Math.floor((grown.x - rect.x) / 2);
  const slotClip: Rect = {
    ...grown,
    x: first,
    width: Math.ceil((grown.x + grown.width - rect.x) / 2) - first,
  };
  const points = shapePoints(kind, style, slots, slotClip).map((p) => ({
    x: rect.x + p.x * 2,
    y: p.y,
  }));
  return expandToNib(points, pen, span);
}
