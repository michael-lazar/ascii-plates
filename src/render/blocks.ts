/**
 * The block elements, as geometry rather than as text.
 *
 * A block element is not a letter. It is a statement about which part of
 * the cell is filled, and the font's drawing of it is only an
 * approximation of that statement. Menlo's FULL BLOCK is one em tall, so
 * a wall of them on a line height of 1.2 comes out in stripes; and even
 * where the ink does cover the cell, two neighbours' antialiased edges
 * composited one after the other leave a quarter of the background
 * showing between them, which is the pale seam you see running through a
 * filled area once it is small enough for the seams to meet.
 *
 * So the renderer fills the rectangle the character names instead, on the
 * same snapped pixel grid the background runs use. Neighbours then share
 * an edge exactly, and a wall of FULL BLOCK is the solid wall it is meant
 * to be at every zoom.
 *
 * The shades -- U+2591 to U+2593 -- are deliberately absent. They are
 * textures rather than rectangles, and painting them as a flat tint would
 * throw away the dither that is the whole point of them. So are the
 * box-drawing rules: they tile too, but along their own joins rather than
 * along the cell edge, and a table of rectangles is not what describes
 * them.
 */

/** A rectangle within one cell, as fractions of the cell: x, y, w, h. */
export type CellRect = readonly [number, number, number, number];

const FULL: CellRect = [0, 0, 1, 1];
const UPPER_HALF: CellRect = [0, 0, 1, 1 / 2];
const LOWER_HALF: CellRect = [0, 1 / 2, 1, 1 / 2];
const LEFT_HALF: CellRect = [0, 0, 1 / 2, 1];
const RIGHT_HALF: CellRect = [1 / 2, 0, 1 / 2, 1];
const UPPER_LEFT: CellRect = [0, 0, 1 / 2, 1 / 2];
const UPPER_RIGHT: CellRect = [1 / 2, 0, 1 / 2, 1 / 2];
const LOWER_LEFT: CellRect = [0, 1 / 2, 1 / 2, 1 / 2];
const LOWER_RIGHT: CellRect = [1 / 2, 1 / 2, 1 / 2, 1 / 2];

const RECTS = new Map<string, readonly CellRect[]>([
  ["▀", [UPPER_HALF]], // ▀ upper half
  ["█", [FULL]], // █ full
  ["▐", [RIGHT_HALF]], // ▐ right half
  ["▔", [[0, 0, 1, 1 / 8]]], // ▔ upper one eighth
  ["▕", [[7 / 8, 0, 1 / 8, 1]]], // ▕ right one eighth
  ["▖", [LOWER_LEFT]], // ▖
  ["▗", [LOWER_RIGHT]], // ▗
  ["▘", [UPPER_LEFT]], // ▘
  ["▙", [LEFT_HALF, LOWER_RIGHT]], // ▙
  ["▚", [UPPER_LEFT, LOWER_RIGHT]], // ▚
  ["▛", [UPPER_HALF, LOWER_LEFT]], // ▛
  ["▜", [UPPER_HALF, LOWER_RIGHT]], // ▜
  ["▝", [UPPER_RIGHT]], // ▝
  ["▞", [UPPER_RIGHT, LOWER_LEFT]], // ▞
  ["▟", [LOWER_HALF, UPPER_RIGHT]], // ▟
]);

// U+2581..U+2587 grow upwards from the floor an eighth at a time, and
// U+2589..U+258F shrink in from the left edge the same way. Written out
// as a loop rather than fifteen more table rows, since the pattern is the
// whole of what the block says.
for (let eighths = 1; eighths <= 7; eighths++) {
  const part = eighths / 8;
  RECTS.set(String.fromCodePoint(0x2580 + eighths), [[0, 1 - part, 1, part]]);
  RECTS.set(String.fromCodePoint(0x2590 - eighths), [[0, 0, part, 1]]);
}

/**
 * The rectangles a character stands for, or null for one that is not a
 * block element.
 */
export function blockRects(char: string): readonly CellRect[] | null {
  return RECTS.get(char) ?? null;
}

/**
 * Whether the app fills those rectangles itself, or leaves the block
 * elements to the font like any other character.
 *
 * Off for now. Filled as geometry a block takes the whole cell, which is
 * the font size times the line height, while the shades beside it are the
 * font's own glyph and about an em tall: on any line height above 1 a
 * full block stood taller than the ramp it ends. Left to the font, the
 * blocks and the shades are the same height again, and a line height of
 * 1 is what closes them up. That brings back what the geometry was for --
 * stripes through a wall of blocks on a taller line, and a pale seam
 * between neighbours -- while the better answer is worked out, which is
 * why the table and the drawing are both still here.
 */
let asGeometry = false;

export function setBlocksAsGeometry(on: boolean): void {
  asGeometry = on;
}

/**
 * The rectangles the app fills for a character in place of the font's
 * glyph, or null for one the font draws.
 */
export function drawnBlockRects(char: string): readonly CellRect[] | null {
  return asGeometry ? blockRects(char) : null;
}
