/**
 * Structural operations on a plate.
 *
 * These rewrite grids or the layer list wholesale, so they are recorded as
 * snapshots rather than cell patches. Each returns a new plate.
 */

import type { Rect } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import {
  type Cell,
  cellWidth,
  copyRegion,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { commitSnapshot, type History } from "@/core/history";
import {
  cloneLayer,
  createLayer,
  type Layer,
  type LayerId,
  newLayerId,
  resizeLayer,
} from "@/core/layer";
import {
  BACKGROUND_LAYER_ID,
  findLayer,
  layerIndex,
  MAX_WIDTH,
  MIN_DIMENSION,
  maxHeightFor,
  type Plate,
} from "@/core/plate";
import { translateReference } from "@/core/reference";
import { translateSpline } from "@/core/spline";
import { withAmbiguousWidth } from "@/core/unicode";

/** A whole number of columns or rows, kept between one and `max`. */
export function clampDimension(value: number, max: number): number {
  if (!Number.isFinite(value)) return MIN_DIMENSION;
  return Math.min(max, Math.max(MIN_DIMENSION, Math.round(value)));
}

/**
 * A canvas size kept within the limits: each side between one and its
 * most, and the rows cut back until the whole is no more than
 * MAX_CELLS. The columns are kept, as the side a picture is read across.
 */
export function clampSize(width: number, height: number): { width: number; height: number } {
  const w = clampDimension(width, MAX_WIDTH);
  return { width: w, height: clampDimension(height, maxHeightFor(w)) };
}

/**
 * Keep the margin from collapsing the plate or escaping its edges.
 * A centred border needs two columns and two rows to draw, so the margin can
 * never eat more than that leaves.
 */
function clampInset(plate: Plate): void {
  const { inset } = plate.frame;
  inset.x = Math.max(0, Math.min(inset.x, Math.floor(Math.max(0, plate.width - 2) / 2)));
  inset.y = Math.max(0, Math.min(inset.y, Math.floor(Math.max(0, plate.height - 2) / 2)));
}

/** Resize the canvas, anchoring existing art at the top-left. */
export function resizePlate(history: History, plate: Plate, width: number, height: number): Plate {
  const { width: w, height: h } = clampSize(width, height);
  if (w === plate.width && h === plate.height) return plate;

  return commitSnapshot(history, plate, "Resize canvas", (draft) => {
    draft.width = w;
    draft.height = h;
    draft.layers = draft.layers.map((layer) => resizeLayer(layer, w, h));
    clampInset(draft);
  });
}

/** Crop every layer to a rectangle, which becomes the new canvas. */
export function cropPlate(history: History, plate: Plate, rect: Rect): Plate {
  const { width: w, height: h } = clampSize(rect.width, rect.height);

  return commitSnapshot(
    history,
    plate,
    "Crop",
    (draft) => {
      draft.width = w;
      draft.height = h;
      draft.layers = draft.layers.map((layer) => ({
        ...layer,
        grid: copyRegion(layer.grid, rect.x, rect.y, w, h),
        mask: cropMask(layer, rect, w, h),
      }));
      // The guides go with the art: a crop moves the origin, so a
      // construction line stays where it was relative to what it was drawn
      // around. Points that end up off the plate are kept rather than
      // clamped -- a guide is not pinned to the canvas, and flattening one
      // against the new edge would destroy the curve to save nothing.
      draft.splines = plate.splines.map((spline) => translateSpline(spline, -rect.x, -rect.y));
      // And so does the picture being traced, for the same reason. It is not
      // on the history, so the step carries the shift for undo to reverse.
      draft.reference = plate.reference
        ? translateReference(plate.reference, -rect.x, -rect.y)
        : null;
      // The margin stays as it was, as it does on a resize: the border
      // keeps its distance from the new edges, whichever way they moved.
      clampInset(draft);
    },
    { x: -rect.x, y: -rect.y },
  );
}

/**
 * Carry a layer's stencil across a crop.
 *
 * Cells the crop brings in from outside the old grid come in open. A
 * stencil is a decision taken about the art that was there; ground added
 * beside it was never part of that decision, and a zero-filled array would
 * mean paint laid on the new strip did nothing at all, with nothing on
 * screen saying why.
 */
function cropMask(layer: Layer, rect: Rect, width: number, height: number): Uint8Array | null {
  if (!layer.mask) return null;
  const out = new Uint8Array(width * height).fill(1);
  for (let y = 0; y < height; y++) {
    const sy = rect.y + y;
    if (sy < 0 || sy >= layer.grid.height) continue;
    for (let x = 0; x < width; x++) {
      const sx = rect.x + x;
      if (sx < 0 || sx >= layer.grid.width) continue;
      out[y * width + x] = layer.mask[sy * layer.grid.width + sx]!;
    }
  }
  return out;
}

export function addLayer(history: History, plate: Plate, name?: string): Plate {
  return commitSnapshot(history, plate, "Add layer", (draft) => {
    const layer = createLayer(
      draft.width,
      draft.height,
      name ?? `Layer ${draft.layers.length + 1}`,
    );
    const above = layerIndex(draft, draft.activeLayerId) + 1;
    draft.layers.splice(above, 0, layer);
    draft.activeLayerId = layer.id;
  });
}

export function duplicateLayer(history: History, plate: Plate, id: LayerId): Plate {
  const index = layerIndex(plate, id);
  if (index < 0) return plate;

  return commitSnapshot(history, plate, "Duplicate layer", (draft) => {
    const source = draft.layers[index]!;
    const copy = cloneLayer(source);
    const duplicate: Layer = { ...copy, id: newLayerId(), name: `${source.name} copy` };
    draft.layers.splice(index + 1, 0, duplicate);
    draft.activeLayerId = duplicate.id;
  });
}

/** Remove a layer. A plate always keeps at least one. */
export function removeLayer(history: History, plate: Plate, id: LayerId): Plate {
  if (plate.layers.length <= 1) return plate;
  const index = layerIndex(plate, id);
  if (index < 0) return plate;

  return commitSnapshot(history, plate, "Delete layer", (draft) => {
    draft.layers.splice(index, 1);
    const next = draft.layers[Math.min(index, draft.layers.length - 1)]!;
    if (draft.activeLayerId === id) draft.activeLayerId = next.id;
  });
}

/**
 * Take away everything drawn, and keep the sheet it was drawn on.
 *
 * The layers give way to one empty one, and the guides, title and caption
 * go with them. The size, font, palette and frame stay, being the paper
 * rather than what is on it, and so do the reference image and the
 * swatches, which are kept to hand rather than drawn. A plate with nothing
 * to take away comes back as it was, and nothing is recorded.
 */
export function clearPlate(history: History, plate: Plate): Plate {
  if (isClear(plate)) return plate;
  return commitSnapshot(history, plate, "Clear canvas", (draft) => {
    const layer = createLayer(plate.width, plate.height, "Layer 1");
    draft.layers = [layer];
    draft.activeLayerId = layer.id;
    draft.splines = [];
    draft.title = { text: "" };
    draft.caption = { text: "" };
  });
}

function isClear(plate: Plate): boolean {
  if (plate.layers.length !== 1) return false;
  if (plate.splines.length > 0 || plate.title.text !== "" || plate.caption.text !== "") {
    return false;
  }
  const layer = plate.layers[0]!;
  if (layer.mask || !layer.visible || layer.locked) return false;
  const { chars, fg, bg, attrs } = layer.grid;
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== EMPTY || fg[i] !== COLOR_INHERIT || bg[i] !== COLOR_INHERIT || attrs[i]) {
      return false;
    }
  }
  return true;
}

