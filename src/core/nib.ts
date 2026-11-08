/**
 * The nib a tool draws with: how many cells across, and which of them.
 *
 * A size is a square block of cells, N across and N down, centred on the
 * cell under the pointer. Square in cells rather than on screen: a nib is a
 * footprint, not a drawn shape, and "three cells across" is the thing being
 * chosen. Size 1 is the single cell every tool used to write, and it stays
 * exactly that -- the run is handed back untouched, in the order it came.
 *
 * A shape then says which cells of that block the nib actually covers. The
 * square was the only answer while a nib meant a thicker line, and a
 * thicker line has no corners to lose. It stopped being the only answer
 * when the nib started laying down background colour: a wash is an area,
 * and an area made of squares has a staircase along every edge that no
 * amount of care with the stroke will smooth.
 *
 * The two are orthogonal here and are not offered that way: `NIBS` is a
 * short list of whole nibs, size and shape together, because the product
 * of the two is mostly combinations nobody wants.
 */

import type { Rect } from "@/core/border";
import { linePoints } from "@/core/selection";

export const MIN_TOOL_SIZE = 1;
export const MAX_TOOL_SIZE = 16;

/**
 * The shapes a nib can be cut to.
 *
 * Three, because three is as many silhouettes as a block of cells can hold
 * and still be told apart at the sizes this app is worked at. The square is
 * the block itself, and the nib every stroke was drawn with until now. The
 * round one is the stencil the ellipse tool fills, so a dab is a disc of
 * exactly the size that tool would have drawn. The cross is the thinnest
 * nib that still reaches all four ways: the pointer's own row and column,
 * and nothing else.
 *
 * At small sizes they collapse into each other, which is a fact about the
 * grid rather than a gap in the set: at one and two cells all three are
 * the block, and the round nib is still the block at three, because a
 * circle through the centres of a three-cell grid misses no cell. Only
 * the cross has corners to drop that early.
 */
export type NibShape = "square" | "round" | "cross";

export const NIB_SHAPES: readonly NibShape[] = ["square", "round", "cross"];

/** A shape from anywhere else -- an old session, a test -- made legal. */
export function clampNibShape(shape: string): NibShape {
  return NIB_SHAPES.includes(shape as NibShape) ? (shape as NibShape) : "square";
}

export interface Nib {
  size: number;
  shape: NibShape;
}

/**
 * The nibs the bar offers: five, chosen rather than crossed.
 *
 * Shape and size were two controls for a while, which multiplied out to
 * fifteen buttons -- and only ten different nibs, since the three shapes
 * come to the same cells at one and two, and the round one is still the
 * block at three. Fifteen buttons for ten nibs, eight of which nobody
 * would reach for, is a grid pretending to be a choice.
 *
 * So the ladder is a short list of whole nibs instead. One rung per size,
 * each in the shape that size is actually good for: the block at 1 and 2,
 * where there is nothing else it could be; the cross at 3, which is the
 * one thing three cells can be that a block is not; the disc at 5, which
 * is the first size the rounding shows at; and the block again at 8, for
 * a solid wash.
 *
 * It stops being a grid, and the model behind it does not care: any shape
 * at any size from 1 to 16 is still a legal nib, which is what lets an old
 * session or a test hold one that has no button. The bar simply does not
 * offer it.
 */
export const NIBS: readonly Nib[] = [
  { size: 1, shape: "square" },
  { size: 2, shape: "square" },
  { size: 3, shape: "cross" },
  { size: 5, shape: "round" },
  { size: 8, shape: "square" },
];

/**
 * The next nib up or down the ladder, which is what the bracket keys walk.
 *
 * Only the sign of `direction` is read: the rungs are not evenly spaced,
 * so a step is one rung rather than a distance. A nib that is not on the
 * ladder at all steps to the nearest rung the asked-for way, by size,
 * which means the keys always move and never land behind where they
 * started.
 */
export function stepNib(size: number, shape: NibShape, direction: number): Nib {
  const current = clampToolSize(size);
  const here = NIBS.findIndex((rung) => rung.size === current && rung.shape === shape);
  const first = NIBS[0]!;
  const last = NIBS.at(-1)!;

  if (direction === 0) return here < 0 ? { size: current, shape } : NIBS[here]!;

  if (here < 0) {
    // Off the ladder: the nearest rung the asked-for way, so the step is
    // never a move backwards.
    if (direction < 0) return NIBS.filter((rung) => rung.size < current).at(-1) ?? first;
    return NIBS.find((rung) => rung.size > current) ?? last;
  }
  return NIBS[Math.max(0, Math.min(NIBS.length - 1, here + Math.sign(direction)))]!;
}

