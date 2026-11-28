/**
 * Finding cells by what they hold.
 *
 * A question a pointer never asks -- every `#`, everything drawn in slot
 * 4 -- and the first thing the agent bridge needs before it can recolour
 * or replace anything. The matching is by the parts of a cell, each
 * optional, so it is the same matching Select Similar will want.
 */

import type { Rect } from "@/core/border";
import type { ColorRef } from "@/core/colors";
import { type CellAttrs, EMPTY, type Grid, WIDE_CONT } from "@/core/grid";

/** What to look for. A part left out matches anything. */
export interface CellQuery {
  /** One grapheme, or any of several. */
  char?: string | readonly string[];
  fg?: ColorRef;
  bg?: ColorRef;
  /** Attribute bits that must all be set. */
  attrs?: CellAttrs;
  /**
   * True for cells with no grapheme, false for cells with one. Left out,
   * an empty cell matches only a query that names a colour and no
   * character.
   */
  empty?: boolean;
}

/** A row of matching cells side by side. */
export interface CellRun {
  x: number;
  y: number;
  length: number;
}

/** Matching cells that touch, edge to edge. */
export interface CellRegion {
  bounds: Rect;
  count: number;
}

export interface FoundCells {
  count: number;
  /** The box around every match, or null when there is none. */
  bounds: Rect | null;
  /** Row-major 0/1 stencil of the matches, the size of the grid. */
  mask: Uint8Array;
}

function matcher(grid: Grid, query: CellQuery): (index: number) => boolean {
  const chars =
    query.char === undefined
      ? null
      : new Set(typeof query.char === "string" ? [query.char] : query.char);
  const { fg, bg, attrs, empty } = query;
  return (index) => {
    const char = grid.chars[index]!;
    // The right half of a wide grapheme is its anchor's, not a cell to find.
    if (char === WIDE_CONT) return false;
    if (empty !== undefined && (char === EMPTY) !== empty) return false;
    if (chars && !chars.has(char)) return false;
    if (fg !== undefined && grid.fg[index] !== fg) return false;
    if (bg !== undefined && grid.bg[index] !== bg) return false;
    if (attrs !== undefined && (grid.attrs[index]! & attrs) !== attrs) return false;
    return true;
  };
}

/** Every cell of a grid that matches, within `rect` when one is given. */
export function findCells(grid: Grid, query: CellQuery, rect?: Rect): FoundCells {
  const matches = matcher(grid, query);
  const mask = new Uint8Array(grid.width * grid.height);
  const x0 = Math.max(0, rect?.x ?? 0);
  const y0 = Math.max(0, rect?.y ?? 0);
  const x1 = Math.min(grid.width, rect ? rect.x + rect.width : grid.width);
  const y1 = Math.min(grid.height, rect ? rect.y + rect.height : grid.height);
  let count = 0;
  let minX = grid.width;
  let minY = grid.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const index = y * grid.width + x;
      if (!matches(index)) continue;
      mask[index] = 1;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bounds =
    count === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  return { count, bounds, mask };
}

/** A stencil as rows of side-by-side cells, top to bottom. */
export function maskRuns(mask: Uint8Array, width: number, height: number): CellRun[] {
  const runs: CellRun[] = [];
  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const set = x < width && mask[y * width + x] !== 0;
      if (set && start < 0) start = x;
      if (!set && start >= 0) {
        runs.push({ x: start, y, length: x - start });
        start = -1;
      }
    }
  }
  return runs;
}

/**
 * A stencil as the groups of cells that touch, edge to edge, largest
 * first: a shaded blob is one region however many characters it is in.
 */
export function maskRegions(mask: Uint8Array, width: number, height: number): CellRegion[] {
  const seen = new Uint8Array(mask.length);
  const regions: CellRegion[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] === 0 || seen[start] !== 0) continue;
    let count = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const index = stack.pop()!;
      const x = index % width;
      const y = (index - x) / width;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const visit = (next: number) => {
        if (mask[next] === 0 || seen[next] !== 0) return;
        seen[next] = 1;
        stack.push(next);
      };
      if (x > 0) visit(index - 1);
      if (x < width - 1) visit(index + 1);
      if (y > 0) visit(index - width);
      if (y < height - 1) visit(index + width);
    }
    regions.push({
      bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
      count,
    });
  }
  return regions.sort((a, b) => b.count - a.count);
}

/** What differs between two grids of one size. */
export interface GridDiff {
  count: number;
  bounds: Rect | null;
  /** The rows with a difference on them, ascending. */
  rows: number[];
}

/** The cells that differ between two grids of the same size. */
export function diffGrids(before: Grid, after: Grid): GridDiff {
  const { width, height } = before;
  const rows: number[] = [];
  let count = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    let rowDiffers = false;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (
        before.chars[i] === after.chars[i] &&
        before.fg[i] === after.fg[i] &&
        before.bg[i] === after.bg[i] &&
        before.attrs[i] === after.attrs[i]
      ) {
        continue;
      }
      count++;
      rowDiffers = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (rowDiffers) rows.push(y);
  }
  const bounds =
    count === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  return { count, bounds, rows };
}
