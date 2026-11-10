/**
 * Colors are palette indices, not RGB. A plate stores "slot 4", and the
 * active theme decides what slot 4 looks like. Two slots are special.
 */

/**
 * The ground's colour for this channel.
 *
 * Not a fallback at the end of a chain but a reference: a cell painted
 * Default follows the ground wherever the ground goes, and exports as the
 * terminal's own default colour, which is what SGR 39 and 49 mean.
 */
export const COLOR_DEFAULT = -1;

/** Transparent: let the layer below show through at this cell. */
export const COLOR_INHERIT = -2;

/** A palette index 0..15, or one of the two special values above. */
export type ColorRef = number;

export const PALETTE_SIZE = 16;

export function isPaletteIndex(color: ColorRef): boolean {
  return Number.isInteger(color) && color >= 0 && color < PALETTE_SIZE;
}

export function isValidColorRef(color: ColorRef): boolean {
  return color === COLOR_DEFAULT || color === COLOR_INHERIT || isPaletteIndex(color);
}

/**
 * The two colours the ground is made of, as palette slots.
 *
 * The background is the paper; the foreground is what the border, the
 * lettering and every cell painted Default are drawn in. Always palette
 * slots, never Default themselves: the ground is where Default resolves,
 * so it has to be concrete.
 */
export interface Ground {
  readonly fg: ColorRef;
  readonly bg: ColorRef;
}

export interface Theme {
  readonly id: string;
  readonly name: string;
  /** Exactly PALETTE_SIZE "#rrggbb" entries. */
  readonly palette: readonly string[];
  /** The ground a new plate starts with, and what choosing the theme sets. */
  readonly ground: Ground;
}

/**
 * Resolve a ColorRef to a concrete "#rrggbb" string.
 *
 * Default and Transparent both come back as the ground's colour for the
 * channel: Default because that is what it means, Transparent because
 * anything still transparent when it is being painted has the ground
 * under it.
 */
export function resolveColor(
  color: ColorRef,
  theme: Theme,
  role: "fg" | "bg",
  ground: Ground,
): string {
  if (isPaletteIndex(color)) return theme.palette[color]!;
  const slot = role === "fg" ? ground.fg : ground.bg;
  return theme.palette[isPaletteIndex(slot) ? slot : 0]!;
}

/** The ground's own colour for a channel, as "#rrggbb". */
export function groundColor(theme: Theme, role: "fg" | "bg", ground: Ground): string {
  return resolveColor(COLOR_DEFAULT, theme, role, ground);
}

function parseHex(color: string): [number, number, number] {
  const hex = color.replace("#", "");
  const n = Number.parseInt(hex.length === 3 ? hex.replace(/./g, "$&$&") : hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb
    .map((c) =>
      Math.round(Math.max(0, Math.min(255, c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * The second tone of the checker drawn where the paper has been taken
 * away.
 *
 * Derived from the paper rather than fixed, so the checker reads as the
 * ground interrupted rather than as a second surface, and so ink drawn
 * over it stays as legible as it was on the paper -- a light theme's
 * black on a near-white checker, a dark theme's grey on a near-black
 * one. Shifted toward whichever of black and white is further away, by
 * enough to be seen and no more.
 */
export function checkerTone(paper: string): string {
  const rgb = parseHex(paper);
  const luma = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const toward = luma > 0.5 ? 0 : 255;
  const amount = 0.11;
  return toHex(rgb.map((c) => c + (toward - c) * amount));
}
