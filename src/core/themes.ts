/**
 * Color themes.
 *
 * Slots follow ANSI order -- 0-7 normal, 8-15 bright -- so a palette index
 * maps straight onto an SGR code when exporting ANSI.
 *
 * Each theme also names two default colours: the slots a plate's paper
 * and ink start as. A theme used to carry those as colours of its own,
 * outside the palette, and a plate could defer to them with a third kind
 * of colour reference. Now the theme sets them when it is chosen, and
 * they are two ordinary slots from then on.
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
} from "@/core/colors";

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

export const THEMES: readonly Theme[] = [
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
    name: "xterm",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#cd0000", "#00cd00", "#cdcd00", "#0000ee", "#cd00cd", "#00cdcd", "#e5e5e5",
      "#7f7f7f", "#ff0000", "#00ff00", "#ffff00", "#5c5cff", "#ff00ff", "#00ffff", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
  },
  {
    id: "terminal",
    name: "Terminal",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#c23621", "#25bc24", "#adad27", "#492ee1", "#d338d3", "#33bbc8", "#cbcccd",
      "#818383", "#fc391f", "#31e722", "#eaec23", "#5833ff", "#f935f8", "#14f0f0", "#e9ebeb",
    ],
    defaultColors: { fg: 0, bg: 15 },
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

export const DEFAULT_THEME_ID = "ink";

const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export function getTheme(id: string): Theme {
  return THEME_BY_ID.get(id) ?? THEME_BY_ID.get(DEFAULT_THEME_ID)!;
}

/**
 * A theme someone saved, as opposed to one of the five above.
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

/** The theme's name as the panel shows it, with how the plate stands to it. */
export function themeLabel(
  themeId: string,
  palette: readonly string[],
  defaultColors: DefaultColors,
  saved: readonly Theme[],
): string {
  const status = themeStatus(themeId, palette, defaultColors, saved);
  const name = themeName(themeId);
  if (status === "modified") return `${name} (modified)`;
  return status === "unsaved" ? `${name} (not saved)` : name;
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
