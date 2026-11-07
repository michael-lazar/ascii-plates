/**
 * Undo/redo.
 *
 * Ordinary edits record per-cell before/after patches, which stay small no
 * matter how large the canvas is. Structural changes -- resize, crop, layer
 * add/remove -- snapshot the whole plate instead, because they rewrite every
 * grid anyway and they are rare enough that the cost does not matter.
 */

import type { Cell, Grid } from "@/core/grid";
import { cellIndex, getCell, setCell } from "@/core/grid";
import type { LayerId } from "@/core/layer";
import { clonePlate, findLayer, type Plate } from "@/core/plate";

export interface CellPatch {
  layerId: LayerId;
  index: number;
  before: Cell;
  after: Cell;
}

export type HistoryEntry =
  | { kind: "cells"; label: string; patches: CellPatch[] }
  | { kind: "snapshot"; label: string; before: Plate; after: Plate };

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
  return a.char === b.char && a.fg === b.fg && a.bg === b.bg;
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
    }
    this.before.clear();
    this.layers.clear();
  }

  /** Collect the net changes; cells that ended up identical are dropped. */
  patches(): CellPatch[] {
    const out: CellPatch[] = [];
    for (const [key, before] of this.before) {
      const ref = this.layers.get(key)!;
      const after: Cell = {
        char: ref.grid.chars[ref.index]!,
        fg: ref.grid.fg[ref.index]!,
        bg: ref.grid.bg[ref.index]!,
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
): Plate {
  const before = clonePlate(plate);
  const after = clonePlate(plate);
  mutate(after);
  pushEntry(history, { kind: "snapshot", label, before, after: clonePlate(after) });
  return after;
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
  }
}

/** Step back one entry. Returns the plate to use, or null when at the start. */
export function undo(history: History, plate: Plate): Plate | null {
  if (!canUndo(history)) return null;
  const entry = history.entries[history.position - 1]!;
  history.position--;
  if (entry.kind === "snapshot") return clonePlate(entry.before);
  applyPatches(plate, entry.patches, "before");
  return plate;
}

/** Step forward one entry. Returns the plate to use, or null when at the end. */
export function redo(history: History, plate: Plate): Plate | null {
  if (!canRedo(history)) return null;
  const entry = history.entries[history.position]!;
  history.position++;
  if (entry.kind === "snapshot") return clonePlate(entry.after);
  applyPatches(plate, entry.patches, "after");
  return plate;
}
