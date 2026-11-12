/**
 * Color themes.
 *
 * Slots follow ANSI order -- 0-7 normal, 8-15 bright -- so a palette index
 * maps straight onto an SGR code when exporting ANSI.
 *
 * Each theme also names two default colours: what a plate's paper and
 * ink start as. The theme sets them when it is chosen, and the plate keeps
 * them from then on. Each is a palette slot or a colour of its own, since
 * plenty of schemes put their paper outside the sixteen.
 */

import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  directFromHex,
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
    id: "cga",
    name: "CGA",
    // RGBI as the card sends it, so slot 3 is dark yellow. The IBM 5153
    // monitor turned that into the brown VGA keeps.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#aa0000", "#00aa00", "#aaaa00", "#0000aa", "#aa00aa", "#00aaaa", "#aaaaaa",
      "#555555", "#ff5555", "#55ff55", "#ffff55", "#5555ff", "#ff55ff", "#55ffff", "#ffffff",
    ],
    defaultColors: { fg: 7, bg: 0 },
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
    id: "windows",
    name: "Windows 3.1",
    // The sixteen Windows set the card to in place of DOS's, from 00, 80,
    // c0 and ff alone, and black on white as its windows were. HTML took
    // its sixteen colour names from these.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#800000", "#008000", "#808000", "#000080", "#800080", "#008080", "#c0c0c0",
      "#808080", "#ff0000", "#00ff00", "#ffff00", "#0000ff", "#ff00ff", "#00ffff", "#ffffff",
    ],
    defaultColors: { fg: 0, bg: 15 },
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
    id: "monokai",
    name: "Monokai",
    // Monokai was an editor theme with no sixteen of its own; these are
    // the base16 port's, the one terminals mostly take.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#272822", "#f92672", "#a6e22e", "#f4bf75", "#66d9ef", "#ae81ff", "#a1efe4", "#f8f8f2",
      "#75715e", "#f92672", "#a6e22e", "#f4bf75", "#66d9ef", "#ae81ff", "#a1efe4", "#f9f8f5",
    ],
    defaultColors: { fg: 7, bg: 0 },
  },
  {
    id: "dracula",
    name: "Dracula",
    // The paper is a shade lighter than slot 0, as the spec has it.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#21222c", "#ff5555", "#50fa7b", "#f1fa8c", "#bd93f9", "#ff79c6", "#8be9fd", "#f8f8f2",
      "#6272a4", "#ff6e6e", "#69ff94", "#ffffa5", "#d6acff", "#ff92df", "#a4ffff", "#ffffff",
    ],
    defaultColors: { fg: 7, bg: directFromHex("#282a36")! },
  },
  {
    id: "nord",
    name: "Nord",
    // Neither the paper (nord0) nor the ink (nord4) is one of the sixteen.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#3b4252", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#88c0d0", "#e5e9f0",
      "#4c566a", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#8fbcbb", "#eceff4",
    ],
    defaultColors: { fg: directFromHex("#d8dee9")!, bg: directFromHex("#2e3440")! },
  },
  {
    id: "papercolor",
    name: "PaperColor",
    // PaperColor Light, slot for slot as its author has it, though that is
    // not ANSI's order: the paper is slot 0, magenta is a grey and bright
    // green a pink.
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#eeeeee", "#af0000", "#008700", "#5f8700", "#0087af", "#878787", "#005f87", "#444444",
      "#bcbcbc", "#d70000", "#d70087", "#8700af", "#d75f00", "#d75f00", "#005faf", "#005f87",
    ],
    defaultColors: { fg: 7, bg: 0 },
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
