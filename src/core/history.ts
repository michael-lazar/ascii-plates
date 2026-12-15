/**
 * Undo/redo.
 *
 * Ordinary edits record per-cell before/after patches, which stay small no
 * matter how large the canvas is. Structural changes -- resize, crop, layer
 * add/remove -- keep the plate as it was and as it became, sharing every
 * layer the step left alone. Adding a layer keeps nothing but the new one;
 * a resize keeps the old layers, which is what it takes to put them back.
 *
 * The sharing holds because a layer object is never changed once made,
 * except for the cells of its grid, and those only through a transaction:
 * by the time undo reaches a structural step, the patches after it have
 * put every shared grid back as it was then.
 */

import type { ColorRef } from "@/core/colors";
import type { Cell, Grid } from "@/core/grid";
import { setCell } from "@/core/grid";
import type { LayerId } from "@/core/layer";
import { clonePlate, findLayer, type Plate } from "@/core/plate";
import { translateReference } from "@/core/reference";
import { type RulerMark, sameRulerMarks } from "@/core/rulerMarks";
import type { Selection } from "@/core/selection";
import { cloneSplines, type Point, type Spline } from "@/core/spline";

/** Cells in parallel arrays, laid out as a grid keeps them. */
export interface PatchCells {
  chars: string[];
  fg: Int32Array;
  bg: Int32Array;
  attrs: Uint8Array;
}

/**
 * The cells one step changed on one layer, before and after.
 *
 * Arrays rather than an object a cell: a fill across a large plate
 * changes a million cells, and an object for each, twice, was most of the
 * memory and most of the time the fill took.
 */
export interface LayerPatch {
  layerId: LayerId;
  /** Where each changed cell is in the grid, ascending. */
  indices: Uint32Array;
  before: PatchCells;
  after: PatchCells;
}

/**
 * Where the text cursor and the selection stood before a step and after
 * it, for a step that moved them.
 *
 * Undo puts them back with the cells, as a text editor puts back its
 * caret: undoing what was typed takes the cursor to where typing began,
 * and undoing a cut brings back the selection it cleared. A stroke moves
 * neither, so it leaves them out, and undoing it leaves both alone.
 */
export interface StepPlaces {
  cursor?: { before: Point; after: Point };
  selection?: { before: Selection | null; after: Selection | null };
}

export type HistoryEntry =
  | ({
      kind: "cells";
      label: string;
      patches: LayerPatch[];
    } & StepPlaces)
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
   * The ruler marks, before and after. Its own kind for the splines'
   * reason: a mark dragged is a number or two, and no cell at all.
   */
  | {
      kind: "rulerMarks";
      label: string;
      before: readonly RulerMark[];
      after: readonly RulerMark[];
    }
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
    }
  /**
   * Several steps taken as one, in the order they were taken.
   *
   * What a run of the agent bridge leaves: a script that adds a layer,
   * paints on it and changes a colour has done three things of three
   * kinds, and it is one thing to take back. Undone last first, since
   * each step was recorded against the plate the one before it left.
   */
  | { kind: "group"; label: string; entries: HistoryEntry[] };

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

/** The cells a transaction has touched on one layer, as they were. */
interface Remembered {
  layerId: LayerId;
  grid: Grid;
  seen: Set<number>;
  indices: number[];
  chars: string[];
  fg: number[];
  bg: number[];
  attrs: number[];
}

function patchCells(size: number): PatchCells {
  return {
    chars: new Array<string>(size),
    fg: new Int32Array(size),
    bg: new Int32Array(size),
    attrs: new Uint8Array(size),
  };
}

/**
 * Accumulates cell changes so they can be committed as one undo step.
 *
 * Writes go through the transaction rather than straight to a grid, so a
 * whole brush stroke or a typed run collapses into a single entry.
 */
export class Transaction {
  private readonly plate: Plate;
  private readonly layers = new Map<LayerId, Remembered>();
  /** Every row written to, and those written to since `takeRows` last asked. */
  private readonly rows = new Set<number>();
  private fresh = new Set<number>();

