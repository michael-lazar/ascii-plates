/**
 * The nib a tool draws with: a block of cells, and which of them it covers.
 *
 * A nib is so many cells across and so many down, centred on the cell under
 * the pointer. Counted in cells rather than in pixels, because a nib is a
 * footprint rather than a drawn shape, and "three cells across" is the thing
 * being chosen. The single cell every tool used to write is a nib one by
 * one, and it stays exactly that -- the run is handed back untouched, in
 * the order it came.
 *
 * Width and height are separate because a cell is about half as wide as it
 * is tall, so a block that is square in cells is an upright rectangle on
 * screen. Most of the time that is what is wanted and the two counts are
 * equal; for the largest nib, which is there to lay down a wash, what is
 * wanted is an area that looks square, and that takes twice as many columns
 * as rows.
 *
 * A shape then says which cells of that block the nib actually covers. The
 * square was the only answer while a nib meant a thicker line, and a
 * thicker line has no corners to lose. It stopped being the only answer
 * when the nib started laying down background colour: a wash is an area,
 * and an area made of squares has a staircase along every edge that no
 * amount of care with the stroke will smooth.
 *
 * All three are orthogonal here and none of them is offered that way:
 * `NIBS` is a short list of whole nibs, because the product of the three is
 * mostly combinations nobody wants.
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
  /** Cells across. */
  width: number;
  /** Cells down. */
  height: number;
  shape: NibShape;
}

/** The nib every tool wrote with before there were any others. */
export const SINGLE_CELL: Nib = { width: 1, height: 1, shape: "square" };

/** A nib from anywhere else -- an old session, a test -- made legal. */
export function clampNib(nib: Nib): Nib {
  return {
    width: clampToolSize(nib.width),
    height: clampToolSize(nib.height),
    shape: clampNibShape(nib.shape),
  };
}

