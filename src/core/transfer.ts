/**
 * Plain text and ANSI interchange.
 *
 * Export flattens the plate, so what lands in a text file is what the plate
 * looks like, border and caption included. Import is width-aware, so a
 * pasted block of CJK or emoji keeps its columns.
 */

import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, isPaletteIndex } from "@/core/colors";
import { createGrid, EMPTY, type Grid, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { compositePlate, type Plate } from "@/core/plate";
import { graphemeWidth, toGraphemes } from "@/core/unicode";

export interface TextExportOptions {
  /** Drop trailing blanks on each line. On by default. */
  trimTrailing?: boolean;
}

/** Render a grid as plain text. Continuation cells are skipped, not padded. */
export function gridToText(grid: Grid, options: TextExportOptions = {}): string {
  const trim = options.trimTrailing ?? true;
  const lines: string[] = [];

  for (let y = 0; y < grid.height; y++) {
    let line = "";
    for (let x = 0; x < grid.width; x++) {
      const char = getCell(grid, x, y).char;
      if (char === WIDE_CONT) continue; // its anchor already wrote both columns
      line += char === EMPTY ? " " : char;
    }
    lines.push(trim ? line.replace(/ +$/, "") : line);
  }
  return lines.join("\n");
}

export function plateToText(plate: Plate, options?: TextExportOptions): string {
  return gridToText(compositePlate(plate), options);
}

/**
 * Parse text into a grid, laying graphemes out by their column width.
 * Spaces advance the cursor without painting, so they stay transparent.
 */
export function textToGrid(
  text: string,
  fg: ColorRef = COLOR_DEFAULT,
  bg: ColorRef = COLOR_INHERIT,
): Grid {
  const rows = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => toGraphemes(line));

  let width = 0;
  for (const row of rows) {
    let used = 0;
    for (const g of row) used += graphemeWidth(g);
    width = Math.max(width, used);
  }

  const grid = createGrid(Math.max(1, width), Math.max(1, rows.length));
  for (let y = 0; y < rows.length; y++) {
    let x = 0;
    for (const g of rows[y]!) {
      if (g === " ") {
        x += 1;
        continue;
      }
      x += setCell(grid, x, y, { char: g, fg, bg }) ? graphemeWidth(g) : 1;
    }
  }
  return grid;
}

const ESC = "\u001b";
const SGR_RESET = `${ESC}[0m`;

function sgrFor(fg: ColorRef, bg: ColorRef): string {
  const codes: number[] = [];
  codes.push(isPaletteIndex(fg) ? (fg < 8 ? 30 + fg : 90 + (fg - 8)) : 39);
  codes.push(isPaletteIndex(bg) ? (bg < 8 ? 40 + bg : 100 + (bg - 8)) : 49);
  return `${ESC}[${codes.join(";")}m`;
}

/**
 * Render a grid as ANSI, emitting an escape only when the colour actually
 * changes. A line that uses no colour emits no escapes at all, and a line
 * that does resets at its end, so the output is safe to `cat`.
 */
export function gridToAnsi(grid: Grid): string {
  const defaultSgr = sgrFor(COLOR_DEFAULT, COLOR_DEFAULT);
  const lines: string[] = [];

  for (let y = 0; y < grid.height; y++) {
    let line = "";
    // Every line starts from the terminal's own default state.
    let active = defaultSgr;
    let colored = false;

    for (let x = 0; x < grid.width; x++) {
      const cell = getCell(grid, x, y);
      if (cell.char === WIDE_CONT) continue;

      const sgr = sgrFor(cell.fg, cell.bg);
      if (sgr !== active) {
        line += sgr;
        active = sgr;
        colored = true;
      }
      line += cell.char === EMPTY ? " " : cell.char;
    }
    lines.push(colored ? line + SGR_RESET : line);
  }
  return lines.join("\n");
}

export function plateToAnsi(plate: Plate): string {
  return gridToAnsi(compositePlate(plate));
}