/** Move a layer within the stack. Index 0 is the bottom. */
export function moveLayer(history: History, plate: Plate, id: LayerId, toIndex: number): Plate {
  const from = layerIndex(plate, id);
  const to = Math.max(0, Math.min(plate.layers.length - 1, toIndex));
  if (from < 0 || from === to) return plate;

  return commitSnapshot(history, plate, "Reorder layer", (draft) => {
    const [layer] = draft.layers.splice(from, 1);
    draft.layers.splice(to, 0, layer!);
  });
}

/**
 * Merge a layer into the one beneath it.
 * The upper layer's cells win wherever it has a grapheme or a background.
 */
export function mergeLayerDown(history: History, plate: Plate, id: LayerId): Plate {
  const index = layerIndex(plate, id);
  if (index <= 0) return plate;

  return commitSnapshot(history, plate, "Merge down", (draft) => {
    const upper = draft.layers[index]!;
    // Into a copy: the layer as it was is what undo puts back.
    const lower = cloneLayer(draft.layers[index - 1]!);
    mergeInto(lower, upper);
    draft.layers.splice(index - 1, 2, lower);
    draft.activeLayerId = lower.id;
  });
}

function mergeInto(lower: Layer, upper: Layer): void {
  const { grid } = upper;
  for (let i = 0; i < grid.chars.length; i++) {
    if (upper.mask && upper.maskEnabled && upper.mask[i] === 0) continue;

    const char = grid.chars[i]!;
    const bg = grid.bg[i]!;
    if (char === EMPTY && bg === COLOR_INHERIT) continue; // nothing painted here

    // Grapheme and background carry over independently, matching how the
    // two layers composited before the merge.
    if (char !== EMPTY) {
      lower.grid.chars[i] = char;
      lower.grid.fg[i] = grid.fg[i]!;
      lower.grid.attrs[i] = grid.attrs[i]!;
    }
    if (bg !== COLOR_INHERIT) lower.grid.bg[i] = bg;
  }
}

// Visibility, lock and name are left out of the undo stack on purpose: they
// are view-level switches that are trivial to flip back, and threading them
// through history would bury real edits under toggle noise.
export function setLayerVisible(plate: Plate, id: LayerId, visible: boolean): Plate {
  if (id === BACKGROUND_LAYER_ID) return { ...plate, backgroundVisible: visible };
  return patchLayer(plate, id, (layer) => ({ ...layer, visible }));
}

