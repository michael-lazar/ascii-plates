/**
 * The nib a tool draws with: a shape and a size, and the cells they cover.
 *
 * What is chosen is the pair the bar shows -- square, cross or circle, and
 * a size from 1 to 16 -- and the cells are worked out from it whenever a
 * nib meets the plate. The cells depend on the glyph as well as the nib,
 * because a double-width glyph needs two columns for every one a narrow
 * glyph does, so nothing stores them.
 *
 * The cells are counted in glyph slots rather than columns: one column per
 * slot for a narrow glyph, two for a wide one. The shape is cut from a grid
 * of slots and each covered slot is one glyph, so an emoji nib is a pattern
 * of whole emoji rather than a block of columns with half of them skipped.
 *
 * It used to be a ladder of five whole nibs, each a width, a height and a
 * shape picked by eye, with a second table of wider blocks for emoji. That
 * kept the bar short, but a nib between two rungs could not be had, and
 * every new size wanted its own pair of blocks judging. A rule for each
 * width of glyph does the judging instead.
 */

import type { Rect } from "@/core/border";
import { linePoints } from "@/core/selection";

export const MIN_NIB_SIZE = 1;
export const MAX_NIB_SIZE = 16;

/**
 * The shapes a nib can be cut to.
 *
 * Three, because three is as many silhouettes as a block of cells can hold
 * and still be told apart at the sizes this app is worked at. The square is
 * the block itself. The circle is the stencil the ellipse tool fills, so a
 * dab is a disc of exactly the size that tool would have drawn. The cross
 * is the thinnest nib that still reaches all four ways: one glyph thick,
 * through the middle row and column, at every size.
 *
 * At small sizes they collapse into each other, which is a fact about the
 * grid rather than a gap in the set: size 2 is a single row for all three,
 * and an emoji circle three across is still the square.
 */
export type NibShape = "square" | "cross" | "circle";

export const NIB_SHAPES: readonly NibShape[] = ["square", "cross", "circle"];

/** A shape from anywhere else -- an old session, a test -- made legal. */
export function clampNibShape(shape: string): NibShape {
  return NIB_SHAPES.includes(shape as NibShape) ? (shape as NibShape) : "square";
}

export interface Nib {
  shape: NibShape;
  /** From 1 to 16. What it comes to in cells is `nibSlots`' business. */
  size: number;
}

/** The nib every tool wrote with before there were any others. */
export const SINGLE_CELL: Nib = { shape: "square", size: 1 };

/** A nib from anywhere else -- an old session, a test -- made legal. */
export function clampNib(nib: Nib): Nib {
  return { shape: clampNibShape(nib.shape), size: clampNibSize(nib.size) };
}

export function clampNibSize(size: number): number {
  if (!Number.isFinite(size)) return MIN_NIB_SIZE;
  return Math.max(MIN_NIB_SIZE, Math.min(MAX_NIB_SIZE, Math.round(size)));
}

interface Point {
  x: number;
  y: number;
}

/**
 * How many glyphs across and down a nib's block is.
 *
 * Narrow glyphs: 2N-1 across, and the rows the nearest odd count to half
 * that, so 1x1, 3x1, 5x3, 7x3, 9x5. A cell is taken to be half as wide as
 * it is tall -- near enough for every monospace font, and fixed so that a
 * size is the same cells in all of them -- which makes each of these about
 * as wide on screen as it is tall. The width leads because columns are
 * the finer step: led by the rows, every size would add four columns.
 *
 * Wide glyphs are about square, so the square and the circle are simply N
 * glyphs by N: 1x1, 2x2, 3x3. The cross cannot be, because an even block
 * has no middle row or column to be one glyph thick along, so it takes
 * the narrow rows and alternates which way it grows -- 1x1, 3x1, 3x3,
 * 5x3, 5x5 -- odd both ways at every size.
 *
 * Every narrow block is odd both ways, and so centred on the pointer.
 */
export function nibSlots(nib: Nib, span: 1 | 2 = 1): { across: number; down: number } {
  const { shape, size } = clampNib(nib);
  const down = 2 * Math.ceil(size / 2) - 1;
  if (span === 1) return { across: 2 * size - 1, down };
  if (shape === "cross") return { across: 2 * Math.floor(size / 2) + 1, down };
  return { across: size, down: size };
}

/**
 * The block the nib is cut from, in slots, relative to the slot under the
 * pointer.
 *
 * An even count cannot sit centred on one slot, so it leans down and to
 * the right -- the direction a glyph grows from its own anchor. Only the
 * wide square and circle are ever even.
 */
