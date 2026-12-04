/**
 * What the Font Browser draws a font with: the strip in each row of its
 * list, the sample on its first tab, and the changes it makes to a grid
 * before drawing it.
 */

import type { ColorRef } from "@/core/colors";
import { type CellAttrs, cloneGrid, EMPTY, type Grid, isWideCont } from "@/core/grid";
import { textToGrid } from "@/core/transfer";
import { withAmbiguousWidth } from "@/core/unicode";

/**
 * A row's strip: letters, digits and the shades, set as text in the font
 * itself. It had a box joint and an arrow as well; as text those are not
 * on the cell grid, so they showed a join the canvas would not draw, and
 * the sample is where lines are judged.
 */
export const FONT_STRIP = "AaBbCc 123 ░▒▓█";

/**
 * The sample: a little of each kind of character a drawing is made of.
 *
 * The three lines of text keep two columns, each as wide as the boxes
 * under them, so the whole stands as one block. Then four panes of
 * drawing characters, in a light box, a double one and a rounded one, to
 * show whether the lines meet and how the shades read. The last line is
 * wide characters and ones few fonts have, which another font draws.
 */
const SAMPLE_LINES = [
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789",
  "abcdefghijklmnopqrstuvwxyz !?@#$%&*+=",
  "0O 1lI| 5S 2Z `'\" .,:;-_~^ ()[]{}<>/\\",
  "",
  "┌───────┬───────┐ ╔═══════╗ ╭───────╮",
  "│ ░▒▓█▓ │ ▁▂▃▄▅ │ ║ ▀▄▌▐█ ║ │ ←↑→↓↔ │",
  "├───────┼───────┤ ╠═══════╣ │ ●○◆◇■ │",
  "│ ▖▗▘▝▚ │ ⣿⡇⠶⠒⣀ │ ║ ◢◣◤◥▲ ║ │ ★☆♥♦♪ │",
  "└───────┴───────┘ ╚═══════╝ ╰───────╯",
  "",
  "日本語 カタカナ αβγ ДЖЯ 🬀🬗🬛🭀 ✓✗",
] as const;

/**
 * The sample as a grid, with a cell of room on every side.
 *
 * Laid out with ambiguous characters one cell wide whatever the document
 * has them as: the boxes are set by hand, a column to a character.
 */
export function sampleGrid(): Grid {
  // Every line ends in a newline, the blank one under the sample too.
  const text = ["", ...SAMPLE_LINES.map((line) => ` ${line} `), ""]
    .map((line) => `${line}\n`)
    .join("");
  return withAmbiguousWidth(1, () => textToGrid(text));
}

/**
 * A grid as the Font Browser shows it: every character in the styles
 * asked for, and the ones `missing` picks out in `mark`.
 *
 * The grid given is left as it was.
 */
export function previewGrid(
  grid: Grid,
  attrs: CellAttrs,
  missing: ((char: string) => boolean) | null,
  mark: ColorRef,
): Grid {
  if (attrs === 0 && !missing) return grid;
  const out = cloneGrid(grid);
  for (let i = 0; i < out.chars.length; i++) {
    const char = out.chars[i]!;
    if (char === EMPTY || isWideCont(char)) continue;
    out.attrs[i] = out.attrs[i]! | attrs;
    if (missing?.(char)) out.fg[i] = mark;
  }
  return out;
}
