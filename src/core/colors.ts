/**
 * A cell's colour is one of three kinds, the three a terminal has.
 *
 * A palette slot, 0..15: the plate stores "slot 4" and its palette decides
 * what slot 4 looks like, as a terminal's own settings do. A fixed colour,
 * 16..255: the cube and the grey ramp of the 256-colour table, which mean
 * the same thing everywhere. Or a direct colour, which is its own RGB.
 * Two more values are special.
 */

/**
 * The plate's default colour for this channel.
 *
 * Not a fallback at the end of a chain but a reference: a cell painted
 * Default follows the default colours wherever they go, and exports as the
 * terminal's own default colour, which is what SGR 39 and 49 mean.
 */
export const COLOR_DEFAULT = -1;

/** Transparent: let the layer below show through at this cell. */
export const COLOR_INHERIT = -2;

/**
 * A palette slot 0..15, a fixed colour 16..255, a direct colour, or one of
 * the two special values above.
 */
export type ColorRef = number;

export const PALETTE_SIZE = 16;

/** How many colours SGR 38;5 can name: the palette, the cube and the greys. */
export const INDEXED_SIZE = 256;

/**
 * The bit that marks a direct colour, above the 24 its RGB takes.
 *
 * So every kind of colour is one integer and a grid channel is one typed
 * array, with no second array saying which kind each cell holds.
 */
const DIRECT_FLAG = 0x1000000;

export function isPaletteIndex(color: ColorRef): boolean {
  return Number.isInteger(color) && color >= 0 && color < PALETTE_SIZE;
}

/** A fixed colour from the 256-colour table, past the sixteen slots. */
export function isIndexedColor(color: ColorRef): boolean {
  return Number.isInteger(color) && color >= PALETTE_SIZE && color < INDEXED_SIZE;
}

export function isDirectColor(color: ColorRef): boolean {
  return Number.isInteger(color) && color >= DIRECT_FLAG && color <= DIRECT_FLAG + 0xffffff;
}

/** A colour the palette does not decide: a fixed one or a direct one. */
export function isExtendedColor(color: ColorRef): boolean {
  return isIndexedColor(color) || isDirectColor(color);
}

/** A colour that is one, not a special. */
export function isConcreteColor(color: ColorRef): boolean {
  return isPaletteIndex(color) || isExtendedColor(color);
}

/**
 * What a default colour can be: a colour of its own, never a slot.
 *
 * Terminal schemes keep their foreground and background apart from the
 * sixteen, often equal to one of them but never tied to it, so changing a
 * slot never moves them. Here too.
 */
export function isDefaultColor(color: ColorRef): boolean {
  return isExtendedColor(color);
}

/**
 * A colour as a default colour: a slot is copied as the colour it holds
 * in this palette now, as an older file or saved theme had it; anything
 * that is not a colour at all is null.
 */
export function toDefaultColor(color: ColorRef, palette: readonly string[]): ColorRef | null {
  if (isPaletteIndex(color)) return directFromHex(palette[color]!);
  return isDefaultColor(color) ? color : null;
}

export function isValidColorRef(color: ColorRef): boolean {
  return (
    color === COLOR_DEFAULT ||
    color === COLOR_INHERIT ||
    isPaletteIndex(color) ||
    isExtendedColor(color)
  );
}

function clampChannel(value: number): number {
  return Math.round(Math.max(0, Math.min(255, value)));
}

export function directColor(r: number, g: number, b: number): ColorRef {
  return DIRECT_FLAG + (clampChannel(r) << 16) + (clampChannel(g) << 8) + clampChannel(b);
}

/** "#rrggbb" for anything that reads as a hex colour, or null. */
export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${hex.replace(/./g, "$&$&")}`;
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

/** The direct colour a hex string names, or null when it names none. */
export function directFromHex(value: string): ColorRef | null {
  const hex = normalizeHex(value);
  return hex === null ? null : DIRECT_FLAG + Number.parseInt(hex.slice(1), 16);
}

/** The six levels a channel takes in the 256-colour cube. */
const CUBE_LEVELS = [0, 95, 135, 175, 215, 255];

/**
 * What a fixed colour looks like, as xterm defines the table.
 *
 * 16..231 are a 6x6x6 cube, red slowest; 232..255 are a ramp of greys
 * that stops short of black and white, which the cube already has.
 */
export function indexedHex(index: number): string {
  if (index >= 232) {
    const grey = 8 + 10 * (index - 232);
    return toHex([grey, grey, grey]);
  }
  const i = index - PALETTE_SIZE;
  return toHex([
    CUBE_LEVELS[Math.floor(i / 36)]!,
    CUBE_LEVELS[Math.floor(i / 6) % 6]!,
    CUBE_LEVELS[i % 6]!,
  ]);
}

/** A fixed or direct colour as "#rrggbb"; null for a slot or a special. */
export function extendedHex(color: ColorRef): string | null {
  if (isIndexedColor(color)) return indexedHex(color);
  if (isDirectColor(color)) return `#${(color - DIRECT_FLAG).toString(16).padStart(6, "0")}`;
  return null;
}