/** True when a layer -- or the Background, by its id -- is shown. */
export function isLayerVisible(plate: Plate, id: LayerId): boolean {
  if (id === BACKGROUND_LAYER_ID) return plate.backgroundVisible;
  return findLayer(plate, id)?.visible ?? false;
}

/**
 * Show one layer alone, or bring the others back.
 *
 * Nothing more than every other eye flipped at once, which is why it is
 * not a mode: the eyes themselves hold the state, and the second alt-click
 * is just the first one undone. "The others" includes the Background, since
 * seeing a layer alone means seeing it on nothing.
 */
export function soloLayer(plate: Plate, id: LayerId): Plate {
  const ids = [BACKGROUND_LAYER_ID, ...plate.layers.map((l) => l.id)];
  const alreadySolo = ids.every((other) => other === id || !isLayerVisible(plate, other));
  let next = plate;
  for (const other of ids) {
    next = setLayerVisible(next, other, alreadySolo ? true : other === id);
  }
  return next;
}

export function setLayerLocked(plate: Plate, id: LayerId, locked: boolean): Plate {
  return patchLayer(plate, id, (layer) => ({ ...layer, locked }));
}

export function renameLayer(plate: Plate, id: LayerId, name: string): Plate {
  return patchLayer(plate, id, (layer) => ({ ...layer, name }));
}

function patchLayer(plate: Plate, id: LayerId, patch: (layer: Layer) => Layer): Plate {
  const index = layerIndex(plate, id);
  if (index < 0) return plate;
  const layers = plate.layers.slice();
  layers[index] = patch(layers[index]!);
  return { ...plate, layers };
}

/**
 * Replace a layer's stencil.
 *
 * Masks are recorded as snapshots: a stencil is the size of the canvas, and
 * replacing one is a single deliberate act rather than a stroke.
 */
export function setLayerMask(
  history: History,
  plate: Plate,
  id: LayerId,
  mask: Uint8Array | null,
): Plate {
  const index = layerIndex(plate, id);
  if (index < 0) return plate;

  return commitSnapshot(history, plate, mask ? "Set mask" : "Clear mask", (draft) => {
    draft.layers[index] = { ...draft.layers[index]!, mask: mask ? mask.slice() : null };
  });
}

/** Turn a layer's stencil on or off without discarding it. */
export function setLayerMaskEnabled(plate: Plate, id: LayerId, maskEnabled: boolean): Plate {
  return patchLayer(plate, id, (layer) => ({ ...layer, maskEnabled }));
}

/** Flip which cells a stencil lets through. */
export function invertLayerMask(history: History, plate: Plate, id: LayerId): Plate {
  const layer = findLayer(plate, id);
  if (!layer?.mask) return plate;
  const inverted = Uint8Array.from(layer.mask, (v) => (v ? 0 : 1));
  return setLayerMask(history, plate, id, inverted);
}

/**
 * A grid laid out again with ambiguous characters at a new width.
 *
 * Each row is walked left to right and every grapheme put back where it
 * was. One that has become two columns wide takes the column to its right,
 * and whatever was there is lost -- counted, so the change can be weighed
 * before it is made. One that no longer fits, in the last column, is lost
 * too. One that has become narrow leaves its old right half as an empty
 * cell in the same colours, so a painted background does not lose a
 * column.
 */
export function relayAmbiguous(grid: Grid, width: 1 | 2): { grid: Grid; lost: number } {
  return withAmbiguousWidth(width, () => {
    const out = createGrid(grid.width, grid.height);
    let lost = 0;
    for (let y = 0; y < grid.height; y++) {
      let covered = -1;
      for (let x = 0; x < grid.width; x++) {
        const cell = getCell(grid, x, y);
        if (x <= covered) {
          if (cell.char !== EMPTY && cell.char !== WIDE_CONT) lost++;
          continue;
        }
        if (cell.char === WIDE_CONT) {
          const blank: Cell = { char: EMPTY, fg: cell.fg, bg: cell.bg };
          setCell(out, x, y, blank);
          continue;
        }
        if (!setCell(out, x, y, cell)) {
          lost++;
          continue;
        }
        covered = x + cellWidth(cell.char) - 1;
      }
    }
    return { grid: out, lost };
  });
}

/** How many characters on the plate's layers a change of ambiguous width would lose. */
export function ambiguousWidthLosses(plate: Plate, width: 1 | 2): number {
  if (width === plate.font.ambiguousWidth) return 0;
  return plate.layers.reduce((total, layer) => total + relayAmbiguous(layer.grid, width).lost, 0);
}

/**
 * Change how many columns ambiguous characters take, and lay every layer
 * out again to match. One undo step puts the setting and the art back
 * together.
 */
export function setAmbiguousWidth(history: History, plate: Plate, width: 1 | 2): Plate {
  if (width === plate.font.ambiguousWidth) return plate;
  const label = `Make ambiguous characters ${width === 2 ? "wide" : "narrow"}`;
  return commitSnapshot(history, plate, label, (draft) => {
    draft.font = { ...draft.font, ambiguousWidth: width };
    draft.layers = draft.layers.map((layer) => ({
      ...layer,
      grid: relayAmbiguous(layer.grid, width).grid,
    }));
  });
}
