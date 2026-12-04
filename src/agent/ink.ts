/**
 * Where a glyph's ink sits in its cell, read off a picture of it.
 *
 * The page draws the character the way the canvas does, dark on white,
 * with a clear cell all round it so ink that spills past the cell's
 * edges is drawn too, and hands the pixels here. Kept apart from the
 * drawing so it can be checked without a page.
 */

import type { Pixels } from "./referencePixels";

/** How dark a pixel must be, 0 white to 1 black, to count as ink in the box. */
const INK_THRESHOLD = 0.35;

/** How dark a bitmap sample must be on average to be drawn as ink. */
const SAMPLE_THRESHOLD = 0.3;

/** Bitmap samples across one column of the cell. */
export const SAMPLES_PER_COLUMN = 8;

/** The edges of the ink, as fractions of the cell: 0 its left or top edge, 1 its right or bottom. */
export interface InkBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Ink {
  /** Null for a character that leaves the cell blank. */
  box: InkBox | null;
  /** How much of the cell is inked, 0 to 1. */
  cover: number;
  /** Whether any ink falls outside the cell. */
  spills: boolean;
  /** The cell as rows of `#` for ink and `.` for none, when asked for. */
  bitmap?: string[];
}

/** Where the cell is in the picture, in pixels. */
export interface CellArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Measure the ink in a picture of one character.
 *
 * `cell` is the box the character was laid in: one column, or two for a
 * wide character. Fractions are of that box, so a wide character's box
 * runs across both its columns.
 */
export function measureInk(
  pixels: Pixels,
  cell: CellArea,
  options: { bitmap?: boolean; span?: 1 | 2 } = {},
): Ink {
  const { width, height, data } = pixels;
  const darkness = new Float32Array(width * height);
  for (let i = 0; i < darkness.length; i++) {
    const r = data[i * 4]!;
    const g = data[i * 4 + 1]!;
    const b = data[i * 4 + 2]!;
    const a = data[i * 4 + 3]! / 255;
    // Over white, which is what the paper was.
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
    darkness[i] = 1 - lum / 255;
  }

  const x0 = Math.round(cell.x);
  const y0 = Math.round(cell.y);
  const x1 = Math.round(cell.x + cell.width);
  const y1 = Math.round(cell.y + cell.height);

  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let inside = 0;
  let spills = false;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = darkness[y * width + x]!;
      const within = x >= x0 && x < x1 && y >= y0 && y < y1;
      if (within) inside += dark;
      if (dark < INK_THRESHOLD) continue;
      if (!within) spills = true;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }

  const area = Math.max(1, (x1 - x0) * (y1 - y0));
  const ink: Ink = {
    box:
      right > left
        ? {
            left: round((left - cell.x) / cell.width),
            top: round((top - cell.y) / cell.height),
            right: round((right - cell.x) / cell.width),
            bottom: round((bottom - cell.y) / cell.height),
          }
        : null,
    cover: round(inside / area),
    spills,
  };
  if (options.bitmap) ink.bitmap = sampleBitmap(darkness, width, cell, options.span ?? 1);
  return ink;
}

/**
 * The cell at a few samples a column, each sample about square: eight
 * across a column, and as many down as keep that pitch.
 */
function sampleBitmap(
  darkness: Float32Array,
  width: number,
  cell: CellArea,
  span: 1 | 2,
): string[] {
  const columns = SAMPLES_PER_COLUMN * span;
  const pitch = cell.width / columns;
  const rows = Math.max(1, Math.round(cell.height / pitch));
  const out: string[] = [];
  for (let row = 0; row < rows; row++) {
    let line = "";
    const sy0 = Math.floor(cell.y + (row * cell.height) / rows);
    const sy1 = Math.max(sy0 + 1, Math.floor(cell.y + ((row + 1) * cell.height) / rows));
    for (let column = 0; column < columns; column++) {
      const sx0 = Math.floor(cell.x + column * pitch);
      const sx1 = Math.max(sx0 + 1, Math.floor(cell.x + (column + 1) * pitch));
      let sum = 0;
      for (let y = sy0; y < sy1; y++) {
        for (let x = sx0; x < sx1; x++) sum += darkness[y * width + x] ?? 0;
      }
      line += sum / ((sy1 - sy0) * (sx1 - sx0)) >= SAMPLE_THRESHOLD ? "#" : ".";
    }
    out.push(line);
  }
  return out;
}