  constructor(plate: Plate) {
    this.plate = plate;
  }

  /**
   * Record the current state of a cell before it changes.
   * Repeated calls keep the earliest value, which is what undo needs.
   */
  private remember(layer: Remembered, x: number, y: number): void {
    const { grid } = layer;
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return;
    const index = y * grid.width + x;
    if (layer.seen.has(index)) return;
    layer.seen.add(index);
    layer.indices.push(index);
    layer.chars.push(grid.chars[index]!);
    layer.fg.push(grid.fg[index]!);
    layer.bg.push(grid.bg[index]!);
    layer.attrs.push(grid.attrs[index]!);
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
    let remembered = this.layers.get(layerId);
    if (!remembered) {
      remembered = {
        layerId,
        grid,
        seen: new Set(),
        indices: [],
        chars: [],
        fg: [],
        bg: [],
        attrs: [],
      };
      this.layers.set(layerId, remembered);
    }
    for (let dx = -1; dx <= 2; dx++) this.remember(remembered, x + dx, y);
    if (y >= 0 && y < grid.height) {
      this.rows.add(y);
      this.fresh.add(y);
    }
    return setCell(grid, x, y, cell);
  }

  /**
   * The rows written to since this was last asked, so whoever shows the
   * plate can flatten only those again. A write never reaches past its
   * own row.
   */
  takeRows(): Set<number> {
    const rows = this.fresh;
    this.fresh = new Set();
    return rows;
  }

  /** Every row the transaction has written to. */
  get writtenRows(): ReadonlySet<number> {
    return this.rows;
  }

  /** True when nothing has been written yet. */
  get isEmpty(): boolean {
    for (const layer of this.layers.values()) if (layer.indices.length > 0) return false;
    return true;
  }

  /**
   * Put every remembered cell back.
   *
   * Writes go straight to the grid as they happen, so abandoning a stroke
   * means undoing it by hand -- there is no commit to decline.
   */
  revert(): void {
    for (const layer of this.layers.values()) {
      const { grid } = layer;
      for (let i = 0; i < layer.indices.length; i++) {
        const index = layer.indices[i]!;
        grid.chars[index] = layer.chars[i]!;
        grid.fg[index] = layer.fg[i]!;
        grid.bg[index] = layer.bg[i]!;
        grid.attrs[index] = layer.attrs[i]!;
      }
    }
    this.layers.clear();
  }

  /** Collect the net changes; cells that ended up identical are dropped. */
  patches(): LayerPatch[] {
    const out: LayerPatch[] = [];
    for (const layer of this.layers.values()) {
      const { grid } = layer;
      const changed: number[] = [];
      for (let i = 0; i < layer.indices.length; i++) {
        const index = layer.indices[i]!;
        if (
          grid.chars[index] !== layer.chars[i] ||
          grid.fg[index] !== layer.fg[i] ||
          grid.bg[index] !== layer.bg[i] ||
          grid.attrs[index] !== layer.attrs[i]
        ) {
          changed.push(i);
        }
      }
      if (changed.length === 0) continue;
      // In grid order, so a patch reads the way the grid is laid out.
      changed.sort((a, b) => layer.indices[a]! - layer.indices[b]!);

      const indices = new Uint32Array(changed.length);
      const before = patchCells(changed.length);
      const after = patchCells(changed.length);
      for (let k = 0; k < changed.length; k++) {
        const i = changed[k]!;
        const index = layer.indices[i]!;
        indices[k] = index;
        before.chars[k] = layer.chars[i]!;
        before.fg[k] = layer.fg[i]!;
        before.bg[k] = layer.bg[i]!;
        before.attrs[k] = layer.attrs[i]!;
        after.chars[k] = grid.chars[index]!;
        after.fg[k] = grid.fg[index]!;
        after.bg[k] = grid.bg[index]!;
        after.attrs[k] = grid.attrs[index]!;
      }
      out.push({ layerId: layer.layerId, indices, before, after });
    }
    return out;
  }
}

