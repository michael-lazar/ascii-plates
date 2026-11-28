/**
 * What a script sent over the agent bridge runs with.
 *
 * A script is the body of a function. It is handed the editor's own
 * store, the whole of `src/core` as `core`, and a few helpers for the
 * things a script does that no pointer does: painting on a layer other
 * than the one in hand, selecting an arbitrary set of cells, folding
 * many steps into one. Everything it does becomes one undo step, named
 * for the instruction that asked for it.
 *
 * The names are read as the script runs rather than when it starts, so
 * `plate` is the plate as it stands after the script's own last change:
 * adding a layer makes a new plate, and a script holding the old one
 * would go on to read layers that are no longer there.
 */

import type { Rect } from "@/core/border";
import * as border from "@/core/border";
import * as colors from "@/core/colors";
import * as find from "@/core/find";
import type { Cell, Grid } from "@/core/grid";
import * as grid from "@/core/grid";
import type { Transaction } from "@/core/history";
import type { LayerId } from "@/core/layer";
import * as layers from "@/core/layer";
import * as nib from "@/core/nib";
import type { PaintContext } from "@/core/paint";
import * as paint from "@/core/paint";
import type { Plate } from "@/core/plate";
import * as plates from "@/core/plate";
import * as selections from "@/core/selection";
import * as shapes from "@/core/shapes";
import * as splines from "@/core/spline";
import * as transfer from "@/core/transfer";
import * as unicode from "@/core/unicode";
import { gridView, measureCell } from "@/render/metrics";
import { type PointerInfo, pointerDown, pointerMove, pointerUp } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import type { EditorState, Point, ToolId } from "@/state/types";
import { AgentError } from "./protocol";

/**
 * The document model, flat: `core.paintCell`, `core.splinePolyline`,
 * `core.directFromHex`. The history is left out, since the store is the
 * one that keeps it.
 */
export const core = {
  ...border,
  ...colors,
  ...find,
  ...grid,
  ...layers,
  ...nib,
  ...paint,
  ...plates,
  ...selections,
  ...shapes,
  ...splines,
  ...transfer,
  ...unicode,
};

/** A set of cells, as a script names one: points, a rectangle, or a stencil the size of the canvas. */
export type CellSet = readonly Point[] | Rect | Uint8Array;

export interface EditOptions {
  /** The layer to write to, by id or by name. The active layer when left out. */
  layer?: string;
  /** False to write outside the selection too. */
  clip?: boolean;
}

export interface StrokeOptions {
  /** The tool to make the stroke with. The one in hand when left out, and it is put back after. */
  tool?: ToolId;
  shift?: boolean;
  alt?: boolean;
  accel?: boolean;
  /** 2 for the right button, which erases under the drawing tools. */
  button?: number;
}

export interface LayerOptions {
  /** Where a new layer goes: above the active one unless this says the top. */
  top?: boolean;
}

/** The names a script can use. */
export interface ScriptScope {
  /** The editor's store. Methods that would lose work throw unless that was allowed. */
  readonly store: EditorStore;
  /** The whole editor state, as it stands now. */
  readonly state: EditorState;
  /** The plate, as it stands now. */
  readonly plate: Plate;
  /** The brush as a cell, ready to spread: `{ ...brush, char: "░" }`. */
  readonly brush: Cell;
  /** Every layer flattened, as an export would see it. */
  readonly composite: Grid;
  readonly core: typeof core;
  /** Whatever `--args` gave, parsed from JSON. */
  readonly args: unknown;
  /**
   * Write cells. `put(x, y, cell)` is `core.paintCell` on this edit's
   * layer; both honour locks, masks and the selection. Returns false
   * when nothing was written.
   */
  edit(
    run: (
      tx: Transaction,
      ctx: PaintContext,
      put: (x: number, y: number, cell: Cell) => boolean,
    ) => void,
    options?: EditOptions,
  ): boolean;
  /** Take several store actions as one step within the script's own. */
  group(run: () => void): void;
  /** The id of the layer with this name, made first if there is none. The active layer stays as it was. */
  layer(name: string, options?: LayerOptions): LayerId;
  /** One cell of a layer, or of the composite when no layer is named. */
  cell(x: number, y: number, layer?: string): Cell;
  /** A direct color from "#rrggbb". */
  color(hex: string): number;
  /** Select these cells, or nothing. */
  select(cells: CellSet | null): void;
  /** Mask a layer to these cells, or clear its mask. */
  mask(layer: string, cells: CellSet | null): void;
  /** Drag the pointer through these cells, as a hand would with a tool. */
  stroke(points: readonly Point[], options?: StrokeOptions): void;
  /** Say something back to the terminal. */
  log(...values: unknown[]): void;
}

