/**
 * Undo/redo.
 *
 * Ordinary edits record per-cell before/after patches, which stay small no
 * matter how large the canvas is. Structural changes -- resize, crop, layer
 * add/remove -- snapshot the whole plate instead, because they rewrite every
 * grid anyway and they are rare enough that the cost does not matter.
 */

import type { ColorRef } from "@/core/colors";
import type { Cell, Grid } from "@/core/grid";
import { cellIndex, getCell, STYLE_NONE, setCell, styleOf } from "@/core/grid";
import type { LayerId } from "@/core/layer";
import { clonePlate, findLayer, type Plate } from "@/core/plate";
import { translateReference } from "@/core/reference";
import { cloneSplines, type Spline } from "@/core/spline";

export interface CellPatch {
  layerId: LayerId;
  index: number;
  before: Cell;
  after: Cell;
}

export type HistoryEntry =
  | { kind: "cells"; label: string; patches: CellPatch[] }
  | {
      kind: "snapshot";
      label: string;
      before: Plate;
      after: Plate;
      /**
       * How far the step moved the plate's origin, in cells: what a crop
       * does to everything drawn on it. Carried so the reference image,
       * which is not in the history, can be moved back and forth with the
       * art all the same. Left out for a step that moves nothing.
       */
      shift?: { x: number; y: number };
    }
  /**
   * The guides, before and after.
   *
   * Its own kind rather than a snapshot, because a snapshot clones every
   * layer grid twice -- right for a crop, which rewrites them all, and
   * wrong for dragging a control point, which is done constantly and
   * touches nothing but a pair of numbers.
   */
  | { kind: "splines"; label: string; before: Spline[]; after: Spline[] }
  /**
   * The plate's colours, before and after: a slot edited, a theme chosen.
   *
   * Its own kind for the same reason the guides have one. Changing a
   * colour touches sixteen strings and no cell at all.
   */
  | { kind: "colors"; label: string; before: PlateColors; after: PlateColors }
  /**
   * One swatch edited or deleted: the colour it was and the colour it
   * became, null for none.
   *
   * By colour rather than by list, because swatches join without a step
   * of their own: putting the whole list back would take away any that
   * joined since. A swatch is found by its colour, which is never in the
   * list twice, and the index is only where a deleted one goes back.
   */
  | {
      kind: "swatch";
      label: string;
      index: number;
      before: ColorRef | null;
      after: ColorRef | null;
    };

/** The part of a plate a change of colour can touch. */
export interface PlateColors {
  themeId: string;
  palette: readonly string[];
  defaultColors: { fg: number; bg: number };
}

function colorsOf(plate: Plate): PlateColors {
  return {
    themeId: plate.themeId,
    palette: plate.palette,
    defaultColors: { fg: plate.defaultColors.fg, bg: plate.defaultColors.bg },
  };
}

function withColors(plate: Plate, colors: PlateColors): Plate {
  return {
    ...plate,
    themeId: colors.themeId,
    palette: colors.palette,
    defaultColors: { ...plate.defaultColors, ...colors.defaultColors },
  };
}

function sameColors(a: PlateColors, b: PlateColors): boolean {
  if (a.themeId !== b.themeId) return false;
  if (a.defaultColors.fg !== b.defaultColors.fg || a.defaultColors.bg !== b.defaultColors.bg)
    return false;
  return a.palette.length === b.palette.length && a.palette.every((c, i) => c === b.palette[i]);
}

/**
 * Record a change of colour as one step.
 *
 * Returns false when the two plates are coloured alike, so choosing the
 * theme a plate already has does not push a step that does nothing.
 */
export function commitColors(
  history: History,
  label: string,
  before: Plate,
  after: Plate,
): boolean {
  const from = colorsOf(before);
  const to = colorsOf(after);
  if (sameColors(from, to)) return false;
  pushEntry(history, { kind: "colors", label, before: from, after: to });
  return true;
}

/** Record a swatch edited or deleted as one step. */
export function commitSwatch(
  history: History,
  label: string,
  index: number,
  before: ColorRef | null,
  after: ColorRef | null,
): void {
  pushEntry(history, { kind: "swatch", label, index, before, after });
}

/** The swatches with one colour taken out and another put in its place. */
function withSwatch(
  plate: Plate,
  index: number,
  remove: ColorRef | null,
  add: ColorRef | null,
): Plate {
  const swatches = [...plate.swatches];
  const at = remove === null ? -1 : swatches.indexOf(remove);
  if (at >= 0) swatches.splice(at, 1);
  if (add !== null && !swatches.includes(add)) {
    swatches.splice(at >= 0 ? at : Math.min(index, swatches.length), 0, add);
  }
  return { ...plate, swatches };
}

