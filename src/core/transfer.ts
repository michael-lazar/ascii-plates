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
  ATTR_BLINK,
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_NONE,
  ATTR_REVERSE,
  ATTR_STRIKE,
  ATTR_UNDERLINE,
  ATTRS_MARKING_A_SPACE,
  attrsOf,
  type Cell,
  type CellAttrs,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { compositePlate, type Plate, plateTheme } from "@/core/plate";
import {
  graphemeWidth,
  isZeroWidthCodePoint,
  toGraphemes,
  withAmbiguousWidth,
} from "@/core/unicode";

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

/**
 * The plate as a text file, which ends in a newline as text files do:
 * without one, `cat` leaves the prompt on the art's last line. A grid
 * copied to the clipboard has none, since it is pasted into a line.
 */
export function plateToText(plate: Plate, options?: TextExportOptions): string {
  return `${gridToText(compositePlate(plate), options)}\n`;
}

/**
 * Parse text into a grid, laying graphemes out by their column width.
 * Spaces advance the cursor without painting, so they stay transparent.
 *
 * A newline ends a line rather than starting one, as POSIX has it, so the
 * one a text file ends in -- `plateToText` writes one -- makes no blank
 * row below the art. A second one does: that line is there.
 */
export function textToGrid(
  text: string,
  fg: ColorRef = COLOR_DEFAULT,
  bg: ColorRef = COLOR_INHERIT,
): Grid {
  const rows = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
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
 * Each attribute's SGR code, and the code that turns that one off again.
 *
 * Read and written the way a terminal of today means them: 1 is weight,
 * 5 is blink, and a bright colour is its own code. The DOS readings of 1
 * as a brighter foreground and of 5 as a brighter background are not made
 * in either direction. 6, rapid blink, is not read at all: there is one
 * rate of blinking, and a second one would be a second clock.
 */
const SGR_STYLES: ReadonlyArray<[bit: CellAttrs, on: number, off: number]> = [
  [ATTR_BOLD, 1, 22],
  [ATTR_ITALIC, 3, 23],
  [ATTR_UNDERLINE, 4, 24],
  [ATTR_BLINK, 5, 25],
  [ATTR_REVERSE, 7, 27],
  [ATTR_STRIKE, 9, 29],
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
  attrs: CellAttrs;
}

const SGR_DEFAULT: SgrState = { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, attrs: ATTR_NONE };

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
 * Both colours are always restated, as they always were. An attribute is
 * only mentioned when it changes, so a plate with none exports exactly as
 * it did before there were any.
 */
function sgrFor(next: SgrState, from: SgrState, options: AnsiExportOptions): string {
  const codes: number[] = [];
  for (const [bit, on, off] of SGR_STYLES) {
    if ((next.attrs & bit) !== (from.attrs & bit)) codes.push(next.attrs & bit ? on : off);
  }
  codes.push(...colorCodes(next.fg, "fg", options), ...colorCodes(next.bg, "bg", options));
  return `${ESC}[${codes.join(";")}m`;
}

/** Compared as the terminal sees them: Default and Transparent both say 39 and 49. */
function sameSgr(a: SgrState, b: SgrState, options: AnsiExportOptions): boolean {
  if (a.attrs !== b.attrs) return false;
  const same = (role: "fg" | "bg") =>
    colorCodes(a[role], role, options).join(";") === colorCodes(b[role], role, options).join(";");
  return same("fg") && same("bg");
}

/**
 * Render a grid as ANSI, emitting an escape only when the colour or the
 * attributes actually change. A line that uses neither emits no escapes at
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

      const next = { fg: cell.fg, bg: cell.bg, attrs: attrsOf(cell) };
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

/** The plate as an ANSI file, ending in a newline like `plateToText`. */
export function plateToAnsi(plate: Plate, options: { truecolor?: boolean } = {}): string {
  return `${gridToAnsi(
    compositePlate(plate),
    options.truecolor
      ? { truecolor: { theme: plateTheme(plate), defaultColors: plate.defaultColors } }
      : {},
  )}\n`;
}

/**
 * True when the text carries escape sequences, whatever the file is called.
 * Any escape at all counts, not only the CSI ones: a window title or a
 * character set alone is still terminal output, and the text reader would
 * put its ESC in a cell.
 */
export function looksLikeAnsi(contents: string): boolean {
  return contents.includes(ESC);
}

/** DOS end-of-file marker; SAUCE metadata follows it and is not art. */
const SUB = "\u001a";

interface AnsiState {
  fg: ColorRef;
  bg: ColorRef;
  attrs: CellAttrs;
}

function initialAnsiState(): AnsiState {
  return { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, attrs: ATTR_NONE };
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
    else if (code === 4 && group.length > 1 && group[1] === 0) state.attrs &= ~ATTR_UNDERLINE;
    else if (code >= 30 && code <= 37) state.fg = code - 30;
    else if (code === 39) state.fg = COLOR_DEFAULT;
    else if (code >= 40 && code <= 47) state.bg = code - 40;
    else if (code === 49) state.bg = COLOR_DEFAULT;
    else if (code >= 90 && code <= 97) state.fg = code - 90 + 8;
    else if (code >= 100 && code <= 107) state.bg = code - 100 + 8;
    else {
      for (const [bit, on, off] of SGR_STYLES) {
        if (code === on) state.attrs |= bit;
        else if (code === off) state.attrs &= ~bit;
      }
    }
  }
}