export function nibRect(nib: Nib, span: 1 | 2 = 1): Rect {
  const { across, down } = nibSlots(nib, span);
  // Subtracted rather than negated: negating zero gives -0, which is a
  // strange thing for a rectangle to carry around.
  return {
    x: 0 - Math.floor((across - 1) / 2),
    y: 0 - Math.floor((down - 1) / 2),
    width: across,
    height: down,
  };
}

/**
 * How far the nib reaches from the cell it is centred on, in columns.
 *
 * The longer of its two sides, which is all its callers want: the one use
 * is growing a clip so a cell just off the plate still widens into the
 * cells on it, and a clip that is generous in the short direction costs
 * nothing.
 */
export function nibReach(nib: Nib, span: 1 | 2 = 1): number {
  const { across, down } = nibSlots(nib, span);
  return Math.max(across * span, down) - 1;
}

/**
 * Which cells a nib covers, as offsets from the pointer.
 *
 * One offset per covered slot, at the slot's first column: a glyph is
 * written at its anchor, and a wide one fills the column after it itself.
 * So the offsets of a wide nib are two columns apart, all on the lattice
 * the pointer is on, and a stroke that keeps to that lattice lays every
 * one of them.
 *
 * Row-major, so walking the offsets in order walks the footprint in order
 * too. Every shape keeps the pointer's own slot: a nib that does not mark
 * where it was put down is not a nib.
 *
 * The circle samples slot centres against the ellipse inscribed in the
 * block -- the rule `fillRow` in `shapes.ts` fills an ellipse by, which is
 * what makes a dab and a dragged-out circle of the same size the same
 * cells. It is written out again here rather than imported because the
 * dependency runs the other way: a shape widens its outline to the nib. A
 * test holds the two together, which is the part that could drift.
 */
export function nibOffsets(nib: Nib, span: 1 | 2 = 1): Point[] {
  const { shape } = clampNib(nib);
  const rect = nibRect(nib, span);
  const out: Point[] = [];
  for (let row = 0; row < rect.height; row++) {
    for (let column = 0; column < rect.width; column++) {
      if (!covers(shape, column, row, rect.width, rect.height)) continue;
      out.push({ x: (rect.x + column) * span, y: rect.y + row });
    }
  }
  return out;
}

function covers(
  shape: NibShape,
  column: number,
  row: number,
  width: number,
  height: number,
): boolean {
  switch (shape) {
    case "square":
      return true;
    case "cross":
      // Only ever asked of an odd block, which has the one middle.
      return column === Math.floor(width / 2) || row === Math.floor(height / 2);
    case "circle": {
      const rx = width / 2;
      const ry = height / 2;
      const dx = (column + 0.5 - rx) / rx;
      const dy = (row + 0.5 - ry) / ry;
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
export function expandToNib(points: ReadonlyArray<Point>, nib: Nib, span: 1 | 2 = 1): Point[] {
  if (clampNib(nib).size === 1) return [...points];

  const offsets = nibOffsets(nib, span);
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
export function strokeCells(from: Point, to: Point, nib: Nib, span: 1 | 2 = 1): Point[] {
  return expandToNib(linePoints(from.x, from.y, to.x, to.y), nib, span);
}

/**
 * The cells of a stair: `run` cells along each row, then a row down,
 * from `from` to `to`, which is the last cell of the last run.
 *
 * A line between the two ends would not do: its runs come out uneven,
 * three along one row and two along the next, and the point of a stair
 * is that every step is the same.
 */
export function stairPoints(from: Point, to: Point, run: number): Point[] {
  const sx = to.x < from.x ? -1 : 1;
  const sy = to.y < from.y ? -1 : 1;
  const rows = Math.abs(to.y - from.y) + 1;
  const points: Point[] = [];
  for (let row = 0; row < rows; row++) {
    for (let step = 0; step < run; step++) {
      points.push({ x: from.x + sx * (row * run + step), y: from.y + sy * row });
    }
  }
  return points;
}

/** The cells a line drag writes: a stair when it is snapped to one, a line otherwise. */
export function lineCells(
  from: Point,
  to: Point,
  run: number | undefined,
  nib: Nib,
  span: 1 | 2 = 1,
): Point[] {
  if (run === undefined) return strokeCells(from, to, nib, span);
  return expandToNib(stairPoints(from, to, run), nib, span);
}
