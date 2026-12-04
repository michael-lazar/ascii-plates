/**
 * Selections.
 *
 * Box select and lasso both produce the same thing -- a per-cell stencil --
 * so every operation downstream (move, delete, crop, paste-into) only has to
 * understand one shape.
 */

import type { Rect } from "@/core/border";

export interface Selection {
  width: number;
  height: number;
  /** Row-major 0/1 stencil, length width*height. */
  mask: Uint8Array;
  /** Tight bounding box of the set cells. */
  bounds: Rect;
}

export function selectionContains(selection: Selection | null, x: number, y: number): boolean {
  if (!selection) return true; // no selection means the whole canvas is editable
  if (x < 0 || y < 0 || x >= selection.width || y >= selection.height) return false;
  return selection.mask[y * selection.width + x] !== 0;
}

/** Recompute the bounding box; returns null when nothing is selected. */
export function computeBounds(mask: Uint8Array, width: number, height: number): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Wrap a stencil as a Selection, or null when it selects nothing. */
export function selectionFromMask(
  mask: Uint8Array,
  width: number,
  height: number,
): Selection | null {
  const bounds = computeBounds(mask, width, height);
  if (!bounds) return null;
  return { width, height, mask, bounds };
}

/** Clamp a rectangle to the canvas, returning null when it falls outside. */
function clampRect(rect: Rect, width: number, height: number): Rect | null {
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(width, rect.x + rect.width);
  const y1 = Math.min(height, rect.y + rect.height);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function rectSelection(rect: Rect, width: number, height: number): Selection | null {
  const clamped = clampRect(rect, width, height);
  if (!clamped) return null;
  const mask = new Uint8Array(width * height);
  for (let y = clamped.y; y < clamped.y + clamped.height; y++) {
    mask.fill(1, y * width + clamped.x, y * width + clamped.x + clamped.width);
  }
  return { width, height, mask, bounds: clamped };
}

export function selectAll(width: number, height: number): Selection {
  return {
    width,
    height,
    mask: new Uint8Array(width * height).fill(1),
    bounds: { x: 0, y: 0, width, height },
  };
}

/** Build a rectangle from two corner points, inclusive of both. */
/**
 * Every cell the selection leaves out, and none it takes in. Nothing
 * selected inverts to everything, and everything to nothing.
 */
export function invertSelection(
  selection: Selection | null,
  width: number,
  height: number,
): Selection | null {
  if (!selection) return selectAll(width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = selection.mask[i] === 0 ? 1 : 0;
  return selectionFromMask(mask, width, height);
}

export function rectFromPoints(ax: number, ay: number, bx: number, by: number): Rect {
  const x = Math.min(ax, bx);
  const y = Math.min(ay, by);
  return { x, y, width: Math.abs(ax - bx) + 1, height: Math.abs(ay - by) + 1 };
}

/** The box a run of points covers, such as a lasso's, or null before there are any. */
export function pointBounds(points: readonly { x: number; y: number }[]): Rect | null {
  const first = points[0];
  if (!first) return null;
  let minX = first.x;
  let maxX = first.x;
  let minY = first.y;
  let maxY = first.y;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  return rectFromPoints(minX, minY, maxX, maxY);
}

/**
 * Fill a closed polygon using the even-odd rule, sampling at cell centres.
 * This is what the lasso commits when the stroke closes.
 */
export function polygonSelection(
  points: ReadonlyArray<{ x: number; y: number }>,
  width: number,
  height: number,
): Selection | null {
  if (points.length < 3) return null;
  const mask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const cy = y + 0.5;
    const crossings: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!;
      const b = points[(i + 1) % points.length]!;
      const ay = a.y + 0.5;
      const by = b.y + 0.5;
      if (ay === by) continue;
      if (cy < Math.min(ay, by) || cy >= Math.max(ay, by)) continue;
      const t = (cy - ay) / (by - ay);
      crossings.push(a.x + 0.5 + t * (b.x + 0.5 - (a.x + 0.5)));
    }
    crossings.sort((p, q) => p - q);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil(crossings[i]! - 0.5));
      const to = Math.min(width - 1, Math.floor(crossings[i + 1]! - 0.5));
      for (let x = from; x <= to; x++) mask[y * width + x] = 1;
    }
  }

  // The traced outline itself is always part of the selection.
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    for (const p of linePoints(a.x, a.y, b.x, b.y)) {
      if (p.x >= 0 && p.y >= 0 && p.x < width && p.y < height) mask[p.y * width + p.x] = 1;
    }
  }

  return selectionFromMask(mask, width, height);
}

/** Bresenham, shared by the lasso outline and the line tool. */
export function linePoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;

  for (;;) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * error;
    if (e2 >= dy) {
      error += dy;
      x += sx;
    }
    if (e2 <= dx) {
      error += dx;
      y += sy;
    }
  }
  return points;
}

export type SelectionMode = "replace" | "add" | "subtract";

/** Combine a new stencil with an existing selection. */
export function combineSelection(
  current: Selection | null,
  next: Selection | null,
  mode: SelectionMode,
): Selection | null {
  if (mode === "replace") return next;
  if (!current) return mode === "add" ? next : null;
  if (!next) return current;

  const mask = current.mask.slice();
  for (let i = 0; i < mask.length; i++) {
    if (next.mask[i] === 0) continue;
    mask[i] = mode === "add" ? 1 : 0;
  }
  return selectionFromMask(mask, current.width, current.height);
}

/**
 * A selection cut down to its bounding box, as a stencil of its own whose
 * top-left is the corner of that box.
 *
 * What a held block keeps of its outline. A stencil the size of the plate
 * cannot hold the part of a block that hangs over the edge, so one carried
 * off and back would come back with that part gone.
 */
export function selectionShape(selection: Selection): Selection {
  const { x, y, width, height } = selection.bounds;
  const mask = new Uint8Array(width * height);
  for (let row = 0; row < height; row++) {
    const from = (y + row) * selection.width + x;
    mask.set(selection.mask.subarray(from, from + width), row * width);
  }
  return { width, height, mask, bounds: { x: 0, y: 0, width, height } };
}

/**
 * A shape set down with its top-left corner at (x, y) on a plate of this
 * size, leaving out whatever lands off it; null when none of it lands.
 */
export function placeSelection(
  shape: Selection,
  x: number,
  y: number,
  width: number,
  height: number,
): Selection | null {
  const mask = new Uint8Array(width * height);
  for (let sy = 0; sy < shape.height; sy++) {
    const py = y + sy;
    if (py < 0 || py >= height) continue;
    for (let sx = 0; sx < shape.width; sx++) {
      const px = x + sx;
      if (px < 0 || px >= width) continue;
      mask[py * width + px] = shape.mask[sy * shape.width + sx]!;
    }
  }
  return selectionFromMask(mask, width, height);
}

export function resizeSelection(
  selection: Selection,
  width: number,
  height: number,
): Selection | null {
  const mask = new Uint8Array(width * height);
  const copyW = Math.min(width, selection.width);
  const copyH = Math.min(height, selection.height);
  for (let y = 0; y < copyH; y++) {
    for (let x = 0; x < copyW; x++) {
      mask[y * width + x] = selection.mask[y * selection.width + x]!;
    }
  }
  return selectionFromMask(mask, width, height);
}