export interface AnsiImportOptions {
  /**
   * How many columns an ambiguous character takes, for a grid going onto
   * a plate other than the one on screen. The open plate's width otherwise.
   */
  ambiguousWidth?: 1 | 2;
  /**
   * Read as a whole file rather than a paste. A file with no newline at
   * all is then wrapped at 80 columns: it is a BBS file drawn for an
   * 80-column screen, which wrapped it, and read without wrapping it is
   * one row thousands of columns long. A paste is not wrapped, since a
   * long coloured line copied from a terminal is one line.
   */
  file?: boolean;
}

/** The width of the screen a BBS file was drawn on. */
const SCREEN_COLUMNS = 80;
const TAB_STOP = 8;
const BEL = "\u0007";
/** The 8-bit string terminator, which ends a string sequence as ESC \ does. */
const ST = "\u009c";

/** What the reader lays down, in order: a character, or an erased span of a row. */
type Mark =
  | { kind: "cell"; x: number; y: number; cell: Cell }
  | { kind: "erase"; y: number; from: number; to: number | null; fg: ColorRef; bg: ColorRef };

/**
 * True for a grapheme with nothing in it to draw: a combining mark or a
 * joiner with no base before it, which a terminal puts on the cell before
 * and which here would take a cell of its own -- a lone joiner two.
 */
function zeroWidthOnly(grapheme: string): boolean {
  for (const char of grapheme) {
    if (!isZeroWidthCodePoint(char.codePointAt(0)!)) return false;
  }
  return true;
}

/** True for a C0 or C1 control, or DEL: none of them is a character to draw. */
function isControl(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f);
}

/**
 * Parse ANSI art into a grid.
 *
 * Covers what art files actually use: SGR colour and style, cursor
 * movement and its save and restore, tabs, and the line-erase that often
 * ends a row. Every other escape is read whole and skipped rather than
 * drawn, so an unrecognised one never lands as literal text, and neither
 * does a stray control.
 *
 * Escapes are found before the text is split into graphemes. A combining
 * mark or a joiner right after one would otherwise be joined to its final
 * byte, and the sequence lost into a cell.
 */