export interface History {
  entries: HistoryEntry[];
  /** Number of entries that have been applied; entries past it are redoable. */
  position: number;
  limit: number;
}

export const DEFAULT_HISTORY_LIMIT = 500;

export function createHistory(limit = DEFAULT_HISTORY_LIMIT): History {
  return { entries: [], position: 0, limit };
}

export function canUndo(history: History): boolean {
  return history.position > 0;
}

export function canRedo(history: History): boolean {
  return history.position < history.entries.length;
}

export function undoLabel(history: History): string | null {
  return canUndo(history) ? history.entries[history.position - 1]!.label : null;
}

export function redoLabel(history: History): string | null {
  return canRedo(history) ? history.entries[history.position]!.label : null;
}

/** Append an entry, discarding any redo branch and trimming to the limit. */
export function pushEntry(history: History, entry: HistoryEntry): void {
  history.entries.length = history.position;
  history.entries.push(entry);
  if (history.entries.length > history.limit) {
    history.entries.splice(0, history.entries.length - history.limit);
  }
  history.position = history.entries.length;
}

function cellsEqual(a: Cell, b: Cell): boolean {
  return a.char === b.char && a.fg === b.fg && a.bg === b.bg && styleOf(a) === styleOf(b);
}

/**
 * Accumulates cell changes so they can be committed as one undo step.
 *
 * Writes go through the transaction rather than straight to a grid, so a
 * whole brush stroke or a typed run collapses into a single entry.
 */
export class Transaction {
  private readonly plate: Plate;
  private readonly before = new Map<string, Cell>();
  private readonly layers = new Map<string, { layerId: LayerId; grid: Grid; index: number }>();

  constructor(plate: Plate) {
    this.plate = plate;
  }

  /**
   * Record the current state of a cell before it changes.
   * Repeated calls keep the earliest value, which is what undo needs.
   */
  private remember(layerId: LayerId, grid: Grid, x: number, y: number): void {
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return;
    const index = cellIndex(grid, x, y);
    const key = `${layerId}:${index}`;
    if (this.before.has(key)) return;
    this.before.set(key, getCell(grid, x, y));
    this.layers.set(key, { layerId, grid, index });
  }

  /**
   * Write a cell on a layer, remembering everything the write may disturb.
   *
   * A write can detach a wide grapheme on either side, so the neighbours are
   * recorded too even when they end up unchanged; the commit filters those out.
   */
  setCell(layerId: LayerId, x: number, y: number, cell: Cell): boolean {
    const layer = findLayer(this.plate, layerId);
    if (!layer || layer.locked) return false;
    const grid = layer.grid;
    for (let dx = -1; dx <= 2; dx++) this.remember(layerId, grid, x + dx, y);
    return setCell(grid, x, y, cell);
  }

  /** True when nothing has been written yet. */
  get isEmpty(): boolean {
    return this.before.size === 0;
  }

  /**
   * Put every remembered cell back.
   *
   * Writes go straight to the grid as they happen, so abandoning a stroke
   * means undoing it by hand -- there is no commit to decline.
   */
  revert(): void {
    for (const [key, before] of this.before) {
      const ref = this.layers.get(key)!;
      ref.grid.chars[ref.index] = before.char;
      ref.grid.fg[ref.index] = before.fg;
      ref.grid.bg[ref.index] = before.bg;
      ref.grid.style[ref.index] = styleOf(before);
    }
    this.before.clear();
    this.layers.clear();
  }

  /** Collect the net changes; cells that ended up identical are dropped. */
  patches(): CellPatch[] {
    const out: CellPatch[] = [];
    for (const [key, before] of this.before) {
      const ref = this.layers.get(key)!;
      const style = ref.grid.style[ref.index]!;
      const after: Cell = {
        char: ref.grid.chars[ref.index]!,
        fg: ref.grid.fg[ref.index]!,
        bg: ref.grid.bg[ref.index]!,
        ...(style === STYLE_NONE ? {} : { style }),
      };
      if (!cellsEqual(before, after)) {
        out.push({ layerId: ref.layerId, index: ref.index, before, after });
      }
    }
    return out;
  }
}

/**
 * Commit a transaction as one undo step.
 * Returns false when the edit was a no-op, leaving history untouched.
 */
export function commit(history: History, tx: Transaction, label: string): boolean {
  const patches = tx.patches();
  if (patches.length === 0) return false;
  pushEntry(history, { kind: "cells", label, patches });
  return true;
}

