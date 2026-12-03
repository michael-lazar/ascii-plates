/**
 * The block elements and the shades, as geometry rather than as text,
 * and the mosaics of Symbols for Legacy Computing made of the same
 * rectangles: the sextants, the octants and the eighths.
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
 * A cell is not a whole number of those dots wide, and its edges stay on
 * device pixels rather than going to the dots (see `snapSpan` in the
 * renderer), so a dot that straddles a cell edge is cut there, and
 * finished by the cell beside it where that is a shade too.
 *
 * The box-drawing rules are not here: they tile too, but along their own
 * joins rather than along the cell edge, and a table of rectangles is not
 * what describes them (see `boxes.ts`).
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
 * The rectangles of a mosaic: a grid two cells across and `rows` down,
 * numbered along each row from the top left, as the sextants' and the
 * octants' names number them. A row with both halves lit is one
 * rectangle.
 */
function mosaic(pattern: number, rows: number): CellRect[] {
  const out: CellRect[] = [];
  for (let row = 0; row < rows; row++) {
    const left = pattern & (1 << (row * 2));
    const right = pattern & (1 << (row * 2 + 1));
    const y = row / rows;
    if (left && right) out.push([0, y, 1, 1 / rows]);
    else if (left) out.push([0, y, 1 / 2, 1 / rows]);
    else if (right) out.push([1 / 2, y, 1 / 2, 1 / rows]);
  }
  return out;
}

// U+1FB00..U+1FB3B: the sextants, every pattern of a two by three grid in
// order, less the four that were already characters (blank, full block
// and the left and right halves).
{
  let code = 0x1fb00;
  for (let pattern = 1; pattern < 63; pattern++) {
    if (pattern === 0b010101 || pattern === 0b101010) continue;
    RECTS.set(String.fromCodePoint(code++), mosaic(pattern, 3));
  }
}

// U+1CD00..U+1CDE5: the octants, a two by four grid the same way, less
// the 26 patterns that are characters elsewhere: the blocks above, the
// upper quarter (U+1FB82) and the corners and edges of Symbols for
// Legacy Computing Supplement.
{
  const elsewhere = new Set([
    0, 1, 2, 3, 5, 10, 15, 20, 40, 63, 64, 80, 85, 90, 95, 128, 160, 165, 170, 175, 192, 240, 245,
    250, 252, 255,
  ]);
  let code = 0x1cd00;
  for (let pattern = 0; pattern < 256; pattern++) {
    if (elsewhere.has(pattern)) continue;
    RECTS.set(String.fromCodePoint(code++), mosaic(pattern, 4));
  }
}

// U+1FB70..U+1FB7B: an eighth of the cell, a column or a row, at each of
// the six places between the edges that U+2581..U+258F leave out.
for (let place = 1; place <= 6; place++) {
  const at = place / 8;
  RECTS.set(String.fromCodePoint(0x1fb6f + place), [[at, 0, 1 / 8, 1]]);
  RECTS.set(String.fromCodePoint(0x1fb75 + place), [[0, at, 1, 1 / 8]]);
}

const LEFT_EIGHTH: CellRect = [0, 0, 1 / 8, 1];
const RIGHT_EIGHTH: CellRect = [7 / 8, 0, 1 / 8, 1];
const UPPER_EIGHTH: CellRect = [0, 0, 1, 1 / 8];
const LOWER_EIGHTH: CellRect = [0, 7 / 8, 1, 1 / 8];
RECTS.set("🭼", [LEFT_EIGHTH, LOWER_EIGHTH]);
RECTS.set("🭽", [LEFT_EIGHTH, UPPER_EIGHTH]);
RECTS.set("🭾", [RIGHT_EIGHTH, UPPER_EIGHTH]);
RECTS.set("🭿", [RIGHT_EIGHTH, LOWER_EIGHTH]);
RECTS.set("🮀", [UPPER_EIGHTH, LOWER_EIGHTH]);
// The first, third, fifth and eighth eighths down.
RECTS.set("🮁", [UPPER_EIGHTH, [0, 2 / 8, 1, 1 / 8], [0, 4 / 8, 1, 1 / 8], LOWER_EIGHTH]);

// U+1FB82..U+1FB8B: the upper and right blocks the eighths above leave
// out, a quarter to seven eighths.
[2, 3, 5, 6, 7].forEach((eighths, i) => {
  const part = eighths / 8;
  RECTS.set(String.fromCodePoint(0x1fb82 + i), [[0, 0, 1, part]]);
  RECTS.set(String.fromCodePoint(0x1fb87 + i), [[1 - part, 0, part, 1]]);
});

/**
 * The rectangles a character stands for, or null for one that is not a
 * block element or a mosaic.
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
 * Whether a character is a block element, a mosaic or a shade. The rest
 * of what the app draws itself is in `drawn.ts`.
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
