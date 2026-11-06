/**
 * Colors are palette indices, not RGB. A plate stores "slot 4", and the
 * active theme decides what slot 4 looks like. Two slots are special.
 */

/** Use the canvas default foreground/background. */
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

export interface Theme {
  readonly id: string;
  readonly name: string;
  /** Exactly PALETTE_SIZE "#rrggbb" entries. */
  readonly palette: readonly string[];
  /** Canvas default foreground, as "#rrggbb". */
  readonly defaultFg: string;
  /** Canvas default background, as "#rrggbb". */
  readonly defaultBg: string;
}

/** Resolve a ColorRef to a concrete "#rrggbb" string. */
export function resolveColor(color: ColorRef, theme: Theme, role: "fg" | "bg"): string {
  if (isPaletteIndex(color)) return theme.palette[color]!;
  return role === "fg" ? theme.defaultFg : theme.defaultBg;
}
