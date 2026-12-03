/**
 * The braille patterns, U+2800 to U+28FF, as square dots on the grid the
 * shades are drawn on.
 *
 * Two columns of four, each dot about a quarter of the cell wide, at the
 * middles of the quarters across and the eighths down, so the dots stay
 * evenly spaced from one cell into the next. Placed by the cell's
 * unrounded size and in whole dots from its corner, so every cell has its
 * dots in the same places, whichever cells came out a pixel wider. Square, as Ghostty, kitty
 * and foot draw them, which suits a grid of square dots better than
 * rounding them would.
 */

import type { CellDots, CellShape } from "@/render/cellShapes";

const FIRST = 0x2800;
const LAST = 0x28ff;

/** Each bit of the pattern's offset from U+2800, as the column and row of its dot. */
const DOTS: readonly (readonly [number, number])[] = [
  [0, 0], // dot 1
  [0, 1], // dot 2
  [0, 2], // dot 3
  [1, 0], // dot 4
  [1, 1], // dot 5
  [1, 2], // dot 6
  [0, 3], // dot 7
  [1, 3], // dot 8
];

/** Whether the app draws this character as braille. */
export function isBraille(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return char.length === 1 && code >= FIRST && code <= LAST;
}

/** The dots a braille pattern is drawn as, or null for any other character. */
export function brailleShapes(char: string, cell: CellDots): CellShape[] | null {
  if (!isBraille(char)) return null;
  const pattern = char.codePointAt(0)! - FIRST;
  const side = Math.max(1, Math.round(cell.width / 4));
  const out: CellShape[] = [];
  DOTS.forEach(([column, row], bit) => {
    if (!(pattern & (1 << bit))) return;
    const x = Math.round(((column * 2 + 1) * cell.width) / 4 - side / 2);
    const y = Math.round(((row * 2 + 1) * cell.height) / 8 - side / 2);
    out.push({ rect: [x, y, side, side] });
  });
  return out;
}
