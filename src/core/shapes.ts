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
import { clampToolSize, expandToNib, nibReach } from "@/core/nib";
import { rectFromPoints } from "@/core/selection";

export type ShapeKind = "box" | "ellipse";

/** Whether a shape draws its edge only, or every cell inside it. */
export type ShapeStyle = "outline" | "fill";

interface Point {
  x: number;
  y: number;
}

/**
 * The bounding box of a shape drag.
 *
 * Holding shift squares it off -- on screen, not in cells. A cell is about
 * twice as tall as it is wide in every monospace font, so an equal count of
 * rows and columns draws a tall rectangle and a visibly oval circle.
 * `aspect` is a cell's width over its height, and the constraint is applied
 * in that space, so a constrained drag gives back the shape the name
 * promises.
 *
 * The longer of the two sides wins, so the shape follows the pointer rather
 * than lagging behind whichever axis moved less.
 */
export function shapeRect(from: Point, to: Point, square: boolean, aspect: number): Rect {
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
 * Size is the thickness of an outline. A fill has no thickness to set --
 * its extent is the box that was dragged -- so the nib is left out of it
 * rather than quietly growing the shape past where the drag ended.
 *
 * The clip grows by the nib's reach before the stencil is taken, so a cell
 * just off the plate still widens into the cells on it.
 */
export function shapeStrokePoints(
  kind: ShapeKind,
  style: ShapeStyle,
  rect: Rect,
  size: number,
  clip: Rect,
): Point[] {
  const nib = style === "outline" ? clampToolSize(size) : 1;
  const reach = nibReach(nib);
  const grown: Rect = {
    x: clip.x - reach,
    y: clip.y - reach,
    width: clip.width + reach * 2,
    height: clip.height + reach * 2,
  };
  return expandToNib(shapePoints(kind, style, rect, grown), nib);
}
