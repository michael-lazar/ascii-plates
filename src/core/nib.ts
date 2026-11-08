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
 */

import type { Rect } from "@/core/border";
import { linePoints } from "@/core/selection";

export const MIN_TOOL_SIZE = 1;
export const MAX_TOOL_SIZE = 16;

/**
 * The sizes a nib is offered at.
 *
 * Not a sample of the range: it is the range. A wider nib is not a heavier
 * line here -- a cell holds one character, so widening it writes the same
 * character into more cells, which is a different job and a rarer one than
 * the thing a paint program's sixteen brush sizes are for. Nearly all of
 * the work this app is for is done at 1, and what is left is served by a
 * ladder short enough to be read at a glance.
 *
 * `clampToolSize` still guards the whole 1..16 range, so a size from
 * anywhere else -- an old session, a test -- is a legal nib rather than an
 * error. It simply has no button.
 */
export const TOOL_SIZES: readonly number[] = [1, 2, 3, 5, 8];

/**
 * The shapes a nib is offered in.
 *
 * Three, because three is as many silhouettes as a block of cells can hold
 * and still be told apart at the sizes this app is worked at. The square is
 * the block itself, and the nib every stroke was drawn with until now. The
 * round one is the stencil the ellipse tool fills, so a dab is a disc of
 * exactly the size that tool would have drawn. The cross is the thinnest
 * nib that still reaches all four ways: the pointer's own row and column,
 * and nothing else.
 *
 * At the bottom of the ladder they collapse into each other, which is a
 * fact about the grid rather than a gap in the set: at one and two cells
 * all three are the block, and the round nib is still the block at three,
 * because a circle through the centres of a three-cell grid misses no
 * cell. Only the cross has corners to drop that early. The size buttons
 * say so plainly, by drawing the same mark wherever the nib is the same.
 */
export type NibShape = "square" | "round" | "cross";

export const NIB_SHAPES: readonly NibShape[] = ["square", "round", "cross"];

/** A shape from anywhere else -- an old session, a test -- made legal. */
export function clampNibShape(shape: string): NibShape {
  return NIB_SHAPES.includes(shape as NibShape) ? (shape as NibShape) : "square";
}

/**
 * The next size up or down the ladder, which is what the bracket keys walk.
 *
 * Only the sign of `direction` is read: the rungs are not evenly spaced,
 * so a step is one rung rather than a distance. A size that is not on the
 * ladder steps to the nearest rung the asked-for way, which means the keys
 * always move and never land behind where they started.
 */
export function stepToolSize(size: number, direction: number): number {
  const current = clampToolSize(size);
  if (direction === 0) return current;

  if (direction < 0) {
    const below = TOOL_SIZES.filter((rung) => rung < current);
    return below.at(-1) ?? TOOL_SIZES[0] ?? current;
  }
  const above = TOOL_SIZES.find((rung) => rung > current);
  return above ?? TOOL_SIZES.at(-1) ?? current;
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
