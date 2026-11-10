/**
 * Plain text and ANSI interchange.
 *
 * Export flattens the plate, so what lands in a text file is what the plate
 * looks like, border and caption included. Import is width-aware, so a
 * pasted block of CJK or emoji keeps its columns.
 */

import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, isPaletteIndex } from "@/core/colors";
import {
  type CellStyle,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  STYLE_BOLD,
  STYLE_ITALIC,
  STYLE_NONE,
  STYLE_STRIKE,
  STYLE_UNDERLINE,
  setCell,
  styleOf,
  WIDE_CONT,
} from "@/core/grid";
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

/**
 * Each style's SGR attribute, and the code that turns that one off again.
 *
 * Export writes bold as 1, the only code there is for it, though import
 * reads 1 the DOS way, as a brighter foreground (see `applySgr`). The two
 * directions disagree on purpose: the .ans files in circulation mean
 * brightness by it, and a terminal shown this export means weight.
 */
const SGR_STYLES: ReadonlyArray<[bit: CellStyle, on: number, off: number]> = [
  [STYLE_BOLD, 1, 22],
  [STYLE_ITALIC, 3, 23],
  [STYLE_UNDERLINE, 4, 24],
  [STYLE_STRIKE, 9, 29],
];

interface SgrState {
  fg: ColorRef;
  bg: ColorRef;
  style: CellStyle;
}

const SGR_DEFAULT: SgrState = { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, style: STYLE_NONE };

/**
 * The escape that takes the terminal from one state to the next.
 *
 * Both colours are always restated, as they always were. A style is only
 * mentioned when it changes, so a plate with no styles exports exactly as
 * it did before there were any.
 */
function sgrFor(next: SgrState, from: SgrState): string {
  const codes: number[] = [];
  for (const [bit, on, off] of SGR_STYLES) {
    if ((next.style & bit) !== (from.style & bit)) codes.push(next.style & bit ? on : off);
  }
  codes.push(fgCode(next.fg), bgCode(next.bg));
  return `${ESC}[${codes.join(";")}m`;
}

function fgCode(fg: ColorRef): number {
  return isPaletteIndex(fg) ? (fg < 8 ? 30 + fg : 90 + (fg - 8)) : 39;
}

function bgCode(bg: ColorRef): number {
  return isPaletteIndex(bg) ? (bg < 8 ? 40 + bg : 100 + (bg - 8)) : 49;
}

/** Compared as the terminal sees them: Default and Transparent both say 39 and 49. */
function sameSgr(a: SgrState, b: SgrState): boolean {
  return fgCode(a.fg) === fgCode(b.fg) && bgCode(a.bg) === bgCode(b.bg) && a.style === b.style;
}

/**
 * Render a grid as ANSI, emitting an escape only when the colour or the
 * style actually changes. A line that uses neither emits no escapes at
 * all, and a line that does resets at its end, so the output is safe to
 * `cat`.
 */
