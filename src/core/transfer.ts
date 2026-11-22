/**
 * Plain text and ANSI interchange.
 *
 * Export flattens the plate, so what lands in a text file is what the plate
 * looks like, border and caption included. Import is width-aware, so a
 * pasted block of CJK or emoji keeps its columns.
 */

import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  directColor,
  extendedHex,
  hexToRgb,
  INDEXED_SIZE,
  isDirectColor,
  isIndexedColor,
  isPaletteIndex,
  resolveColor,
  type Theme,
} from "@/core/colors";
import {
  type Cell,
  type CellStyle,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  STYLE_BLINK,
  STYLE_BOLD,
  STYLE_ITALIC,
  STYLE_NONE,
  STYLE_REVERSE,
  STYLE_STRIKE,
  STYLE_UNDERLINE,
  setCell,
  styleOf,
  WIDE_CONT,
} from "@/core/grid";
import { compositePlate, type Plate, plateTheme } from "@/core/plate";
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
 * Read and written the way a terminal of today means them: 1 is weight,
 * 5 is blink, and a bright colour is its own code. The DOS readings of 1
 * as a brighter foreground and of 5 as a brighter background are not made
 * in either direction. 6, rapid blink, is not read at all: there is one
 * rate of blinking, and a second one would be a second clock.
 */
const SGR_STYLES: ReadonlyArray<[bit: CellStyle, on: number, off: number]> = [
  [STYLE_BOLD, 1, 22],
  [STYLE_ITALIC, 3, 23],
  [STYLE_UNDERLINE, 4, 24],
  [STYLE_BLINK, 5, 25],
  [STYLE_REVERSE, 7, 27],
  [STYLE_STRIKE, 9, 29],
];

export interface AnsiExportOptions {
  /**
   * Write every colour as 24-bit RGB, as this theme and its default colours draw it.
   *
   * A slot otherwise goes out as a slot, and Default as the terminal's
   * own colour, both of which the terminal reading the file decides the
   * look of. With this, what is written is what the plate looks like.
   */
  truecolor?: { theme: Theme; defaultColors: DefaultColors };
}

interface SgrState {
  fg: ColorRef;
  bg: ColorRef;
  style: CellStyle;
}

const SGR_DEFAULT: SgrState = { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, style: STYLE_NONE };

/**
 * The parameters that select one colour, for the foreground or the
 * background.
 *
 * A slot is its own code, a fixed colour is 38;5 and a direct one 38;2.
 * Default and Transparent both say "the terminal's own" -- except a
 * Default written as 24-bit, which is the default colour: the point of
 * asking for that is that nothing is left to the terminal. Transparent is
 * left alone even then, since it is only there when the Background is hidden.
 */
function colorCodes(color: ColorRef, role: "fg" | "bg", options: AnsiExportOptions): number[] {
  const extended = role === "fg" ? 38 : 48;
  const { truecolor } = options;
  if (truecolor && color !== COLOR_INHERIT) {
    const hex = resolveColor(color, truecolor.theme, role, truecolor.defaultColors);
    return [extended, 2, ...hexToRgb(hex)];
  }
  const base = role === "fg" ? 30 : 40;
  if (isPaletteIndex(color)) return [color < 8 ? base + color : base + 60 + (color - 8)];
  if (isIndexedColor(color)) return [extended, 5, color];
  if (isDirectColor(color)) return [extended, 2, ...hexToRgb(extendedHex(color)!)];
  return [base + 9];
}

/**
 * The escape that takes the terminal from one state to the next.
 *
 * Both colours are always restated, as they always were. A style is only
 * mentioned when it changes, so a plate with no styles exports exactly as
 * it did before there were any.
 */
function sgrFor(next: SgrState, from: SgrState, options: AnsiExportOptions): string {
  const codes: number[] = [];
  for (const [bit, on, off] of SGR_STYLES) {
    if ((next.style & bit) !== (from.style & bit)) codes.push(next.style & bit ? on : off);
  }
  codes.push(...colorCodes(next.fg, "fg", options), ...colorCodes(next.bg, "bg", options));
  return `${ESC}[${codes.join(";")}m`;
}

