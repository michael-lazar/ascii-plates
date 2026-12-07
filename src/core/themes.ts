/**
 * Color themes.
 *
 * Slots follow ANSI order -- 0-7 normal, 8-15 bright -- so a palette index
 * maps straight onto an SGR code when exporting ANSI.
 *
 * Each theme also names two default colours: what a plate's paper and
 * ink start as. The theme sets them when it is chosen, and the plate keeps
 * them from then on. Each is a colour of its own; the built-in themes
 * below name a slot for brevity, and that slot's colour is copied in.
 */

import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  extendedHex,
  isIndexedColor,
  isPaletteIndex,
  PALETTE_SIZE,
  type Theme,
  toDefaultColor,
} from "@/core/colors";
import { marked } from "@/core/marks";

export const PALETTE_SLOT_NAMES: readonly string[] = [
  "Black",
  "Red",
  "Green",
  "Yellow",
  "Blue",
  "Magenta",
  "Cyan",
  "White",
  "Bright Black",
  "Bright Red",
  "Bright Green",
  "Bright Yellow",
  "Bright Blue",
  "Bright Magenta",
  "Bright Cyan",
  "Bright White",
];

const BUILT_IN_THEMES: readonly Theme[] = [
  {
    id: "ink",
    name: "Ink",
    // Black on white, like a printed plate.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#8b1a1a", "#1a6b2a", "#8a6d00", "#1a3a8b", "#6b1a6b", "#1a6b6b", "#b0b0b0",
      "#5a5a5a", "#c23b3b", "#2f9e4a", "#c2a01e", "#3a5fc2", "#9e3b9e", "#2f9e9e", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
  },
  {
    id: "vga",
    name: "VGA",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#aa0000", "#00aa00", "#aa5500", "#0000aa", "#aa00aa", "#00aaaa", "#aaaaaa",
      "#555555", "#ff5555", "#55ff55", "#ffff55", "#5555ff", "#ff55ff", "#55ffff", "#ffffff",
    ],
    defaultColors: { fg: 7, bg: 0 },
  },
  {
    id: "xterm",
    name: "XTerm",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#cd0000", "#00cd00", "#cdcd00", "#0000ee", "#cd00cd", "#00cdcd", "#e5e5e5",
      "#7f7f7f", "#ff0000", "#00ff00", "#ffff00", "#5c5cff", "#ff00ff", "#00ffff", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
  },
  {
    id: "monokai",
    name: "Monokai",
    // Monokai was an editor theme with no sixteen of its own. These are
    // the original 2006 colours as Monokai Pro's Classic iTerm2 scheme
    // has them: the bright row repeats the normal one but for the grey,
    // and orange holds the Blue slot, as the scheme has it.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#272822", "#f92672", "#a6e22e", "#e6db74", "#fd971f", "#ae81ff", "#66d9ef", "#fdfff1",
      "#6e7066", "#f92672", "#a6e22e", "#e6db74", "#fd971f", "#ae81ff", "#66d9ef", "#fdfff1",
    ],
    defaultColors: { fg: 7, bg: 0 },
  },
  // The five below are pixel-art and hardware palettes from Lospec
  // (https://lospec.com/palette-list), which order their colours as the
  // artist did and name no paper or ink. Each is arranged into ANSI
  // order by hand, every colour placed once: the darkest in Black, the
  // lightest in Bright White, the rest by the hue nearest the slot's.
  // Where a palette has no colour for a slot, the comment says what
  // stands in.
  {
    id: "c64",
    name: "Commodore 64",
    // The VIC-II's sixteen, as Lospec's "Commodore 64" has them. Orange
    // stands in for Bright Magenta and the light grey for Bright Cyan.
    // Light blue on blue, as the machine booted.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#9f4e44", "#5cab5e", "#6d5412", "#50459b", "#a057a3", "#6abfc6", "#898989",
      "#626262", "#cb7e75", "#9ae29b", "#c9d487", "#887ecb", "#a1683c", "#adadad", "#ffffff",
    ],
    defaultColors: { fg: 12, bg: 4 },
  },
  {
    id: "mac2",
    name: "Macintosh II",
    // Apple's sixteen from 1987, as Lospec's "Macintosh II". No cyan: the
    // dark grey and the tan stand in. Black on white, as the Mac was.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#dc0000", "#006500", "#653600", "#0000ca", "#360097", "#454545", "#b9b9b9",
      "#868686", "#ff6500", "#00a800", "#ffff00", "#0097ff", "#ff0097", "#976536", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
  },
  {
    id: "pico8",
    name: "PICO-8",
    // Lexaloffle's fantasy console, from https://lospec.com/palette-list/pico-8.
    // Its own order is eight darks then eight brights. No cyan: the
    // lavender and the peach stand in.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#ab5236", "#008751", "#ffa300", "#1d2b53", "#7e2553", "#83769c", "#c2c3c7",
      "#5f574f", "#ff004d", "#00e436", "#ffec27", "#29adff", "#ff77a8", "#ffccaa", "#fff1e8",
    ],
    defaultColors: { fg: 15, bg: 0 },
  },
  {
    id: "sweetie16",
    name: "Sweetie 16",
    // GrafxKid's, the most downloaded sixteen on Lospec
    // (https://lospec.com/palette-list/sweetie-16). Five greys and
    // eleven colours: the navy grey stands in for Yellow, the sky blue
    // for Bright Magenta.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#1a1c2c", "#b13e53", "#38b764", "#333c57", "#29366f", "#5d275d", "#257179", "#94b0c2",
      "#566c86", "#ef7d57", "#a7f070", "#ffcd75", "#3b5dc9", "#41a6f6", "#73eff7", "#f4f4f4",
    ],
    defaultColors: { fg: 15, bg: 0 },
  },
  {
    id: "islandjoy16",
    name: "Island Joy 16",
    // Kerrie Lake's, from https://lospec.com/palette-list/island-joy-16.
    // No black: the paper is its violet. The peach stands in for White
    // and the khaki for Bright Black.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#393457", "#cb4d68", "#5bb361", "#f99252", "#606c81", "#6a3771", "#1e8875", "#f7b69e",
      "#9b9c82", "#c92464", "#a1e55a", "#f7e476", "#11adc1", "#f48cb6", "#6df7c1", "#ffffff",
    ],
    defaultColors: { fg: 15, bg: 0 },
  },
  {
    id: "grayscale",
    name: "Grayscale",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#222222", "#333333", "#444444", "#555555", "#666666", "#777777", "#888888",
      "#999999", "#aaaaaa", "#bbbbbb", "#cccccc", "#dddddd", "#eeeeee", "#f5f5f5", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
  },
];