/**
 * Record a structural change by snapshotting the plate around it.
 * `mutate` edits a clone in place; that clone becomes the new plate.
 */
export function commitSnapshot(
  history: History,
  plate: Plate,
  label: string,
  mutate: (draft: Plate) => void,
  shift?: { x: number; y: number },
): Plate {
  const before = clonePlate(plate);
  const after = clonePlate(plate);
  mutate(after);
  pushEntry(history, {
    kind: "snapshot",
    label,
    before,
    after: clonePlate(after),
    ...(shift ? { shift } : {}),
  });
  return after;
}

/**
 * A snapshot put back, with the reference image left as it is now.
 *
 * The picture is not on the history: undoing a stroke must not also put
 * it back where it stood an hour ago. But a snapshot is the whole plate,
 * picture included, so restoring one as it was would do exactly that.
 * The plate restored keeps the picture it has now instead, carried by
 * whatever the step moved the origin -- a crop moves it with the art, and
 * undoing the crop has to move it back.
 */
function restoreSnapshot(saved: Plate, current: Plate, dx: number, dy: number): Plate {
  const plate = clonePlate(saved);
  // The swatches are kept as they are too, for the same reason.
  plate.swatches = current.swatches;
  const ref = current.reference;
  plate.reference = ref && (dx !== 0 || dy !== 0) ? translateReference(ref, dx, dy) : ref;
  return plate;
}

/**
 * Record a change to the guides as one step.
 *
 * Returns false when nothing moved, so a press that grabbed a point and
 * put it straight back does not push an undo step that does nothing.
 */
export function commitSplines(
  history: History,
  label: string,
  before: readonly Spline[],
  after: readonly Spline[],
): boolean {
  if (sameSplines(before, after)) return false;
  pushEntry(history, {
    kind: "splines",
    label,
    before: cloneSplines(before),
    after: cloneSplines(after),
  });
  return true;
}

function sameSplines(a: readonly Spline[], b: readonly Spline[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((spline, i) => {
    const other = b[i]!;
    if (spline.id !== other.id) return false;
    if (spline.closed !== other.closed || spline.tension !== other.tension) return false;
    if (spline.points.length !== other.points.length) return false;
    return spline.points.every((p, j) => {
      const q = other.points[j]!;
      return p.x === q.x && p.y === q.y && p.corner === q.corner;
    });
  });
}

function applyPatches(
  plate: Plate,
  patches: readonly CellPatch[],
  direction: "before" | "after",
): void {
  for (const patch of patches) {
    const layer = findLayer(plate, patch.layerId);
    if (!layer) continue;
    const cell = patch[direction];
    const grid = layer.grid;
    // Write the raw cell back rather than going through setCell: the patch
    // list already describes every cell the original write disturbed.
    grid.chars[patch.index] = cell.char;
    grid.fg[patch.index] = cell.fg;
    grid.bg[patch.index] = cell.bg;
    grid.style[patch.index] = styleOf(cell);
  }
}

/** Step back one entry. Returns the plate to use, or null when at the start. */
export function undo(history: History, plate: Plate): Plate | null {
  if (!canUndo(history)) return null;
  const entry = history.entries[history.position - 1]!;
  history.position--;
  if (entry.kind === "snapshot") {
    return restoreSnapshot(entry.before, plate, -(entry.shift?.x ?? 0), -(entry.shift?.y ?? 0));
  }
  // A new plate rather than a write through the old one: the guides are a
  // list on the plate, not cells inside a grid it happens to hold.
  if (entry.kind === "splines") return { ...plate, splines: cloneSplines(entry.before) };
  if (entry.kind === "colors") return withColors(plate, entry.before);
  if (entry.kind === "swatch") return withSwatch(plate, entry.index, entry.after, entry.before);
  applyPatches(plate, entry.patches, "before");
  return plate;
}

/** Step forward one entry. Returns the plate to use, or null when at the end. */
export function redo(history: History, plate: Plate): Plate | null {
  if (!canRedo(history)) return null;
  const entry = history.entries[history.position]!;
  history.position++;
  if (entry.kind === "snapshot") {
    return restoreSnapshot(entry.after, plate, entry.shift?.x ?? 0, entry.shift?.y ?? 0);
  }
  if (entry.kind === "splines") return { ...plate, splines: cloneSplines(entry.after) };
  if (entry.kind === "colors") return withColors(plate, entry.after);
  if (entry.kind === "swatch") return withSwatch(plate, entry.index, entry.before, entry.after);
  applyPatches(plate, entry.patches, "after");
  return plate;
}
