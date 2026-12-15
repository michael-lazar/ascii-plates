/**
 * A fixed-size grid of text cells.
 *
 * Every cell holds at most one grapheme, one foreground and one background,
 * and the grapheme may carry any of six attributes.
 * A double-width grapheme occupies two cells: the anchor carries the
 * grapheme, and the cell to its right carries WIDE_CONT. The two are always
 * written and cleared together, so the grid can never hold a half-glyph.
 */

import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef } from "@/core/colors";
import { graphemeWidth } from "@/core/unicode";

/** No grapheme on this layer at this cell. */
export const EMPTY = "";

/** Right half of a double-width grapheme anchored one cell to the left. */
export const WIDE_CONT = "\u0000";

/**
 * Bold, italic, underline, strikethrough, blink and reverse, as bits.
 *
 * The six a terminal has an SGR attribute for, so a plate that uses them
 * still flattens to something a terminal could print. An attribute
 * belongs to the grapheme: it composites with it, merges with it and is
 * cleared with it, and on a cell with no grapheme it means nothing.
 */
export type CellAttrs = number;

export const ATTR_NONE: CellAttrs = 0;
export const ATTR_BOLD: CellAttrs = 1;
export const ATTR_ITALIC: CellAttrs = 2;
export const ATTR_UNDERLINE: CellAttrs = 4;
export const ATTR_STRIKE: CellAttrs = 8;
/** Shown on one half of the shared blink clock and gone on the other. */
export const ATTR_BLINK: CellAttrs = 16;
/** Drawn with its two colours exchanged: the ink fills the cell, and the glyph is cut from it. */
export const ATTR_REVERSE: CellAttrs = 32;

/** Every bit a style may carry; anything outside it is not a style. */
export const ATTR_MASK: CellAttrs = 63;

/** The attributes that still draw something on a space: a line through or under it, or its ink filling the cell. */
export const ATTRS_MARKING_A_SPACE: CellAttrs = ATTR_UNDERLINE | ATTR_STRIKE | ATTR_REVERSE;

/**
 * A glyph with nothing to see in it: none at all, or a space that draws
 * no line and fills nothing. The Text tool keeps its spaces as characters
 * so an underlined run stays unbroken, but a plain one is only a gap.
 */
export function isBlankGlyph(char: string, attrs: CellAttrs): boolean {
  if (char === EMPTY) return true;
  return char === " " && (attrs & ATTRS_MARKING_A_SPACE) === 0;
}

/**
 * Whether this cell's grapheme hides the one beneath it on a lower layer.
 *
 * Any grapheme does but a space that shows nothing: no line, no reversed
 * ink and no background of its own. Such a space is a gap, and a gap is
 * a hole, so typed text lets the picture under it show between its words
 * just as pasted text does. A space with a background still covers what
 * is under it, so a label keeps its words on a clean ground.
 */
export function coversGlyph(char: string, attrs: CellAttrs, bg: ColorRef): boolean {
  if (char === EMPTY) return false;
  return !isBlankGlyph(char, attrs) || bg !== COLOR_INHERIT;
}

export interface Cell {
  readonly char: string;
  readonly fg: ColorRef;
  readonly bg: ColorRef;
  /**
   * Left out for a plain cell, which is most of them -- so a plain cell is
   * still written, and compared, as the three channels it always was.
   */
  readonly attrs?: CellAttrs;
}

export function attrsOf(cell: Cell): CellAttrs {
  return cell.attrs ?? ATTR_NONE;
}

export interface Grid {
  width: number;
  height: number;
  /** Row-major, length width*height. */
  chars: string[];
  /** Wide enough for a direct colour, which is 25 bits. */
  fg: Int32Array;
  bg: Int32Array;
  attrs: Uint8Array;
  /**
   * Row-major, 1 where a block lifted or copied with a lasso has no cell at
   * all, because the lasso left that cell of its bounding box out.
   *
   * A hole is not a blank. A blank the lasso took in is part of the block
   * and lands, clearing what it covers when the paste mode is Over; a hole
   * lands nowhere in any mode, so moving a lasso's shape does not cut its
   * bounding box out of whatever it is set down on. Left out on a layer's
   * grid and on any block that is the whole of its rectangle. Every cell
   * that is a hole is also blank, so anything that does not know about
   * holes, such as copying out as text, reads it as the gap it looks like.
   */
  holes?: Uint8Array;
}

/** Whether a block has no cell at (x, y), as the outside of a lasso has none. */
export function isHole(grid: Grid, x: number, y: number): boolean {
  return grid.holes !== undefined && grid.holes[cellIndex(grid, x, y)] !== 0;
}

export const TRANSPARENT_CELL: Cell = { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT };

export function isWideCont(char: string): boolean {
  return char === WIDE_CONT;
}

/** Columns a grapheme occupies in the grid; empty and continuation cells are 1. */
export function cellWidth(char: string): 1 | 2 {
  if (char === EMPTY || char === WIDE_CONT) return 1;
  return graphemeWidth(char);
}

export function createGrid(width: number, height: number): Grid {
  const size = width * height;
  return {
    width,
    height,
    chars: new Array<string>(size).fill(EMPTY),
    fg: new Int32Array(size).fill(COLOR_INHERIT),
    bg: new Int32Array(size).fill(COLOR_INHERIT),
    attrs: new Uint8Array(size),
  };
}

export function cloneGrid(grid: Grid): Grid {
  const copy: Grid = {
    width: grid.width,
    height: grid.height,
    chars: grid.chars.slice(),
    fg: grid.fg.slice(),
    bg: grid.bg.slice(),
    attrs: grid.attrs.slice(),
  };
  if (grid.holes) copy.holes = grid.holes.slice();
  return copy;
}

