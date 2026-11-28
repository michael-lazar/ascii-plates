/**
 * Colour arithmetic for scripts: what a cell looks like, and colours
 * between colours.
 *
 * A cell's colours are references -- a palette slot, the default, a fixed
 * or a direct colour -- and only some of them mean anything on their own.
 * Mixing two of them, or saying what colour a shaded cell reads as from a
 * distance, needs them as red, green and blue first, which needs the
 * plate's palette and default colours. So everything here takes the
 * plate, and everything it hands back is a direct colour a cell can hold.
 */

import { COLOR_INHERIT, type ColorRef, directColor, hexToRgb, resolveColor } from "@/core/colors";
import { ATTR_REVERSE, type Cell } from "@/core/grid";
import { type Plate, plateTheme } from "@/core/plate";

/** A colour as a script writes one: a reference, or "#rrggbb". */
export type ColorInput = ColorRef | string;

type Rgb = readonly [number, number, number];

/**
 * How much of a cell each block glyph inks, from nothing to all of it.
 * A glyph not listed is a letter or a mark, and reads as its background.
 */
const COVERAGE: Record<string, number> = {
  "": 0,
  " ": 0,
  "░": 0.25,
  "▒": 0.5,
  "▓": 0.75,
  "█": 1,
  "▀": 0.5,
  "▄": 0.5,
  "▌": 0.5,
  "▐": 0.5,
};

/** A colour reference, or a hex string, as a reference. Throws on anything else. */
export function toColorRef(color: ColorInput): ColorRef {
  if (typeof color === "number") return color;
  const rgb = /^#?[0-9a-f]{6}$/i.test(color) ? hexToRgb(color) : null;
  if (!rgb) throw new Error(`"${color}" is not a color. Write it as "#rrggbb".`);
  return directColor(...rgb);
}

/** A colour as red, green and blue, read the way the canvas draws it in this role. */
export function toRgb(plate: Plate, color: ColorInput, role: "fg" | "bg" = "fg"): Rgb {
  return hexToRgb(resolveColor(toColorRef(color), plateTheme(plate), role, plate.defaultColors));
}

/** A colour as "#rrggbb", as the canvas draws it in this role. */
export function toHexString(plate: Plate, color: ColorInput, role: "fg" | "bg" = "fg"): string {
  return resolveColor(toColorRef(color), plateTheme(plate), role, plate.defaultColors);
}

function blend(a: Rgb, b: Rgb, t: number): ColorRef {
  const u = Math.max(0, Math.min(1, t));
  return directColor(
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  );
}

/** The colour `t` of the way from `a` to `b`, as a direct colour. */
export function mixColors(plate: Plate, a: ColorInput, b: ColorInput, t: number): ColorRef {
  return blend(toRgb(plate, a), toRgb(plate, b), t);
}

/** The colour `t` of the way along evenly spaced stops, as a direct colour. */
export function gradientColor(plate: Plate, stops: readonly ColorInput[], t: number): ColorRef {
  if (stops.length === 0) throw new Error("A gradient needs at least one color.");
  if (stops.length === 1) return toColorRef(stops[0]!);
  const along = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(along));
  return mixColors(plate, stops[index]!, stops[index + 1]!, along - index);
}

/** What a cell shows: its glyph, and the colours it reads as. */
export interface Shown {
  char: string;
  /** The ink, with reverse taken into account. Never transparent. */
  fg: ColorRef;
  /** The paper behind it, with reverse taken into account. Never transparent. */
  bg: ColorRef;
  /** The colour of the top half of the cell, as a half block would need it. */
  top: ColorRef;
  /** The colour of the bottom half. */
  bottom: ColorRef;
  /** The one colour the whole cell reads as from a distance: ink and paper mixed by how much is inked. */
  tone: ColorRef;
}

/**
 * What a flattened cell looks like. Transparent has already been settled
 * by the flattening; what is left is how the glyph divides the cell
 * between ink and paper.
 */
export function describeShown(plate: Plate, cell: Cell): Shown {
  const reversed = ((cell.attrs ?? 0) & ATTR_REVERSE) !== 0;
  const ink = reversed ? cell.bg : cell.fg;
  const paper = reversed ? cell.fg : cell.bg;
  // Anything still transparent has the background under it.
  const fg = ink === COLOR_INHERIT ? -1 : ink;
  const bg = paper === COLOR_INHERIT ? -1 : paper;
  const coverage = COVERAGE[cell.char] ?? 0;
  const tone =
    coverage === 0
      ? bg
      : coverage === 1
        ? fg
        : blend(toRgb(plate, bg, "bg"), toRgb(plate, fg, "fg"), coverage);
  const half = (inkTop: boolean): ColorRef => {
    if (cell.char === "▀") return inkTop ? fg : bg;
    if (cell.char === "▄") return inkTop ? bg : fg;
    return tone;
  };
  return { char: cell.char, fg, bg, top: half(true), bottom: half(false), tone };
}
