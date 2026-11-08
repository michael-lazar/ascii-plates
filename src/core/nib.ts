/**
 * The nib a tool draws with.
 *
 * A size is a square block of cells, N across and N down, centred on the
 * cell under the pointer. Square in cells rather than on screen: a nib is a
 * footprint, not a drawn shape, and "three cells across" is the thing being
 * chosen. Size 1 is the single cell every tool used to write, and it stays
 * exactly that -- the run is handed back untouched, in the order it came.
 */

import type { Rect } from "@/core/border";
import { linePoints } from "@/core/selection";

export const MIN_TOOL_SIZE = 1;
export const MAX_TOOL_SIZE = 16;

/**
 * The sizes a nib is offered at.
 *
 * Not a sample of the range: it is the range. A wider nib is not a heavier
 * line here -- a cell holds one character, so widening it writes the same
 * character into more cells, which is a different job and a rarer one than
 * the thing a paint program's sixteen brush sizes are for. Nearly all of
 * the work this app is for is done at 1, and what is left is served by a
 * ladder short enough to be read at a glance.
 *
 * `clampToolSize` still guards the whole 1..16 range, so a size from
 * anywhere else -- an old session, a test -- is a legal nib rather than an
 * error. It simply has no button.
 */
export const TOOL_SIZES: readonly number[] = [1, 2, 3, 5, 8];

/**
 * The next size up or down the ladder, which is what the bracket keys walk.
 *
 * Only the sign of `direction` is read: the rungs are not evenly spaced,
 * so a step is one rung rather than a distance. A size that is not on the
 * ladder steps to the nearest rung the asked-for way, which means the keys
 * always move and never land behind where they started.
 */
export function stepToolSize(size: number, direction: number): number {
  const current = clampToolSize(size);
  if (direction === 0) return current;

  if (direction < 0) {
    const below = TOOL_SIZES.filter((rung) => rung < current);
    return below.at(-1) ?? TOOL_SIZES[0] ?? current;
  }
  const above = TOOL_SIZES.find((rung) => rung > current);
  return above ?? TOOL_SIZES.at(-1) ?? current;
}

interface Point {
  x: number;
  y: number;
}

export function clampToolSize(size: number): number {
  if (!Number.isFinite(size)) return MIN_TOOL_SIZE;
  return Math.max(MIN_TOOL_SIZE, Math.min(MAX_TOOL_SIZE, Math.round(size)));
}

/**
 * The nib's footprint, relative to the cell under the pointer.
 *
 * An even size cannot sit centred on one cell, so it leans down and to the
 * right -- the direction a glyph grows from its own anchor.
 */
export function nibRect(size: number): Rect {
  const across = clampToolSize(size);
  // Subtracted rather than negated: negating zero gives -0, which is a
  // strange thing for a rectangle to carry around.
  const start = 0 - Math.floor((across - 1) / 2);
  return { x: start, y: start, width: across, height: across };
}

/** How far the nib reaches from the cell it is centred on. */
export function nibReach(size: number): number {
  return clampToolSize(size) - 1;
}

/**
 * Widen a run of cells to the nib.
 *
 * Duplicates are dropped and the result comes back row-major, which is what
 * `paintRun` wants: it walks a row to skip the column a double-width glyph
 * already covers, and a run that wanders up and down defeats that.
 */
export function expandToNib(points: ReadonlyArray<Point>, size: number): Point[] {
  const across = clampToolSize(size);
  if (across === 1) return [...points];

  const rect = nibRect(across);
  const seen = new Set<string>();
  const out: Point[] = [];

  for (const point of points) {
    for (let dy = 0; dy < rect.height; dy++) {
      const y = point.y + rect.y + dy;
      for (let dx = 0; dx < rect.width; dx++) {
        const x = point.x + rect.x + dx;
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ x, y });
      }
    }
  }

  out.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  return out;
}

/**
 * The cells a straight stroke covers, nib and all.
 *
 * Shared by the gesture that paints a stroke and the preview that shows
 * one, so the two cannot drift apart.
 */
export function strokeCells(from: Point, to: Point, size: number): Point[] {
  return expandToNib(linePoints(from.x, from.y, to.x, to.y), size);
}