/** The built-in themes, each default colour copied out of the slot it names. */
export const THEMES: readonly Theme[] = BUILT_IN_THEMES.map((theme) => ({
  ...theme,
  defaultColors: {
    fg: toDefaultColor(theme.defaultColors.fg, theme.palette)!,
    bg: toDefaultColor(theme.defaultColors.bg, theme.palette)!,
  },
}));

export const DEFAULT_THEME_ID = "ink";

const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export function getTheme(id: string): Theme {
  return THEME_BY_ID.get(id) ?? THEME_BY_ID.get(DEFAULT_THEME_ID)!;
}

/**
 * A theme someone saved, as opposed to one of the built-in ones above.
 *
 * Its id is its name behind a prefix, so a plate that names one says what
 * it was called even on a machine that has never had it, and so no name
 * can collide with a built-in id.
 */
const USER_THEME_PREFIX = "user:";

export function userThemeId(name: string): string {
  return `${USER_THEME_PREFIX}${name}`;
}

export function isBuiltInTheme(id: string): boolean {
  return THEME_BY_ID.has(id);
}

/** A theme by id among the built-in ones and the saved ones, or undefined. */
export function findTheme(id: string, saved: readonly Theme[]): Theme | undefined {
  return THEME_BY_ID.get(id) ?? saved.find((theme) => theme.id === id);
}

/** What a theme id is called, whether or not the theme is to hand. */
export function themeName(id: string): string {
  const builtIn = THEME_BY_ID.get(id);
  if (builtIn) return builtIn.name;
  return id.startsWith(USER_THEME_PREFIX) ? id.slice(USER_THEME_PREFIX.length) : id;
}

/**
 * A theme's colours without the theme: the sixteen and the default pair.
 * What the Theme Browser holds while it changes a theme the document is
 * not using, and hands to the store to save or use.
 */
export interface ThemeColors {
  readonly palette: readonly string[];
  readonly defaultColors: DefaultColors;
}

/** True when two sets of theme colours are the same. */
export function sameColors(a: ThemeColors, b: ThemeColors): boolean {
  return (
    a.defaultColors.fg === b.defaultColors.fg &&
    a.defaultColors.bg === b.defaultColors.bg &&
    samePalette(a.palette, b.palette)
  );
}

/** True when two palettes are the same sixteen colours. */
export function samePalette(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((color, i) => color.toLowerCase() === b[i]!.toLowerCase());
}

/**
 * How a plate's colours stand against the theme it names.
 *
 * A plate carries its own sixteen colours and its own default colours, so it
 * can differ from the theme it started as, and it can name a theme this
 * machine does not have -- one deleted since, or saved somewhere else.
 * The pair counts: a theme saves it, so a plate whose pair has moved is
 * as modified as one whose palette has.
 */
export type ThemeStatus = "clean" | "modified" | "unsaved";

export function themeStatus(
  themeId: string,
  palette: readonly string[],
  defaultColors: DefaultColors,
  saved: readonly Theme[],
): ThemeStatus {
  const theme = findTheme(themeId, saved);
  if (!theme) return "unsaved";
  const sameDefaultColors =
    theme.defaultColors.fg === defaultColors.fg && theme.defaultColors.bg === defaultColors.bg;
  return sameDefaultColors && samePalette(theme.palette, palette) ? "clean" : "modified";
}

/**
 * The theme's name as the panel's list shows it, with how the plate
 * stands to it: "Ink · edited" when its colours have moved, and
 * "Harbor · not saved" when the theme is not on this machine.
 */
export function themeLabel(
  themeId: string,
  palette: readonly string[],
  defaultColors: DefaultColors,
  saved: readonly Theme[],
): string {
  const status = themeStatus(themeId, palette, defaultColors, saved);
  const name = themeName(themeId);
  if (status === "modified") return marked(name, ["edited"]);
  return status === "unsaved" ? marked(name, ["not saved"]) : name;
}

/** Sixteen "#rrggbb" entries, or null for anything else. */
export function readPalette(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length !== PALETTE_SIZE) return null;
  const palette: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !/^#[0-9a-fA-F]{6}$/.test(entry)) return null;
    palette.push(entry.toLowerCase());
  }
  return palette;
}

/**
 * What a colour is called, for a tooltip or a readout: a palette colour,
 * Default and Transparent by name, one from the 256-colour table by its
 * ANSI number, and a true colour by its hex. The number rather than the
 * hex, so the two kinds can be told apart: one exports as itself, the
 * other as RGB.
 */
export function colorName(color: ColorRef): string {
  if (color === COLOR_DEFAULT) return "Default";
  if (color === COLOR_INHERIT) return "Transparent";
  if (isPaletteIndex(color)) return PALETTE_SLOT_NAMES[color]!;
  if (isIndexedColor(color)) return `ANSI ${color}`;
  return extendedHex(color) ?? "Unknown";
}