export function ansiToGrid(text: string, options: AnsiImportOptions = {}): Grid {
  if (options.ambiguousWidth !== undefined) {
    const { ambiguousWidth, ...rest } = options;
    return withAmbiguousWidth(ambiguousWidth, () => ansiToGrid(text, rest));
  }

  const source = text.split(SUB)[0]!;
  const wrap = options.file === true && !source.includes("\n");
  const state = initialAnsiState();

  // Collect marks first, since the extent is not known until the end.
  const marks: Mark[] = [];
  let x = 0;
  let y = 0;
  let saved = { x: 0, y: 0 };
  let maxX = 0;
  let maxY = 0;

  const draw = (g: string) => {
    if (zeroWidthOnly(g)) return;
    const width = graphemeWidth(g);
    if (wrap && x + width > SCREEN_COLUMNS) {
      x = 0;
      y += 1;
    }
    const { fg, bg, attrs } = state;
    // Spaces still carry their background, which is how ANSI art fills
    // areas. A space that draws something of its own -- the foreground of
    // a reversed one, the line through or under a struck or underlined
    // one -- is kept as a space, since an empty cell cannot carry
    // attributes.
    const drawn = (attrs & ATTRS_MARKING_A_SPACE) !== 0;
    if (g !== " " || bg !== COLOR_DEFAULT || drawn) {
      const char = g === " " && !drawn ? EMPTY : g;
      marks.push({ kind: "cell", x, y, cell: { char, fg, bg, attrs } });
    }
    x += width;
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y + 1);
  };

  // Text between escapes and controls is gathered as a run and split into
  // graphemes whole, so a cluster is never cut at a run's edge.
  let runStart = 0;
  const drawRun = (end: number) => {
    if (end > runStart) for (const g of toGraphemes(source.slice(runStart, end))) draw(g);
  };

  let i = 0;
  while (i < source.length) {
    const code = source.charCodeAt(i);
    if (!isControl(code)) {
      i++;
      continue;
    }
    drawRun(i);

    if (code === 0x1b) {
      const { end, command, groups } = readEscape(source, i);
      i = end;
      runStart = i;
      const params = groups.map((group) => group[0]!);
      const count = Math.max(1, params[0] ?? 1);

      switch (command) {
        case "[m":
          // A bare ESC[m is a reset, the same as ESC[0m.
          applySgr(state, groups.length > 0 ? groups : [[0]]);
          break;
        case "[C":
          // A screen's cursor stops at its right edge.
          x = wrap ? Math.min(x + count, SCREEN_COLUMNS - 1) : x + count;
          break;
        case "[D":
          x = Math.max(0, x - count);
          break;
        case "[A":
          y = Math.max(0, y - count);
          break;
        case "[B":
          y += count;
          break;
        case "[H":
        case "[f":
          y = Math.max(0, (params[0] ?? 1) - 1);
          x = Math.max(0, (params[1] ?? 1) - 1);
          break;
        case "[s":
        case "7":
          saved = { x, y };
          break;
        case "[u":
        case "8":
          ({ x, y } = saved);
          break;
        case "[K": {
          // 0 erases from the cursor to the end of the line, 1 from its
          // start to the cursor, 2 the whole line. Where the line ends is
          // not known until the widest row has been read, so null stands
          // for it until then.
          const mode = params[0] ?? 0;
          const from = mode === 0 ? x : 0;
          const to = mode === 1 ? x : wrap ? SCREEN_COLUMNS - 1 : null;
          marks.push({ kind: "erase", y, from, to, fg: state.fg, bg: state.bg });
          // Painted, the erased span is part of the art; left empty, it
          // adds nothing to it.
          if (state.bg !== COLOR_DEFAULT) {
            if (to !== null) maxX = Math.max(maxX, to + 1);
            maxY = Math.max(maxY, y + 1);
          }
          break;
        }
        default:
          // Anything else: nothing to draw.
          break;
      }
      continue;
    }

    i++;
    runStart = i;
    if (code === 0x0a) {
      // A newline ends its line, which is part of the art even when it is
      // blank. It starts nothing, so the one a file ends in makes no row
      // below the art.
      maxY = Math.max(maxY, y + 1);
      x = 0;
      y += 1;
    } else if (code === 0x0d) {
      // Alone, a carriage return goes back over the line it is on.
      x = 0;
    } else if (code === 0x09) {
      x = (Math.floor(x / TAB_STOP) + 1) * TAB_STOP;
      if (wrap) x = Math.min(x, SCREEN_COLUMNS - 1);
    } else if (code === 0x08) {
      x = Math.max(0, x - 1);
    }
    // Any other control is dropped: it draws nothing a cell could hold.
  }
  drawRun(source.length);

  const grid = createGrid(Math.max(1, maxX), Math.max(1, maxY));
  for (const mark of marks) {
    if (mark.kind === "cell") {
      setCell(grid, mark.x, mark.y, mark.cell);
      continue;
    }
    // Erased to the default background, a cell is left empty; to a
    // colour, it is painted in it, as the terminal would show it.
    const blank: Cell =
      mark.bg === COLOR_DEFAULT
        ? { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT }
        : { char: EMPTY, fg: mark.fg, bg: mark.bg };
    const to = Math.min(mark.to ?? grid.width - 1, grid.width - 1);
    for (let cx = mark.from; cx <= to; cx++) setCell(grid, cx, mark.y, blank);
  }
  return grid;
}