/** The store methods that replace the document or its history, which no undo brings back. */
const DESTRUCTIVE = new Set<PropertyKey>([
  "openPlate",
  "restorePlate",
  "newDocument",
  "reset",
  "markSaved",
]);

/** The store, with the methods that lose work refusing unless that was allowed. */
export function guardStore(store: EditorStore, allowDestructive: boolean): EditorStore {
  return new Proxy(store, {
    get(target, key) {
      if (!allowDestructive && DESTRUCTIVE.has(key)) {
        return () => {
          throw new AgentError(
            "destructive",
            `store.${String(key)} replaces the document and its undo history, which cannot be undone. ` +
              "Ask first, then run it again with --allow-destructive.",
          );
        };
      }
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** Find a layer by id, then by name. "active" is the one in hand. */
export function resolveLayer(plate: Plate, ref: string): LayerId {
  if (ref === "active") return plate.activeLayerId;
  const found = plate.layers.find((l) => l.id === ref) ?? plate.layers.find((l) => l.name === ref);
  if (!found) {
    const names = plate.layers.map((l) => `"${l.name}"`).join(", ");
    throw new AgentError("bad-request", `There is no layer "${ref}". The layers are ${names}.`);
  }
  return found.id;
}

/** A set of cells as a stencil the size of the canvas. */
function stencil(cells: CellSet, plate: Plate): Uint8Array {
  const { width, height } = plate;
  if (cells instanceof Uint8Array) {
    if (cells.length !== width * height) {
      throw new AgentError(
        "bad-request",
        `A stencil must be ${width * height} cells, the size of the canvas, and this is ${cells.length}.`,
      );
    }
    return cells.slice();
  }
  const mask = new Uint8Array(width * height);
  const set = (x: number, y: number) => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx >= 0 && cy >= 0 && cx < width && cy < height) mask[cy * width + cx] = 1;
  };
  if (Array.isArray(cells)) {
    for (const point of cells as readonly Point[]) set(point.x, point.y);
  } else {
    const rect = cells as Rect;
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) set(x, y);
    }
  }
  return mask;
}

/** What a script was given to run with, and what it said. */
export interface ScriptRun {
  scope: ScriptScope;
  logs: string[];
}