/** Compared as the terminal sees them: Default and Transparent both say 39 and 49. */
function sameSgr(a: SgrState, b: SgrState, options: AnsiExportOptions): boolean {
  if (a.style !== b.style) return false;
  const same = (role: "fg" | "bg") =>
    colorCodes(a[role], role, options).join(";") === colorCodes(b[role], role, options).join(";");
  return same("fg") && same("bg");
}

/**
 * Render a grid as ANSI, emitting an escape only when the colour or the
 * style actually changes. A line that uses neither emits no escapes at
 * all, and a line that does resets at its end, so the output is safe to
 * `cat`.
 */
export function gridToAnsi(grid: Grid, options: AnsiExportOptions = {}): string {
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
      // The terminal's own state is never the same as a colour spelled out
      // in 24 bits, so the first cell of a baked line always says its own.
      if (!sameSgr(next, active, options) || (options.truecolor && !colored)) {
        line += sgrFor(next, active, options);
        active = next;
        colored = true;
      }
      line += cell.char === EMPTY ? " " : cell.char;
    }
    lines.push(colored ? line + SGR_RESET : line);
  }
  return lines.join("\n");
}

export function plateToAnsi(plate: Plate, options: { truecolor?: boolean } = {}): string {
  return gridToAnsi(
    compositePlate(plate),
    options.truecolor
      ? { truecolor: { theme: plateTheme(plate), defaultColors: plate.defaultColors } }
      : {},
  );
}

/**
 * True unless the contents are binary: a NUL among the first few thousand
 * characters, as git tells. Only up to the DOS end-of-file marker, since
 * the SAUCE record after it may be padded with NULs and is still ANSI art.
 */
export function looksLikeText(contents: string): boolean {
  const end = contents.indexOf("\u001a");
  return !contents.slice(0, Math.min(end === -1 ? contents.length : end, 8000)).includes("\0");
}

/** True when the text carries escape sequences, whatever the file is called. */
export function looksLikeAnsi(contents: string): boolean {
  return contents.includes(`${ESC}[`);
}

/** DOS end-of-file marker; SAUCE metadata follows it and is not art. */
const SUB = "\u001a";

interface AnsiState {
  fg: ColorRef;
  bg: ColorRef;
  style: CellStyle;
}

function initialAnsiState(): AnsiState {
  return { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, style: STYLE_NONE };
}

/** The colour SGR 38;5 names: a slot below sixteen, a fixed colour above. */
function indexedColor(index: number | undefined): ColorRef | null {
  if (index === undefined || !Number.isInteger(index)) return null;
  return index >= 0 && index < INDEXED_SIZE ? index : null;
}

/**
 * The colour an extended sequence selects, and how many parameters it
 * took after the 38 or 48 that opened it.
 *
 * `rest` is what follows that opener: `5;n` or `2;r;g;b`. Anything else
 * selects nothing and takes nothing, so the parameters after it are read
 * as the codes they would otherwise be.
 */
function extendedColor(rest: readonly number[]): { color: ColorRef | null; taken: number } {
  if (rest[0] === 5) return { color: indexedColor(rest[1]), taken: 2 };
  if (rest[0] === 2 && rest.length >= 4) {
    return { color: directColor(rest[1]!, rest[2]!, rest[3]!), taken: 4 };
  }
  return { color: null, taken: 0 };
}

/**
 * The same sequence in its colon form, which is one parameter: `38:5:n`,
 * `38:2:r:g:b`, or `38:2::r:g:b` with a colour-space slot left empty.
 * The channels are counted from the end, so the slot does not matter.
 */
function colonColor(group: readonly number[]): ColorRef | null {
  if (group[1] === 5) return indexedColor(group[2]);
  if (group[1] === 2 && group.length >= 5) {
    const [r, g, b] = group.slice(-3);
    return directColor(r!, g!, b!);
  }
  return null;
}

/**
 * Apply one SGR parameter list.
 *
 * Each entry of `groups` is one semicolon-separated parameter, split
 * again at its colons. An extended colour is read whole, in either form:
 * its numbers are not codes, and read as codes a `38;2;30;40;50` would
 * set the foreground and the background to black.
 */
