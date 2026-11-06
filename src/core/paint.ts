/**
 * Cell-level editing: brush, line, fill, stamp, erase.
 *
 * Every write goes through a Transaction so a whole stroke commits as one
 * undo step, and every write is gated on the layer's lock, the layer's mask
 * and the active selection.
 */

import type { Rect } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import {
  anchorX,
  type Cell,
  cellWidth,
  copyRegion,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  inBounds,
  WIDE_CONT,
} from "@/core/grid";
import type { Transaction } from "@/core/history";
import type { LayerId } from "@/core/layer";
import { maskAllows } from "@/core/layer";
import { findLayer, type Plate } from "@/core/plate";
import { linePoints, type Selection, selectionContains } from "@/core/selection";

export const ERASED: Cell = { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT };

/** How a stamped grid combines with what is already on the layer. */
export type PasteMode = "over" | "transparent" | "under";

export interface PaintContext {
  plate: Plate;
  layerId: LayerId;
  selection: Selection | null;
}

/** True when a cell may be written: in bounds, inside the selection, unmasked. */
export function canPaint(ctx: PaintContext, x: number, y: number): boolean {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer || layer.locked || !inBounds(layer.grid, x, y)) return false;
  if (!maskAllows(layer, x, y)) return false;
  return selectionContains(ctx.selection, x, y);
}

/**
 * Write one cell.
 *
 * A double-width grapheme needs both of its columns to be paintable, so it
 * is refused rather than half-written when the selection clips it.
 */
export function paintCell(
  tx: Transaction,
  ctx: PaintContext,
  x: number,
  y: number,
  cell: Cell,
): boolean {
  if (!canPaint(ctx, x, y)) return false;
  if (cellWidth(cell.char) === 2 && !canPaint(ctx, x + 1, y)) return false;
  return tx.setCell(ctx.layerId, x, y, cell);
}

/**
 * Erase the grapheme covering a cell, including its other half.
 * Returns false when there was nothing there to erase.
 */
export function eraseCell(tx: Transaction, ctx: PaintContext, x: number, y: number): boolean {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return false;
  const ax = anchorX(layer.grid, x, y);
  if (!canPaint(ctx, ax, y)) return false;

  const current = getCell(layer.grid, ax, y);
  if (current.char === EMPTY && current.fg === COLOR_INHERIT && current.bg === COLOR_INHERIT) {
    return false;
  }
  return tx.setCell(ctx.layerId, ax, y, ERASED);
}

/**
 * Paint a sequence of cells, stepping over the columns a wide grapheme
 * already covers.
 *
 * Without this, dragging a double-width brush would stamp at every column
 * and each stamp would detach the one before it, leaving only the last.
 * `cellFor` is consulted per position, so a stroke that only changes colour
 * can keep whatever character it passes over.
 */
export function paintRun(
  tx: Transaction,
  ctx: PaintContext,
  points: ReadonlyArray<{ x: number; y: number }>,
  cellFor: (x: number, y: number) => Cell,
): number {
  let painted = 0;
  let lastX = Number.NEGATIVE_INFINITY;
  let lastY = Number.NaN;

  for (const p of points) {
    // Skip positions still covered by the previous glyph on this row.
    if (p.y === lastY && p.x < lastX) continue;

    const cell = cellFor(p.x, p.y);
    if (!paintCell(tx, ctx, p.x, p.y, cell)) continue;
    painted++;
    lastX = p.x + cellWidth(cell.char);
    lastY = p.y;
  }
  return painted;
}

/** Paint a straight run of cells between two points. */
export function paintLine(
  tx: Transaction,
  ctx: PaintContext,
  from: { x: number; y: number },
  to: { x: number; y: number },
  cell: Cell,
): void {
  paintRun(tx, ctx, linePoints(from.x, from.y, to.x, to.y), () => cell);
}

export function eraseLine(
  tx: Transaction,
  ctx: PaintContext,
  from: { x: number; y: number },
  to: { x: number; y: number },
): void {
  for (const p of linePoints(from.x, from.y, to.x, to.y)) {
    eraseCell(tx, ctx, p.x, p.y);
  }
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.char === b.char && a.fg === b.fg && a.bg === b.bg;
}

/**
 * The contiguous run of cells identical to the one at (x, y).
 * Returned as a list of positions in row-major order.
 */