/**
 * The two colours Default is, and the Background is drawn in.
 *
 * The background is the paper; the foreground is what the border, the
 * lettering and every cell painted Default are drawn in. Each is a colour
 * of its own (see isDefaultColor), never a slot and never Default or
 * Transparent: this is where Default resolves, so it has to be a colour.
 */
export interface DefaultColors {
  readonly fg: ColorRef;
  readonly bg: ColorRef;
}

export interface Theme {
  readonly id: string;
  readonly name: string;
  /** Exactly PALETTE_SIZE "#rrggbb" entries. */
  readonly palette: readonly string[];
  /** The default colours a new plate starts with, and what choosing the theme sets. */
  readonly defaultColors: DefaultColors;
}

/**
 * Resolve a ColorRef to a concrete "#rrggbb" string.
 *
 * A slot is looked up in the palette; a fixed or direct colour is what it
 * is whatever the palette says.
 *
 * Default and Transparent both come back as the default colour for the
 * channel: Default because that is what it means, Transparent because
 * anything still transparent when it is being painted has the Background
 * under it.
 */
export function resolveColor(
  color: ColorRef,
  theme: Theme,
  role: "fg" | "bg",
  defaultColors: DefaultColors,
): string {
  if (isPaletteIndex(color)) return theme.palette[color]!;
  const fixed = extendedHex(color);
  if (fixed !== null) return fixed;
  const own = role === "fg" ? defaultColors.fg : defaultColors.bg;
  if (isPaletteIndex(own)) return theme.palette[own]!;
  return extendedHex(own) ?? theme.palette[0]!;
}

/** The default colour for a channel, as "#rrggbb". */
export function defaultHex(theme: Theme, role: "fg" | "bg", defaultColors: DefaultColors): string {
  return resolveColor(COLOR_DEFAULT, theme, role, defaultColors);
}

export function hexToRgb(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  const n = Number.parseInt(hex.length === 3 ? hex.replace(/./g, "$&$&") : hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((c) => clampChannel(c).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The second tone of the checker drawn where the paper has been taken
 * away.
 *
 * Derived from the paper rather than fixed, so the checker reads as the
 * paper interrupted rather than as a second surface, and so ink drawn
 * over it stays as legible as it was on the paper -- a light theme's
 * black on a near-white checker, a dark theme's grey on a near-black
 * one. Shifted toward whichever of black and white has more room, by
 * enough to be seen and no more.
 *
 * The step is a fixed contrast ratio, WCAG's, rather than a fixed share of
 * the way in sRGB. The same share that shows on white is lost on black:
 * eyes and screens separate dark greys far worse than light ones, and the
 * ratio's allowance for flare is what accounts for it. The mix is done in
 * linear light so a tinted paper keeps its hue.
 */
export function checkerTone(paper: string): string {
  const light = hexToRgb(paper).map(toLinear);
  const lum = 0.2126 * light[0]! + 0.7152 * light[1]! + 0.0722 * light[2]!;
  // Below this, white gives more contrast than black does.
  const lighter = lum < Math.sqrt(1.05 * 0.05) - 0.05;
  const target = lighter
    ? CHECKER_CONTRAST * (lum + 0.05) - 0.05
    : (lum + 0.05) / CHECKER_CONTRAST - 0.05;
  const toward = lighter ? 1 : 0;
  const share = lum === toward ? 0 : Math.min(1, (target - lum) / (toward - lum));
  return toHex(light.map((c) => Math.round(fromLinear(c + (toward - c) * share))));
}

/** The contrast ratio between the checker's two tones. */
const CHECKER_CONTRAST = 1.2;

/** An sRGB channel, 0-255, as linear light from 0 to 1. */
function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light from 0 to 1, as an sRGB channel 0-255. */
function fromLinear(light: number): number {
  const c = light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055;
  return c * 255;
}

/**
 * The grey as light as a colour, for the grayscale view.
 *
 * Its relative luminance, the weighting WCAG's contrast check uses, taken
 * on linear light and encoded again. An average of the three channels is
 * what a quick desaturate does, and it gives pure red, green and blue one
 * grey when green is about three times as light as red and ten times as
 * light as blue. A plate's palette is chosen for hue, and the point of the
 * view is to show which of its colours are the same value.
 */
export function grayOf(color: string): string {
  const [r, g, b] = hexToRgb(color).map(toLinear) as [number, number, number];
  const v = Math.round(fromLinear(0.2126 * r + 0.7152 * g + 0.0722 * b));
  return toHex([v, v, v]);
}

/**
 * The colour the text cursor is drawn in over a given background.
 *
 * Each channel goes to whichever of 0 and 255 is further from the
 * background's, so the cursor is at least half the range away on every
 * channel and cannot vanish into what it sits on. A plain inverse would
 * look much the same, but a middle grey inverts to itself.
 */
export function cursorColor(background: string): string {
  return toHex(hexToRgb(background).map((c) => (c < 128 ? 255 : 0)));
}