/**
 * Read the escape sequence that starts with the ESC at `index`, whole.
 *
 * Returns where it ends and, for one this reader can act on, what it is:
 * a CSI's final byte after a `[` (`[m`, `[H`), or the one byte of a short
 * escape (`7`). Its parameters come with it, each split at its colons.
 *
 * Every shape a terminal knows is read to its end, whether or not it
 * means anything here: a CSI through its private markers and intermediate
 * bytes to its final; a string -- OSC, DCS, APC, PM, SOS -- to BEL or the
 * string terminator; any other escape through its intermediates to its
 * final. One cut short by a byte that cannot be part of it ends there,
 * and that byte is read as whatever it is. One cut short by the end of
 * the text is dropped.
 */
function readEscape(
  source: string,
  index: number,
): { end: number; command: string | null; groups: number[][] } {
  const { length } = source;
  const codeAt = (at: number) => source.charCodeAt(at);
  const skipped = (end: number) => ({ end, command: null, groups: [] });
  const intro = source[index + 1];

  if (intro === "[") {
    let i = index + 2;
    const paramsStart = i;
    while (i < length && codeAt(i) >= 0x30 && codeAt(i) <= 0x3f) i++;
    const raw = source.slice(paramsStart, i);
    const intermediatesStart = i;
    while (i < length && codeAt(i) >= 0x20 && codeAt(i) <= 0x2f) i++;
    if (i >= length) return skipped(length);
    if (codeAt(i) < 0x40 || codeAt(i) > 0x7e) return skipped(i);
    // A private marker or an intermediate byte makes it another command
    // than the one its final names: ESC[?1m is not bold.
    if (i > intermediatesStart || !/^[0-9;:]*$/.test(raw)) return skipped(i + 1);
    return { end: i + 1, command: `[${source[i]}`, groups: parseParams(raw) };
  }

  if (intro === "]" || intro === "P" || intro === "_" || intro === "^" || intro === "X") {
    for (let i = index + 2; i < length; i++) {
      if (source[i] === BEL || source[i] === ST) return skipped(i + 1);
      if (source[i] === ESC && source[i + 1] === "\\") return skipped(i + 2);
    }
    return skipped(length);
  }

  let i = index + 1;
  while (i < length && codeAt(i) >= 0x20 && codeAt(i) <= 0x2f) i++;
  if (i >= length) return skipped(length);
  if (codeAt(i) < 0x30 || codeAt(i) > 0x7e) return skipped(i);
  return { end: i + 1, command: i === index + 1 ? source[i]! : null, groups: [] };
}

function parseParams(raw: string): number[][] {
  if (raw === "") return [];
  return raw
    .split(";")
    .map((part) => part.split(":").map((n) => (n === "" ? 0 : Number.parseInt(n, 10))));
}
