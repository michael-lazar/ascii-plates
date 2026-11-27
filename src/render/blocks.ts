/**
 * The block elements and the shades, as geometry rather than as text.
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
 * So where a document asks for it, the renderer fills the rectangle the
 * character names instead. Neighbours then share an edge exactly, and a
 * wall of FULL BLOCK is the solid wall it is meant to be at every zoom.
 *
 * The shades -- U+2591 to U+2593 -- are textures, and a flat tint would
 * throw away the dither that is the whole point of them. They are drawn
 * as the dither a bitmap font holds: square dots, every one the same
 * whole number of device pixels, on one grid the whole document shares.
 * A cell is not a whole number of those dots wide, so the cell edges go
 * to the dot grid rather than the dots to the cell (see `snapSpan` in
 * the renderer), and no dot is ever cut or stretched.
 *
 * The box-drawing rules are not here: they tile too, but along their own
 * joins rather than along the cell edge, and a table of rectangles is not
 * what describes them.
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
 * A shade's dots: two rows of four, 1 where a dot is lit, repeated across
 * the document's dot grid from its corner.
 */
export type ShadeTile = readonly [readonly number[], readonly number[]];

/**
 * The patterns of the VGA text font: one dot in four, each row's set two
 * along from the last; a checkerboard; and the first one inverted. Lit
 * dots touch, so the three are exactly a quarter, a half and three
 * quarters ink.
 */
const SHADES = new Map<string, ShadeTile>([
  [
    "░",
    [
      [0, 0, 0, 1],
      [0, 1, 0, 0],
    ],
  ], // light
  [
    "▒",
    [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ],
  ], // medium
  [
    "▓",
    [
      [1, 1, 0, 1],
      [0, 1, 1, 1],
    ],
  ], // dark
]);

/** The dots a shade is drawn in, or null for a character that is not one. */
export function shadeTile(char: string): ShadeTile | null {
  return SHADES.get(char) ?? null;
}

/**
 * Whether a character is one the app can draw itself, a block element or
 * a shade. Whether it does is the document's choice (`FontSpec.blocks`).
 */
export function isBlockOrShade(char: string): boolean {
  return RECTS.has(char) || SHADES.has(char);
}

/** How many dots go across a cell, near enough: what a VGA cell has. */
const DOTS_ACROSS = 8;

/**
 * The side of one dot, in device pixels, for a cell that many wide.
 *
 * A whole number, which is what keeps every dot the same and its edges
 * sharp. So the count across a cell is only about eight: it drifts as the
 * zoom changes and comes back when the dot steps up a pixel.
 */
export function dotSize(cellWidth: number): number {
  return Math.max(1, Math.round(cellWidth / DOTS_ACROSS));
}
