/**
 * Every character the app draws itself where the document asks it to
 * (`FontSpec.blocks`), rather than leaving it to the font: the block
 * elements and the shades, the sextants, octants and eighths, the
 * box-drawing rules, the wedges and corner triangles, and braille.
 *
 * The set is the one terminals agree on. The block elements, the
 * sextants and the octants are rectangles of the cell (see `blocks.ts`),
 * the shades a dither; the rest are shapes measured in the shades' dots
 * (see `cellShapes.ts`).
 */

import { isBlockOrShade } from "@/render/blocks";
import { boxShapes, isBoxDrawing } from "@/render/boxes";
import { brailleShapes, isBraille } from "@/render/braille";
import type { CellDots, CellShape } from "@/render/cellShapes";
import { isWedge, wedgeShapes } from "@/render/wedges";

/** Whether the app can draw this character itself. Whether it does is the document's choice. */
export function isDrawnByApp(char: string): boolean {
  return isBlockOrShade(char) || isBoxDrawing(char) || isWedge(char) || isBraille(char);
}

/**
 * The shapes a box-drawing, wedge or braille character is drawn as, or
 * null for one that is not any of those (the blocks and shades included,
 * which have their own tables).
 */
export function cellShapes(char: string, cell: CellDots): CellShape[] | null {
  return boxShapes(char, cell) ?? wedgeShapes(char, cell) ?? brailleShapes(char, cell);
}