interface Point {
  x: number;
  y: number;
}

export function clampToolSize(size: number): number {
  if (!Number.isFinite(size)) return MIN_TOOL_SIZE;
  return Math.max(MIN_TOOL_SIZE, Math.min(MAX_TOOL_SIZE, Math.round(size)));
}

/**
 * The block the nib is cut from, relative to the cell under the pointer.
 *
 * Every shape is cut from this same square, so this is what a nib reaches
 * across whichever one is chosen, and the round and cross nibs are the
 * cells of it they keep rather than boxes of their own.
 *
 * An even size cannot sit centred on one cell, so it leans down and to the
 * right -- the direction a glyph grows from its own anchor.
 */
export function nibRect(size: number): Rect {
  const across = clampToolSize(size);
  // Subtracted rather than negated: negating zero gives -0, which is a
  // strange thing for a rectangle to carry around.
  const start = 0 - Math.floor((across - 1) / 2);
  return { x: start, y: start, width: across, height: across };
}

/** How far the nib reaches from the cell it is centred on. */
export function nibReach(size: number): number {
  return clampToolSize(size) - 1;
}

/**
 * Which cells of the block a shape covers, as offsets from the pointer.
 *
 * Row-major, so walking the offsets in order walks the footprint in order
 * too. Every shape keeps the pointer's own cell: a nib that does not mark
 * where it was put down is not a nib.
 *
 * The round nib samples cell centres against the ellipse inscribed in the
 * block -- the rule `fillRow` in `shapes.ts` fills an ellipse by, which is
 * what makes a dab and a dragged-out circle of the same size the same
 * cells. It is written out again here rather than imported because the
 * dependency runs the other way: a shape widens its outline to the nib. A
 * test holds the two together, which is the part that could drift.
 *
 * The cross is the pointer's row and column. An even block has no single
 * middle, so both middle lines count and the arms come out two cells
 * thick -- the lean `nibRect` already makes, made on both axes.
 */
export function nibOffsets(size: number, shape: NibShape): Point[] {
  const across = clampToolSize(size);
  const rect = nibRect(across);
  const out: Point[] = [];

  // The two middle indices, which are the same index when there is one.
  const lo = Math.floor((across - 1) / 2);
  const hi = Math.ceil((across - 1) / 2);
  const radius = across / 2;

  for (let row = 0; row < across; row++) {
    for (let column = 0; column < across; column++) {
      if (!covers(shape, row, column, lo, hi, radius)) continue;
      out.push({ x: rect.x + column, y: rect.y + row });
    }
  }
  return out;
}

function covers(
  shape: NibShape,
  row: number,
  column: number,
  lo: number,
  hi: number,
  radius: number,
): boolean {
  switch (shape) {
    case "square":
      return true;
    case "cross":
      return (column >= lo && column <= hi) || (row >= lo && row <= hi);
    case "round": {
      const dx = (column + 0.5 - radius) / radius;
      const dy = (row + 0.5 - radius) / radius;
      return dx * dx + dy * dy <= 1;
    }
  }
}

/**
 * Widen a run of cells to the nib.
 *
 * Duplicates are dropped and the result comes back row-major, which is what
 * `paintRun` wants: it walks a row to skip the column a double-width glyph
 * already covers, and a run that wanders up and down defeats that.
 */
export function expandToNib(points: ReadonlyArray<Point>, size: number, shape: NibShape): Point[] {
  const across = clampToolSize(size);
  if (across === 1) return [...points];

  const offsets = nibOffsets(across, shape);
  const seen = new Set<string>();
  const out: Point[] = [];

  for (const point of points) {
    for (const offset of offsets) {
      const x = point.x + offset.x;
      const y = point.y + offset.y;
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, y });
    }
  }

  out.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  return out;
}

/**
 * The cells a straight stroke covers, nib and all.
 *
 * Shared by the gesture that paints a stroke and the preview that shows
 * one, so the two cannot drift apart.
 */
export function strokeCells(from: Point, to: Point, size: number, shape: NibShape): Point[] {
  return expandToNib(linePoints(from.x, from.y, to.x, to.y), size, shape);
}