/** Whether two nibs are the same nib. */
export function sameNib(a: Nib, b: Nib): boolean {
  return a.width === b.width && a.height === b.height && a.shape === b.shape;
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
 * So the ladder is a short list of whole nibs instead. One rung per width,
 * each in the shape that width is actually good for: the block at 1 and 2,
 * where there is nothing else it could be; the cross at 3, which is the
 * one thing three cells can be that a block is not; the disc, big enough
 * for the rounding to show; and the block again, for a wash.
 *
 * The last two are wider than they are deep, because they are the two
 * that cover enough ground to look like a shape, and on a grid of
 * half-width cells a shape that looks square or round on screen has about
 * twice as many columns as rows. The disc is seven by four: five by five,
 * which it was, drew a tall ellipse. The wash is six by four, about as
 * much ground as the disc but every cell of its block, so it is still the
 * one for covering an area. The first three are square in cells, which at
 * these sizes is near enough -- a three-cell nib is a mark, not an area,
 * and nobody reads its proportion.
 *
 * So the rungs are not in order of width: the disc is a column wider than
 * the wash. The ladder is in order of what each is for, from a mark to a
 * wash, and that is the order the buttons and the bracket keys walk.
 *
 * It stops being a grid, and the model behind it does not care: any shape
 * at any width and height from 1 to 16 is still a legal nib, which is what
 * lets an old session or a test hold one that has no button. The bar
 * simply does not offer it.
 */
export const NIBS: readonly Nib[] = [
  { width: 1, height: 1, shape: "square" },
  { width: 2, height: 2, shape: "square" },
  { width: 3, height: 3, shape: "cross" },
  { width: 7, height: 4, shape: "round" },
  { width: 6, height: 4, shape: "square" },
];

/**
 * The nibs that are a different block when the glyph is double-width.
 *
 * A nib is a count of cells, and a cell is not what an emoji occupies: it
 * takes two columns, and only every second column of the block can start
 * one. So a nib measured for narrow glyphs lays down half as many wide
 * ones. The blocks come out thin, and the shapes lose themselves: the
 * cross's arms are one column each side of the middle, which is never on
 * the lattice, so it was a bar three emoji tall; and the disc's rounded
 * rows trimmed to the same two emoji as its full ones, so it was a block.
 *
 * So every rung but the single cell is given a wider block to be cut
 * from. The two blocks are sized so the area they cover reads the same as
 * it does with narrow glyphs. The cross is six across, which makes its
 * upright two columns -- one emoji -- with an emoji to each side of it, a
 * plus of five. The disc is eight by five, rows of two, four, four, four
 * and two emoji: round, and still smaller than the wash. One cell is one
 * glyph wherever it starts, and keeps its block.
 *
 * Listed as pairs rather than derived, because the sizes are judged by eye
 * and no arithmetic on the narrow block produces both of them.
 */
const WIDE_NIBS: ReadonlyArray<readonly [Nib, Nib]> = [
  [
    { width: 2, height: 2, shape: "square" },
    { width: 4, height: 2, shape: "square" },
  ],
  [
    { width: 3, height: 3, shape: "cross" },
    { width: 6, height: 3, shape: "cross" },
  ],
  [
    { width: 7, height: 4, shape: "round" },
    { width: 8, height: 5, shape: "round" },
  ],
  [
    { width: 6, height: 4, shape: "square" },
    { width: 8, height: 5, shape: "square" },
  ],
];

/**
 * The block a nib is actually cut from, given how wide the glyph is.
 *
 * The nib on the state is always the narrow form, because that is the
 * button: the rung does not change for the brush being loaded with an
 * emoji, only the block it reaches across does. Everything that measures a
 * nib against the plate -- the stroke, the shape, the cursor's outline --
 * asks this first, so none of them can disagree about how far it reaches.
 */
export function nibFor(nib: Nib, span: number): Nib {
  const base = clampNib(nib);
  if (span < 2) return base;
  return WIDE_NIBS.find(([narrow]) => sameNib(narrow, base))?.[1] ?? base;
}

/**
 * The next nib up or down the ladder, which is what the bracket keys walk.
 *
 * Only the sign of `direction` is read: the rungs are not evenly spaced,
 * so a step is one rung rather than a distance. A nib that is not on the
 * ladder at all steps to the nearest rung the asked-for way, by width,
 * which means the keys always move and never land behind where they
 * started.
 */
export function stepNib(nib: Nib, direction: number): Nib {
  const current = clampNib(nib);
  const here = NIBS.findIndex((rung) => sameNib(rung, current));
  const first = NIBS[0]!;
  const last = NIBS.at(-1)!;

  if (direction === 0) return here < 0 ? current : NIBS[here]!;

  if (here < 0) {
    // Off the ladder: the nearest rung the asked-for way, so the step is
    // never a move backwards.
    if (direction < 0) return NIBS.filter((rung) => rung.width < current.width).at(-1) ?? first;
    return NIBS.find((rung) => rung.width > current.width) ?? last;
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
 * Every shape is cut from this same block, so this is what a nib reaches
 * across whichever one is chosen, and the round and cross nibs are the
 * cells of it they keep rather than boxes of their own.
 *
 * An even count cannot sit centred on one cell, so it leans down and to
 * the right -- the direction a glyph grows from its own anchor.
 */
export function nibRect(nib: Nib): Rect {
  const { width, height } = clampNib(nib);
  // Subtracted rather than negated: negating zero gives -0, which is a
  // strange thing for a rectangle to carry around.
  return {
    x: 0 - Math.floor((width - 1) / 2),
    y: 0 - Math.floor((height - 1) / 2),
    width,
    height,
  };
}

/**
 * How far the nib reaches from the cell it is centred on.
 *
 * The longer of its two sides, which is all its callers want: the one use
 * is growing a clip so a cell just off the plate still widens into the
 * cells on it, and a clip that is generous in the short direction costs
 * nothing.
 */
export function nibReach(nib: Nib): number {
  const { width, height } = clampNib(nib);
  return Math.max(width, height) - 1;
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
 * The cross is the pointer's row and column. An even count has no single
 * middle, so both middle lines count and that arm comes out two cells
 * thick -- the lean `nibRect` already makes, made on both axes.
 */
export function nibOffsets(nib: Nib): Point[] {
  const { width, height, shape } = clampNib(nib);
  const rect = nibRect(nib);
  const out: Point[] = [];

  // The two middle indices on each axis, which are the same index when
  // there is only one of them.
  const columns = { lo: Math.floor((width - 1) / 2), hi: Math.ceil((width - 1) / 2) };
  const rows = { lo: Math.floor((height - 1) / 2), hi: Math.ceil((height - 1) / 2) };

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if (!covers(shape, column, row, width, height, columns, rows)) continue;
      out.push({ x: rect.x + column, y: rect.y + row });
    }
  }
  return out;
}

interface Middle {
  lo: number;
  hi: number;
}

function covers(
  shape: NibShape,
  column: number,
  row: number,
  width: number,
  height: number,
  columns: Middle,
  rows: Middle,
): boolean {
  switch (shape) {
    case "square":
      return true;
    case "cross":
      return (column >= columns.lo && column <= columns.hi) || (row >= rows.lo && row <= rows.hi);
    case "round": {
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
export function expandToNib(points: ReadonlyArray<Point>, nib: Nib): Point[] {
  const { width, height } = clampNib(nib);
  if (width === 1 && height === 1) return [...points];

  const offsets = nibOffsets(nib);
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
export function strokeCells(from: Point, to: Point, nib: Nib): Point[] {
  return expandToNib(linePoints(from.x, from.y, to.x, to.y), nib);
}