function applySgr(state: AnsiState, groups: ReadonlyArray<readonly number[]>): void {
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i]!;
    const code = group[0]!;

    if (code === 38 || code === 48) {
      const role = code === 38 ? "fg" : "bg";
      if (group.length > 1) {
        const color = colonColor(group);
        if (color !== null) state[role] = color;
        continue;
      }
      const rest = groups.slice(i + 1, i + 5).map((g) => g[0]!);
      const { color, taken } = extendedColor(rest);
      if (color !== null) state[role] = color;
      i += taken;
      continue;
    }

    if (code === 0) Object.assign(state, initialAnsiState());
    // 4:0 is the colon form's way of turning an underline off.
    else if (code === 4 && group.length > 1 && group[1] === 0) state.style &= ~STYLE_UNDERLINE;
    else if (code >= 30 && code <= 37) state.fg = code - 30;
    else if (code === 39) state.fg = COLOR_DEFAULT;
    else if (code >= 40 && code <= 47) state.bg = code - 40;
    else if (code === 49) state.bg = COLOR_DEFAULT;
    else if (code >= 90 && code <= 97) state.fg = code - 90 + 8;
    else if (code >= 100 && code <= 107) state.bg = code - 100 + 8;
    else {
      for (const [bit, on, off] of SGR_STYLES) {
        if (code === on) state.style |= bit;
        else if (code === off) state.style &= ~bit;
      }
    }
  }
}

/**
 * Parse ANSI art into a grid.
 *
 * Covers what art files actually use: SGR colour and style, cursor
 * movement, and the line-erase that often ends a row. Sequences outside
 * that set are skipped rather than drawn, so an unrecognised one never
 * lands as literal text.
 */
export function ansiToGrid(text: string): Grid {
  const source = text.split(SUB)[0]!.replace(/\r\n?/g, "\n");
  const state = initialAnsiState();

  // Collect cells first, since the extent is not known until the end.
  const placed: Array<{ x: number; y: number; cell: Cell }> = [];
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
      const { next, final, groups } = consumed;
      const params = groups.map((group) => group[0]!);
      i = next;

      switch (final) {
        case "m":
          // A bare ESC[m is a reset, the same as ESC[0m.
          applySgr(state, groups.length > 0 ? groups : [[0]]);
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

    const { fg, bg, style } = state;
    // Spaces still carry their background, which is how ANSI art fills
    // areas. A reversed space is filled with its foreground instead, so it
    // is kept as a space: an empty cell cannot carry the style.
    const reversed = (style & STYLE_REVERSE) !== 0;
    if (g !== " " || bg !== COLOR_DEFAULT || reversed) {
      const char = g === " " && !reversed ? EMPTY : g;
      placed.push({ x, y, cell: { char, fg, bg, style } });
    }
    x += graphemeWidth(g);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y + 1);
  }

  const grid = createGrid(Math.max(1, maxX), Math.max(1, maxY));
  for (const { x: cx, y: cy, cell } of placed) setCell(grid, cx, cy, cell);
  return grid;
}

/**
 * Read one escape sequence starting at `index`.
 * Returns the index of its final byte, that byte, and its parameters, each
 * split at its colons.
 */
function readEscape(
  graphemes: readonly string[],
  index: number,
): { next: number; final: string; groups: number[][] } | null {
  if (graphemes[index + 1] !== "[") {
    // A two-character escape; skip the one that follows.
    return { next: index + 1, final: "", groups: [] };
  }

  let i = index + 2;
  let raw = "";
  while (i < graphemes.length) {
    const g = graphemes[i]!;
    if ((g >= "0" && g <= "9") || g === ";" || g === ":" || g === "?") {
      raw += g;
    } else {
      return { next: i, final: g, groups: parseParams(raw) };
    }
    i++;
  }
  return null;
}

function parseParams(raw: string): number[][] {
  if (raw === "") return [];
  return raw
    .replace(/\?/g, "")
    .split(";")
    .map((part) => part.split(":").map((n) => (n === "" ? 0 : Number.parseInt(n, 10))));
}