/**
 * Commit a transaction as one undo step.
 * Returns false when the edit was a no-op, leaving history untouched.
 */
export function commit(
  history: History,
  tx: Transaction,
  label: string,
  places: StepPlaces = {},
): boolean {
  const patches = tx.patches();
  if (patches.length === 0) return false;
  pushEntry(history, { kind: "cells", label, patches, ...places });
  return true;
}

/**
 * A copy of the plate that shares its layers: the list is its own, and so
 * is everything else on the plate, but each layer is the same object.
 */
function shareLayers(plate: Plate): Plate {
  return { ...clonePlate({ ...plate, layers: [] }), layers: plate.layers.slice() };
}

/**
 * Record a structural change, keeping the plate before and after it.
 *
 * `mutate` edits a draft whose layers are shared with the plate, so it may
 * add, drop, reorder or replace layers, but must never write into one: a
 * layer it changes is replaced with a new one, and the old one is what
 * undo puts back.
 */
export function commitSnapshot(
  history: History,
  plate: Plate,
  label: string,
  mutate: (draft: Plate) => void,
  shift?: { x: number; y: number },
): Plate {
  const before = shareLayers(plate);
  const after = shareLayers(plate);
  mutate(after);
  pushEntry(history, {
    kind: "snapshot",
    label,
    before,
    after: shareLayers(after),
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
 *
 * A layer's eye, lock and name are off the history as well (see
 * `setLayerVisible` in ops.ts), so a layer here now as well as in the
 * snapshot keeps the ones it has now: undoing a layer added an hour ago
 * must not also show, unlock and rename every layer since.
 */
function restoreSnapshot(saved: Plate, current: Plate, dx: number, dy: number): Plate {
  const plate = shareLayers(saved);
  // The swatches are kept as they are too, for the same reason.
  plate.swatches = current.swatches;
  plate.backgroundVisible = current.backgroundVisible;
  plate.layers = plate.layers.map((layer) => {
    const now = findLayer(current, layer.id);
    if (!now) return layer;
    const { visible, locked, name } = now;
    if (visible === layer.visible && locked === layer.locked && name === layer.name) return layer;
    return { ...layer, visible, locked, name };
  });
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

/**
 * Record a change to the ruler marks as one step. Returns false when
 * nothing changed, as `commitSplines` does.
 */
export function commitRulerMarks(
  history: History,
  label: string,
  before: readonly RulerMark[],
  after: readonly RulerMark[],
): boolean {
  if (sameRulerMarks(before, after)) return false;
  pushEntry(history, { kind: "rulerMarks", label, before, after });
  return true;
}

function sameSplines(a: readonly Spline[], b: readonly Spline[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((spline, i) => {
    const other = b[i]!;
    if (spline.id !== other.id) return false;
    if (spline.points.length !== other.points.length) return false;
    return spline.points.every((p, j) => {
      const q = other.points[j]!;
      return p.x === q.x && p.y === q.y;
    });
  });
}

function applyPatches(
  plate: Plate,
  patches: readonly LayerPatch[],
  direction: "before" | "after",
): void {
  for (const patch of patches) {
    const layer = findLayer(plate, patch.layerId);
    if (!layer) continue;
    const cells = patch[direction];
    const grid = layer.grid;
    // Write the raw cells back rather than going through setCell: the patch
    // already holds every cell the original write disturbed.
    for (let i = 0; i < patch.indices.length; i++) {
      const index = patch.indices[i]!;
      grid.chars[index] = cells.chars[i]!;
      grid.fg[index] = cells.fg[i]!;
      grid.bg[index] = cells.bg[i]!;
      grid.attrs[index] = cells.attrs[i]!;
    }
  }
}

/** The plate with one entry taken back. The same plate, where the entry was cells. */
function stepBack(entry: HistoryEntry, plate: Plate): Plate {
  if (entry.kind === "group") {
    let next = plate;
    for (let i = entry.entries.length - 1; i >= 0; i--) next = stepBack(entry.entries[i]!, next);
    return next;
  }
  if (entry.kind === "snapshot") {
    return restoreSnapshot(entry.before, plate, -(entry.shift?.x ?? 0), -(entry.shift?.y ?? 0));
  }
  // A new plate rather than a write through the old one: the guides are a
  // list on the plate, not cells inside a grid it happens to hold.
  if (entry.kind === "splines") return { ...plate, splines: cloneSplines(entry.before) };
  if (entry.kind === "rulerMarks") return { ...plate, rulerMarks: entry.before };
  if (entry.kind === "colors") return withColors(plate, entry.before);
  if (entry.kind === "swatch") return withSwatch(plate, entry.index, entry.after, entry.before);
  applyPatches(plate, entry.patches, "before");
  return plate;
}

/** The plate with one entry put back. */
function stepForward(entry: HistoryEntry, plate: Plate): Plate {
  if (entry.kind === "group") {
    let next = plate;
    for (const inner of entry.entries) next = stepForward(inner, next);
    return next;
  }
  if (entry.kind === "snapshot") {
    return restoreSnapshot(entry.after, plate, entry.shift?.x ?? 0, entry.shift?.y ?? 0);
  }
  if (entry.kind === "splines") return { ...plate, splines: cloneSplines(entry.after) };
  if (entry.kind === "rulerMarks") return { ...plate, rulerMarks: entry.after };
  if (entry.kind === "colors") return withColors(plate, entry.after);
  if (entry.kind === "swatch") return withSwatch(plate, entry.index, entry.before, entry.after);
  applyPatches(plate, entry.patches, "after");
  return plate;
}

/** Step back one entry. Returns the plate to use, or null when at the start. */
export function undo(history: History, plate: Plate): Plate | null {
  if (!canUndo(history)) return null;
  const entry = history.entries[history.position - 1]!;
  history.position--;
  return stepBack(entry, plate);
}

/** Step forward one entry. Returns the plate to use, or null when at the end. */
export function redo(history: History, plate: Plate): Plate | null {
  if (!canRedo(history)) return null;
  const entry = history.entries[history.position]!;
  history.position++;
  return stepForward(entry, plate);
}

/** Where a group began, to be handed back to `endGroup`. */
export interface GroupMark {
  /** How many entries had been applied when it began. */
  position: number;
  /** The limit the history had, lifted while the group is open. */
  limit: number;
}

/**
 * Start gathering steps into one.
 *
 * The limit is lifted until the group ends: trimmed while it is open, the
 * history would lose entries from under the mark, and the group would
 * close around steps that were never part of it.
 */
export function beginGroup(history: History): GroupMark {
  const mark = { position: history.position, limit: history.limit };
  history.limit = Number.POSITIVE_INFINITY;
  return mark;
}

/**
 * Close a group: every step taken since `mark` becomes one step under
 * `label`. Returns false when none was taken, leaving the history as it
 * was. A single step is kept as it is and takes the label.
 *
 * A group that undid past its own start has nothing to gather, and is
 * left as the undo left it.
 */
export function endGroup(history: History, mark: GroupMark, label: string): boolean {
  history.limit = mark.limit;
  const count = history.position - mark.position;
  if (count <= 0) return false;
  const taken = history.entries.slice(mark.position, history.position);
  const entry: HistoryEntry =
    taken.length === 1 ? { ...taken[0]!, label } : { kind: "group", label, entries: taken };
  history.entries.splice(mark.position, count, entry);
  history.position = mark.position + 1;
  if (history.entries.length > history.limit) {
    const over = history.entries.length - history.limit;
    history.entries.splice(0, over);
    history.position = Math.max(0, history.position - over);
  }
  return true;
}

/**
 * The cell patches an entry holds, a group's taken together. Empty for a
 * step that wrote no cells.
 */
export function entryPatches(entry: HistoryEntry): LayerPatch[] {
  if (entry.kind === "cells") return entry.patches;
  if (entry.kind === "group") return entry.entries.flatMap(entryPatches);
  return [];
}
