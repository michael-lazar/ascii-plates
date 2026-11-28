/**
 * A grid as text, for something that reads rather than looks.
 *
 * The export writes a plate as a terminal would show it. This writes it
 * as a reader with no eyes needs it: every row and column numbered, the
 * edges ruled so trailing blanks can be counted, and the colours beside
 * the characters as a grid of the same shape. Counting columns along a
 * row of characters is exactly what a language model is bad at, and a
 * cell placed one column out is the commonest mistake it can make here.
 */

import type { Rect } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, isPaletteIndex } from "@/core/colors";
import { EMPTY, type Grid, WIDE_CONT } from "@/core/grid";

export interface ViewOptions {
  /** The part to show. The whole grid when left out. */
  rect?: Rect | undefined;
  /** Number the rows and columns and rule the edges. On unless turned off. */
  rulers?: boolean | undefined;
  /** Add the foreground and background as two more blocks. */
  colors?: boolean | undefined;
}

/** Stands in for half of a wide grapheme the view's edge cut through. */
const CUT_GLYPH = "▯";

/** The part of a grid a rectangle covers, or all of it. */
export function clipRect(grid: { width: number; height: number }, rect?: Rect): Rect {
  if (!rect) return { x: 0, y: 0, width: grid.width, height: grid.height };
  const x = Math.max(0, Math.min(grid.width, Math.floor(rect.x)));
  const y = Math.max(0, Math.min(grid.height, Math.floor(rect.y)));
  const right = Math.max(x, Math.min(grid.width, Math.floor(rect.x + rect.width)));
  const bottom = Math.max(y, Math.min(grid.height, Math.floor(rect.y + rect.height)));
  return { x, y, width: right - x, height: bottom - y };
}

/** One row of characters, exactly `rect.width` columns wide in a terminal. */
function charRow(grid: Grid, y: number, rect: Rect): string {
  let line = "";
  const end = rect.x + rect.width;
  for (let x = rect.x; x < end; x++) {
    const char = grid.chars[y * grid.width + x]!;
    if (char === WIDE_CONT) {
      // Its anchor wrote both columns, unless the anchor is outside.
      if (x === rect.x) line += CUT_GLYPH;
      continue;
    }
    const wide = x + 1 < grid.width && grid.chars[y * grid.width + x + 1] === WIDE_CONT;
    if (wide && x + 1 >= end) line += CUT_GLYPH;
    else line += char === EMPTY ? " " : char;
  }
  return line;
}

/**
 * One colour as one character: a palette slot as its hex digit, `.` for
 * the default colour, a blank for none, `+` for one of the 240 fixed
 * colours and `#` for a colour given outright.
 */
export function colorGlyph(color: ColorRef): string {
  if (color === COLOR_INHERIT) return " ";
  if (color === COLOR_DEFAULT) return ".";
  if (isPaletteIndex(color)) return color.toString(16);
  return color < 256 ? "+" : "#";
}

export const COLOR_LEGEND =
  "0-f palette slot, . default color, blank transparent, + fixed color 16-255, # direct color";

function colorRow(colors: Int32Array, grid: Grid, y: number, rect: Rect): string {
  let line = "";
  for (let x = rect.x; x < rect.x + rect.width; x++)
    line += colorGlyph(colors[y * grid.width + x]!);
  return line;
}

/** The two ruler lines over a block: the tens, then the ones. */
function columnRulers(rect: Rect, gutter: number): string[] {
  let tens = "";
  let ones = "";
  for (let x = rect.x; x < rect.x + rect.width; x++) {
    ones += String(x % 10);
    // Each multiple of ten is written out in full from its own column,
    // over whatever blanks follow it.
    if (x % 10 === 0 && tens.length <= x - rect.x) tens += String(x);
    else if (tens.length <= x - rect.x) tens += " ";
  }
  const pad = " ".repeat(gutter + 1);
  return [`${pad}${tens.trimEnd()}`, `${pad}${ones}`];
}

function block(rows: string[], rect: Rect, rulers: boolean): string[] {
  if (!rulers) return rows;
  const gutter = String(Math.max(0, rect.y + rect.height - 1)).length;
  const out = columnRulers(rect, gutter);
  rows.forEach((row, i) => {
    out.push(`${String(rect.y + i).padStart(gutter)}│${row}│`);
  });
  return out;
}

/**
 * A grid as text.
 *
 * With rulers, each row is `<row number>│<cells>│`, under two lines that
 * number the columns. A wide grapheme takes two columns, as it does in a
 * terminal, so the rulers stay true in a monospaced face.
 */
export function viewGrid(grid: Grid, options: ViewOptions = {}): string {
  const rect = clipRect(grid, options.rect);
  const rulers = options.rulers ?? true;
  const ys = Array.from({ length: rect.height }, (_, i) => rect.y + i);
  const parts = [
    block(
      ys.map((y) => charRow(grid, y, rect)),
      rect,
      rulers,
    ).join("\n"),
  ];
  if (options.colors) {
    parts.push(
      `foreground (${COLOR_LEGEND})\n${block(
        ys.map((y) => colorRow(grid.fg, grid, y, rect)),
        rect,
        rulers,
      ).join("\n")}`,
    );
    parts.push(
      `background\n${block(
        ys.map((y) => colorRow(grid.bg, grid, y, rect)),
        rect,
        rulers,
      ).join("\n")}`,
    );
  }
  return parts.join("\n\n");
}

/** One cell as the bridge sends it: character, foreground, background, attributes. */
export type CellTuple = [char: string | null, fg: number, bg: number, attrs: number];

/**
 * The cells of a rectangle, exactly: rows of `[char, fg, bg, attrs]`.
 * An empty cell's character is "", and the right half of a wide
 * grapheme's is null.
 */
export function cellRows(grid: Grid, rect?: Rect): CellTuple[][] {
  const area = clipRect(grid, rect);
  const rows: CellTuple[][] = [];
  for (let y = area.y; y < area.y + area.height; y++) {
    const row: CellTuple[] = [];
    for (let x = area.x; x < area.x + area.width; x++) {
      const i = y * grid.width + x;
      const char = grid.chars[i]!;
      row.push([char === WIDE_CONT ? null : char, grid.fg[i]!, grid.bg[i]!, grid.attrs[i]!]);
    }
    rows.push(row);
  }
  return rows;
}
