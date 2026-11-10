/**
 * Color themes.
 *
 * Slots follow ANSI order -- 0-7 normal, 8-15 bright -- so a palette index
 * maps straight onto an SGR code when exporting ANSI.
 *
 * Each theme also names a ground: the two slots a plate's paper and ink
 * start as. A theme used to carry those as colours of its own, outside
 * the palette, and a plate could defer to them with a third kind of
 * colour reference. Now the theme sets the ground when it is chosen, and
 * the ground is two ordinary slots from then on.
 */

import type { Theme } from "@/core/colors";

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
    ground: { fg: 0, bg: 15 },
  },
  {
    id: "vga",
    name: "VGA",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#aa0000", "#00aa00", "#aa5500", "#0000aa", "#aa00aa", "#00aaaa", "#aaaaaa",
      "#555555", "#ff5555", "#55ff55", "#ffff55", "#5555ff", "#ff55ff", "#55ffff", "#ffffff",
    ],
    ground: { fg: 7, bg: 0 },
  },
  {
    id: "xterm",
    name: "xterm",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#cd0000", "#00cd00", "#cdcd00", "#0000ee", "#cd00cd", "#00cdcd", "#e5e5e5",
      "#7f7f7f", "#ff0000", "#00ff00", "#ffff00", "#5c5cff", "#ff00ff", "#00ffff", "#ffffff",
    ],
    ground: { fg: 0, bg: 15 },
  },
  {
    id: "terminal",
    name: "Terminal",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#c23621", "#25bc24", "#adad27", "#492ee1", "#d338d3", "#33bbc8", "#cbcccd",
      "#818383", "#fc391f", "#31e722", "#eaec23", "#5833ff", "#f935f8", "#14f0f0", "#e9ebeb",
    ],
    ground: { fg: 0, bg: 15 },
  },
  {
    id: "grayscale",
    name: "Grayscale",
    // biome-ignore format: palette rows read better 8-up
    palette: [
      "#000000", "#222222", "#333333", "#444444", "#555555", "#666666", "#777777", "#888888",
      "#999999", "#aaaaaa", "#bbbbbb", "#cccccc", "#dddddd", "#eeeeee", "#f5f5f5", "#ffffff",
    ],
    ground: { fg: 0, bg: 15 },
  },
];

export const DEFAULT_THEME_ID = "ink";

const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));

export function getTheme(id: string): Theme {
  return THEME_BY_ID.get(id) ?? THEME_BY_ID.get(DEFAULT_THEME_ID)!;
}