/**
 * The grid as a copy in plain text shows it: the same characters, each in
 * the default foreground, with no attributes. Every background is the
 * paper's where the Background is shown, and transparent where it is
 * hidden, so the checker shows through as it does under the art.
 */
export function plainGrid(grid: Grid, paper: boolean): Grid {
  const size = grid.width * grid.height;
  return {
    width: grid.width,
    height: grid.height,
    chars: grid.chars.slice(),
    fg: new Int32Array(size).fill(COLOR_DEFAULT),
    bg: new Int32Array(size).fill(paper ? COLOR_DEFAULT : COLOR_INHERIT),
    attrs: new Uint8Array(size),
  };
}

/** Whether any cell carries this style. A style is only ever kept with a grapheme. */
export function gridHasAttr(grid: Grid, bit: CellAttrs): boolean {
  return grid.attrs.some((attrs) => (attrs & bit) !== 0);
}

export function inBounds(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height;
}

export function cellIndex(grid: Grid, x: number, y: number): number {
  return y * grid.width + x;
}

export function getCell(grid: Grid, x: number, y: number): Cell {
  if (!inBounds(grid, x, y)) return TRANSPARENT_CELL;
  const i = cellIndex(grid, x, y);
  const attrs = grid.attrs[i]!;
  const cell = { char: grid.chars[i]!, fg: grid.fg[i]!, bg: grid.bg[i]! };
  return attrs === ATTR_NONE ? cell : { ...cell, attrs };
}

/** Raw write of one cell with no double-width bookkeeping. */
function writeRaw(
  grid: Grid,
  i: number,
  char: string,
  fg: ColorRef,
  bg: ColorRef,
  style: CellAttrs,
): void {
  grid.chars[i] = char;
  grid.fg[i] = fg;
  grid.bg[i] = bg;
  grid.attrs[i] = style;
}

function blank(grid: Grid, i: number): void {
  writeRaw(grid, i, EMPTY, COLOR_INHERIT, COLOR_INHERIT, ATTR_NONE);
}

/** Clear only a wide grapheme's *other* half if (x, y) is part of one. */
function clearOverlap(grid: Grid, x: number, y: number): void {
  const i = cellIndex(grid, x, y);
  const char = grid.chars[i]!;
  if (char === WIDE_CONT) {
    if (x > 0) blank(grid, i - 1);
  } else if (cellWidth(char) === 2 && x + 1 < grid.width) {
    blank(grid, i + 1);
  }
}

/**
 * Erase the grapheme covering (x, y), including its other half.
 * The vacated cells reset to fully transparent.
 */
export function clearCell(grid: Grid, x: number, y: number): void {
  if (!inBounds(grid, x, y)) return;
  clearOverlap(grid, x, y);
  blank(grid, cellIndex(grid, x, y));
}

/**
 * Write a grapheme at (x, y), detaching any wide neighbours it overlaps.
 *
 * Returns false without touching the grid when the write does not fit --
 * a double-width grapheme in the last column, or an out-of-bounds origin.
 */
export function setCell(grid: Grid, x: number, y: number, cell: Cell): boolean {
  if (!inBounds(grid, x, y)) return false;

  const char = cell.char === WIDE_CONT ? EMPTY : cell.char;
  const width = cellWidth(char);
  if (x + width > grid.width) return false;

  for (let dx = 0; dx < width; dx++) clearOverlap(grid, x + dx, y);

  // An attribute without a grapheme has nothing to apply to, so it is not kept.
  const style = char === EMPTY ? ATTR_NONE : attrsOf(cell) & ATTR_MASK;
  const i = cellIndex(grid, x, y);
  writeRaw(grid, i, char, cell.fg, cell.bg, style);
  if (width === 2) writeRaw(grid, i + 1, WIDE_CONT, cell.fg, cell.bg, style);
  return true;
}

/**
 * X of the anchor cell for the grapheme covering (x, y).
 * Clicking the right half of a wide glyph should address the whole glyph.
 */
export function anchorX(grid: Grid, x: number, y: number): number {
  if (!inBounds(grid, x, y)) return x;
  return grid.chars[cellIndex(grid, x, y)] === WIDE_CONT && x > 0 ? x - 1 : x;
}

/**
 * Extract a sub-rectangle as a new grid; out-of-range cells come back empty.
 *
 * A wide grapheme the rectangle cuts through, at either edge, comes back as
 * a blank: it belongs to the rectangle only when both halves are inside,
 * which is the rule the paint layer holds a selection to as well.
 */
export function copyRegion(
  grid: Grid,
  originX: number,
  originY: number,
  width: number,
  height: number,
): Grid {
  const out = createGrid(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = originX + x;
      const sy = originY + y;
      if (!inBounds(grid, sx, sy)) continue;
      const cell = getCell(grid, sx, sy);
      if (cell.char === WIDE_CONT) continue; // written by its anchor, or clipped away
      setCell(out, x, y, cell);
    }
  }
  return out;
}

/**
 * Copy into a new grid of a different size, anchored at the top-left.
 * Wide graphemes clipped by the new right edge are dropped whole.
 */
export function resizeGrid(grid: Grid, width: number, height: number): Grid {
  return copyRegion(grid, 0, 0, width, height);
}

export function forEachCell(grid: Grid, fn: (x: number, y: number, cell: Cell) => void): void {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      fn(x, y, getCell(grid, x, y));
    }
  }
}

export function gridsEqual(a: Grid, b: Grid): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.chars.length; i++) {
    if (a.chars[i] !== b.chars[i] || a.fg[i] !== b.fg[i] || a.bg[i] !== b.bg[i]) return false;
    if (a.attrs[i] !== b.attrs[i]) return false;
  }
  return true;
}