export function gridToAnsi(grid: Grid): string {
  const lines: string[] = [];

  for (let y = 0; y < grid.height; y++) {
    let line = "";
    // Every line starts from the terminal's own default state.
    let active = SGR_DEFAULT;
    let colored = false;

    for (let x = 0; x < grid.width; x++) {
      const cell = getCell(grid, x, y);
      if (cell.char === WIDE_CONT) continue;

      const next = { fg: cell.fg, bg: cell.bg, style: styleOf(cell) };
      if (!sameSgr(next, active)) {
        line += sgrFor(next, active);
        active = next;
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

/** DOS end-of-file marker; SAUCE metadata follows it and is not art. */
const SUB = "\u001a";

interface AnsiState {
  fg: ColorRef;
  bg: ColorRef;
  bold: boolean;
  reverse: boolean;
}

function initialAnsiState(): AnsiState {
  return { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, bold: false, reverse: false };
}

/**
 * Apply one SGR parameter list.
 *
 * Bold is treated the way DOS ANSI art uses it -- as a brightness bit on the
 * foreground -- because that is what the files in circulation mean by it.
 */
function applySgr(state: AnsiState, params: number[]): void {
  for (const code of params) {
    if (code === 0) {
      const reset = initialAnsiState();
      state.fg = reset.fg;
      state.bg = reset.bg;
      state.bold = false;
      state.reverse = false;
    } else if (code === 1) state.bold = true;
    else if (code === 22) state.bold = false;
    else if (code === 7) state.reverse = true;
    else if (code === 27) state.reverse = false;
    else if (code >= 30 && code <= 37) state.fg = code - 30;
    else if (code === 39) state.fg = COLOR_DEFAULT;
    else if (code >= 40 && code <= 47) state.bg = code - 40;
    else if (code === 49) state.bg = COLOR_DEFAULT;
    else if (code >= 90 && code <= 97) state.fg = code - 90 + 8;
    else if (code >= 100 && code <= 107) state.bg = code - 100 + 8;
  }
}

/** The pair of colours a cell should be painted with, after bold and reverse. */
function resolveAnsiColors(state: AnsiState): { fg: ColorRef; bg: ColorRef } {
  let fg = state.fg;
  if (state.bold && isPaletteIndex(fg) && fg < 8) fg += 8;
  let bg = state.bg;
  if (state.reverse) [fg, bg] = [bg, fg];
  return { fg, bg };
}

/**
 * Parse ANSI art into a grid.
 *
 * Covers what art files actually use: SGR colour, cursor movement, and the
 * line-erase that often ends a row. Sequences outside that set are skipped
 * rather than drawn, so an unrecognised one never lands as literal text.
 */
export function ansiToGrid(text: string): Grid {
  const source = text.split(SUB)[0]!.replace(/\r\n?/g, "\n");
  const state = initialAnsiState();

  // Collect cells first, since the extent is not known until the end.
  const placed: Array<{ x: number; y: number; char: string; fg: ColorRef; bg: ColorRef }> = [];
  let x = 0;
  let y = 0;
  let maxX = 0;
  let maxY = 0;

  const graphemes = toGraphemes(source);
  for (let i = 0; i < graphemes.length; i++) {
    const g = graphemes[i]!;

    if (g === ESC) {
      const consumed = readEscape(graphemes, i);
      if (consumed === null) continue;
      const { next, final, params } = consumed;
      i = next;

      switch (final) {
        case "m":
          applySgr(state, params);
          break;
        case "C":
          x += Math.max(1, params[0] ?? 1);
          break;
        case "D":
          x = Math.max(0, x - Math.max(1, params[0] ?? 1));
          break;
        case "A":
          y = Math.max(0, y - Math.max(1, params[0] ?? 1));
          break;
        case "B":
          y += Math.max(1, params[0] ?? 1);
          break;
        case "H":
        case "f":
          y = Math.max(0, (params[0] ?? 1) - 1);
          x = Math.max(0, (params[1] ?? 1) - 1);
          break;
        default:
          // Erase and everything else: nothing to draw.
          break;
      }
      continue;
    }

    if (g === "\n") {
      x = 0;
      y += 1;
      continue;
    }
    if (g === "\r") {
      x = 0;
      continue;
    }

    const { fg, bg } = resolveAnsiColors(state);
    // Spaces still carry their background, which is how ANSI art fills areas.
    if (g !== " " || bg !== COLOR_DEFAULT) {
      placed.push({ x, y, char: g === " " ? EMPTY : g, fg, bg });
    }
    x += graphemeWidth(g);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y + 1);
  }

  const grid = createGrid(Math.max(1, maxX), Math.max(1, maxY));
  for (const cell of placed) {
    setCell(grid, cell.x, cell.y, { char: cell.char, fg: cell.fg, bg: cell.bg });
  }
  return grid;
}

/**
 * Read one escape sequence starting at `index`.
 * Returns the index of its final byte, that byte, and any numeric parameters.
 */
function readEscape(
  graphemes: readonly string[],
  index: number,
): { next: number; final: string; params: number[] } | null {
  if (graphemes[index + 1] !== "[") {
    // A two-character escape; skip the one that follows.
    return { next: index + 1, final: "", params: [] };
  }

  let i = index + 2;
  let raw = "";
  while (i < graphemes.length) {
    const g = graphemes[i]!;
    if (g >= "0" && g <= "9") {
      raw += g;
    } else if (g === ";" || g === "?") {
      raw += g;
    } else {
      return { next: i, final: g, params: parseParams(raw) };
    }
    i++;
  }
  return null;
}

function parseParams(raw: string): number[] {
  if (raw === "") return [];
  return raw
    .replace(/\?/g, "")
    .split(";")
    .map((part) => (part === "" ? 0 : Number.parseInt(part, 10)))
    .filter((n) => Number.isFinite(n));
}