function fillRegion(
  ctx: PaintContext,
  grid: Grid,
  x: number,
  y: number,
): Array<{ x: number; y: number }> {
  const target = getCell(grid, x, y);
  const seen = new Uint8Array(grid.width * grid.height);
  const stack: number[] = [y * grid.width + x];
  const found: number[] = [];

  while (stack.length > 0) {
    const index = stack.pop()!;
    if (seen[index] !== 0) continue;
    seen[index] = 1;

    const px = index % grid.width;
    const py = (index - px) / grid.width;
    if (!canPaint(ctx, px, py)) continue;
    if (!sameCell(getCell(grid, px, py), target)) continue;

    found.push(index);
    if (px > 0) stack.push(index - 1);
    if (px + 1 < grid.width) stack.push(index + 1);
    if (py > 0) stack.push(index - grid.width);
    if (py + 1 < grid.height) stack.push(index + grid.width);
  }

  // Row-major order so the stride logic can step along each row in turn.
  found.sort((a, b) => a - b);
  return found.map((index) => ({ x: index % grid.width, y: Math.floor(index / grid.width) }));
}

/**
 * Flood fill the contiguous run of identical cells containing (x, y).
 *
 * Matching is against the active layer's own cells, not the composite, so
 * fill replaces what you can actually edit. A double-width fill character
 * steps two columns at a time, leaving odd trailing columns untouched
 * rather than half-covered.
 */
export function floodFill(
  tx: Transaction,
  ctx: PaintContext,
  x: number,
  y: number,
  cell: Cell,
): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer || !canPaint(ctx, x, y)) return 0;
  if (sameCell(getCell(layer.grid, x, y), cell)) return 0;

  const region = fillRegion(ctx, layer.grid, x, y);
  return paintRun(tx, ctx, region, () => cell);
}

/** Erase every selected cell on the layer. */
export function eraseSelection(tx: Transaction, ctx: PaintContext, bounds?: Rect): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return 0;
  const area = bounds ?? { x: 0, y: 0, width: layer.grid.width, height: layer.grid.height };
  let erased = 0;
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      if (getCell(layer.grid, x, y).char === WIDE_CONT) continue;
      if (eraseCell(tx, ctx, x, y)) erased++;
    }
  }
  return erased;
}

/**
 * Stamp a grid onto the layer at an offset.
 *
 * `over` writes every source cell including its blanks, so the stamp lands
 * as a solid rectangle. `transparent` skips blank source cells. `under`
 * writes only where the destination has no grapheme of its own.
 */
export function stampGrid(
  tx: Transaction,
  ctx: PaintContext,
  source: Grid,
  offsetX: number,
  offsetY: number,
  mode: PasteMode,
): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return 0;
  let written = 0;

  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const cell = getCell(source, x, y);
      if (cell.char === WIDE_CONT) continue; // the anchor writes both columns

      const dx = offsetX + x;
      const dy = offsetY + y;
      const blankSource = cell.char === EMPTY && cell.bg === COLOR_INHERIT;

      if (mode === "transparent" && blankSource) continue;
      if (mode === "under" && getCell(layer.grid, dx, dy).char !== EMPTY) continue;
      if (paintCell(tx, ctx, dx, dy, cell)) written++;
    }
  }
  return written;
}

/** Lift the selected cells of a layer into a standalone grid. */
export function copySelection(plate: Plate, layerId: LayerId, selection: Selection): Grid {
  const layer = findLayer(plate, layerId);
  if (!layer) return createGrid(0, 0);

  const bounds = selection.bounds;
  const out = copyRegion(layer.grid, bounds.x, bounds.y, bounds.width, bounds.height);
  // Drop anything the stencil excludes, so a lasso copy is not a bounding box.
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      if (selectionContains(selection, bounds.x + x, bounds.y + y)) continue;
      const i = y * out.width + x;
      out.chars[i] = EMPTY;
      out.fg[i] = COLOR_INHERIT;
      out.bg[i] = COLOR_INHERIT;
    }
  }
  return out;
}

/** The composited cell under the dropper, used to pick up char and colors. */
export function sampleCell(composited: Grid, x: number, y: number): Cell | null {
  if (!inBounds(composited, x, y)) return null;
  const ax = anchorX(composited, x, y);
  return getCell(composited, ax, y);
}