function say(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Build the names a script runs with, over a store. */
export function createScope(
  store: EditorStore,
  options: { label: string; allowDestructive?: boolean; args?: unknown },
): ScriptRun {
  const guarded = guardStore(store, options.allowDestructive === true);
  const logs: string[] = [];
  const now = () => store.getState();

  const scope: ScriptScope = {
    store: guarded,
    get state() {
      return now();
    },
    get plate() {
      return now().plate;
    },
    get brush() {
      const { char, fg, bg, attrs } = now().brush;
      return { char, fg, bg, attrs };
    },
    get composite() {
      return store.composited();
    },
    core,
    args: options.args,

    edit(run, editOptions = {}) {
      store.commitFloating();
      const { plate, selection } = now();
      const ctx: PaintContext = {
        plate,
        layerId: editOptions.layer ? resolveLayer(plate, editOptions.layer) : plate.activeLayerId,
        selection: editOptions.clip === false ? null : selection,
      };
      const tx = store.transaction();
      try {
        run(tx, ctx, (x, y, cell) => paint.paintCell(tx, ctx, x, y, cell));
      } catch (error) {
        // Writes go to the grid as they happen: a throw half-way would
        // leave cells changed that no step accounts for.
        tx.revert();
        throw error;
      }
      return store.commit(tx, options.label);
    },

    group(run) {
      store.group(options.label, run);
    },

    layer(name, layerOptions = {}) {
      const existing = now().plate.layers.find((l) => l.name === name);
      if (existing) return existing.id;
      const active = now().plate.activeLayerId;
      let made = "";
      store.group(options.label, () => {
        store.addLayer();
        made = now().plate.activeLayerId;
        store.renameLayer(made, name);
        if (layerOptions.top) store.moveLayer(made, now().plate.layers.length - 1);
        store.selectLayer(active);
      });
      return made;
    },

    cell(x, y, layer) {
      const { plate } = now();
      const source = layer
        ? plates.findLayer(plate, resolveLayer(plate, layer))!.grid
        : store.composited();
      return grid.getCell(source, Math.floor(x), Math.floor(y));
    },

    color(hex) {
      const color = colors.directFromHex(hex);
      if (color === null) throw new AgentError("bad-request", `"${hex}" is not a color.`);
      return color;
    },

    select(cells) {
      const { plate } = now();
      guarded.setSelection(
        cells === null
          ? null
          : selections.selectionFromMask(stencil(cells, plate), plate.width, plate.height),
      );
    },

    mask(layer, cells) {
      const { plate } = now();
      const id = resolveLayer(plate, layer);
      if (cells === null) {
        store.clearLayerMask(id);
        return;
      }
      // The store masks a layer to the selection, and lets the selection
      // go as it does. So the cells are selected for the moment it takes,
      // and whatever was selected before is put back after.
      const before = now().selection;
      store.setSelection(
        selections.selectionFromMask(stencil(cells, plate), plate.width, plate.height),
      );
      store.maskFromSelection(id);
      store.setSelection(before);
    },

    stroke(points, strokeOptions = {}) {
      const first = points[0];
      const last = points.at(-1);
      if (!first || !last) return;
      const before = now().tool;
      if (strokeOptions.tool) store.setTool(strokeOptions.tool);
      const info = (point: Point): PointerInfo => {
        const state = now();
        const metrics = measureCell(state.plate.font);
        const at = splines.cellToView(point, gridView(metrics, state.viewport));
        return {
          cell: { x: Math.floor(point.x), y: Math.floor(point.y) },
          px: at.x,
          py: at.y,
          button: strokeOptions.button ?? 0,
          shiftKey: strokeOptions.shift === true,
          altKey: strokeOptions.alt === true,
          accelKey: strokeOptions.accel === true,
          spaceKey: false,
          metrics,
        };
      };
      pointerDown(store, info(first));
      for (const point of points.slice(1)) pointerMove(store, info(point));
      pointerUp(store, info(last));
      if (strokeOptions.tool && now().tool !== before) store.setTool(before);
    },

    log(...values) {
      logs.push(values.map(say).join(" "));
    },
  };
  return { scope, logs };
}

/**
 * Compile a script: the body of an async function, with the scope's
 * names in reach.
 *
 * `with` is what makes the names live. A function's parameters would be
 * copied once, and `plate` would then be the plate from before the
 * script's first structural change for the rest of its run.
 */
export function compileScript(code: string): (scope: ScriptScope) => Promise<unknown> {
  let compiled: (scope: ScriptScope) => Promise<unknown>;
  try {
    compiled = new Function(
      "__scope",
      `with (__scope) { return (async () => {\n${code}\n})(); }`,
    ) as (scope: ScriptScope) => Promise<unknown>;
  } catch (error) {
    throw new AgentError(
      "script",
      `The script could not be read: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return compiled;
}
