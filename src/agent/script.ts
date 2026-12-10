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
import { type EditorState, type Point, type ToolId, toolNib } from "@/state/types";
import {
  type ColorInput,
  describeShown,
  gradientColor,
  mixColors,
  type Shown,
  toHexString,
} from "./colorMath";
import { AgentError } from "./protocol";
import { createSampler, type Pixels, type ReferenceSampler } from "./referencePixels";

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
  layer?: string | undefined;
  /**
   * False to write outside the selection too. "frame" to keep inside the
   * frame's rule as well as the selection, so text cannot run over it.
   */
  clip?: boolean | "frame" | undefined;
}

export interface ShapeOptions {
  /** "outline" or "fill". The style the Box and Ellipse tools are set to when left out. */
  style?: shapes.ShapeStyle;
  /** The layer to draw on, by id or by name. The active layer when left out. */
  layer?: string;
  /** As for `edit`. */
  clip?: boolean | "frame";
}

export interface ShownOptions {
  /** Read what shows under this layer, as though it and everything above it were gone. */
  below?: string;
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
  /** Where a new layer goes: on top of the stack, or with false just above the active one. */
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
  /**
   * The id of the layer with this name, made first if there is none: on
   * top of the stack, unless `{ top: false }` asks for just above the
   * active layer. The active layer stays as it was.
   */
  layer(name: string, options?: LayerOptions): LayerId;
  /** One cell of a layer, or of the composite when no layer is named. */
  cell(x: number, y: number, layer?: string): Cell;
  /**
   * What a cell looks like on the canvas, with transparency settled: its
   * glyph, its ink and paper, the colours of its top and bottom halves,
   * and the one colour it reads as. `{ below: "Snow" }` reads what shows
   * under that layer, which is what a half block laid on it should match.
   */
  shown(x: number, y: number, options?: ShownOptions): Shown;
  /**
   * The area art goes in: inside the frame's rule, or the whole canvas
   * when there is no frame.
   */
  readonly inside: Rect;
  /**
   * Draw a box or an ellipse that fills exactly this rectangle, with the
   * brush, the nib and the shape style, as the tool would. The Ellipse
   * tool drags from the centre through a point on the curve, which is
   * hard to aim from a script; this takes the box the shape fits in.
   */
  shape(kind: shapes.ShapeKind, rect: Rect, options?: ShapeOptions): boolean;
  /** A direct color from "#rrggbb". */
  color(hex: string): number;
  /** A direct color from red, green and blue, 0-255 each. */
  rgb(r: number, g: number, b: number): number;
  /** A color as "#rrggbb", as the canvas draws it. Slots and the default are looked up. */
  hex(color: ColorInput, role?: "fg" | "bg"): string;
  /** The color `t` (0-1) of the way from `a` to `b`, as a direct color. */
  mix(a: ColorInput, b: ColorInput, t: number): number;
  /** The color `t` (0-1) of the way along evenly spaced stops, as a direct color. */
  gradient(stops: readonly ColorInput[], t: number): number;
  /**
   * The reference image, decoded, to read colours from by cell: null
   * when there is none. Needs the app, since only a page can decode a
   * picture. `await` it.
   */
  reference(): Promise<ReferenceSampler | null>;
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
            `store.${String(key)} replaces the document and its undo history. This cannot be undone. ` +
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

/** The area art goes in: inside the frame's rule, or the whole canvas without a frame. */
export function insideRect(plate: Plate): Rect {
  const whole = { x: 0, y: 0, width: plate.width, height: plate.height };
  if (!plate.frame.enabled) return whole;
  const rule = plates.plateBorderRect(plate);
  if (!rule) return whole;
  return plates.hasBorder(plate) ? border.borderInterior(rule) : rule;
}

/** A selection to edit within: the selection, kept to the frame's inside when asked. */
function editSelection(
  plate: Plate,
  selection: EditorState["selection"],
  clip: boolean | "frame" | undefined,
): EditorState["selection"] {
  if (clip === false) return null;
  if (clip !== "frame") return selection;
  const inside = stencil(insideRect(plate), plate);
  if (selection) for (let i = 0; i < inside.length; i++) inside[i]! &= selection.mask[i]!;
  // Nothing left to write in is a selection of nothing, not no selection.
  return (
    selections.selectionFromMask(inside, plate.width, plate.height) ?? {
      mask: inside,
      width: plate.width,
      height: plate.height,
      bounds: { x: 0, y: 0, width: 0, height: 0 },
    }
  );
}

/** Build the names a script runs with, over a store. */
export function createScope(
  store: EditorStore,
  options: {
    label: string;
    allowDestructive?: boolean;
    args?: unknown;
    /** Decode the reference image. Left out where nothing can, as with a file and no app. */
    referencePixels?: (() => Promise<Pixels | null>) | undefined;
  },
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
        selection: editSelection(plate, selection, editOptions.clip),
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
        if (layerOptions.top !== false) store.moveLayer(made, now().plate.layers.length - 1);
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

    shown(x, y, shownOptions = {}) {
      const { plate } = now();
      let source: Grid;
      if (shownOptions.below) {
        const id = resolveLayer(plate, shownOptions.below);
        const index = plate.layers.findIndex((l) => l.id === id);
        source = plates.compositePlate({ ...plate, layers: plate.layers.slice(0, index) });
      } else {
        source = store.composited();
      }
      return describeShown(plate, grid.getCell(source, Math.floor(x), Math.floor(y)));
    },

    get inside() {
      return insideRect(now().plate);
    },

    shape(kind, rect, shapeOptions = {}) {
      const state = now();
      const box = {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
      };
      const span = store.brushSpan();
      const points = shapes.shapeStrokePoints(
        kind,
        shapeOptions.style ?? state.shapeStyle,
        box,
        toolNib(kind, state.nib),
        { x: 0, y: 0, width: state.plate.width, height: state.plate.height },
        span,
      );
      return scope.edit(
        (tx, ctx) => {
          // The brush over what is there, so the Affects switches hold as they do for the tool.
          const target = plates.findLayer(ctx.plate, ctx.layerId)!.grid;
          paint.paintRun(tx, ctx, points, (x, y) =>
            store.brushCell(grid.getCell(target, x, y), "paint"),
          );
        },
        { layer: shapeOptions.layer, clip: shapeOptions.clip },
      );
    },

    color(hex) {
      const color = colors.directFromHex(hex);
      if (color === null) throw new AgentError("bad-request", `"${hex}" is not a color.`);
      return color;
    },

    rgb(r, g, b) {
      return colors.directColor(r, g, b);
    },

    hex(color, role = "fg") {
      return toHexString(now().plate, color, role);
    },

    mix(a, b, t) {
      return mixColors(now().plate, a, b, t);
    },

    gradient(stops, t) {
      return gradientColor(now().plate, stops, t);
    },

    async reference() {
      const { reference } = now().plate;
      if (!reference) return null;
      if (!options.referencePixels) {
        throw new AgentError(
          "unsupported",
          "Reading the reference image needs the app: open the document in Ascii Plates.",
        );
      }
      const pixels = await options.referencePixels();
      if (!pixels) {
        throw new AgentError("unsupported", "The reference image could not be read.");
      }
      return createSampler(pixels, {
        x: reference.x,
        y: reference.y,
        width: reference.width,
        height: reference.height,
      });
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
