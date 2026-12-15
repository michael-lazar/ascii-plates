/**
 * A layer is a grid plus a stencil.
 *
 * Transparency is inherent to the grid: a cell with no grapheme, or with
 * a space that shows nothing, lets the grapheme below show through, and a
 * background of COLOR_INHERIT lets the background below show through. The optional mask is a separate,
 * non-destructive stencil -- masked-out cells are skipped at composite time
 * without erasing what they hold.
 */

import { COLOR_INHERIT, type ColorRef } from "@/core/colors";
import {
  ATTR_NONE,
  attrsOf,
  type Cell,
  type CellAttrs,
  cellIndex,
  cloneGrid,
  coversGlyph,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  inBounds,
  resizeGrid,
} from "@/core/grid";

export type LayerId = string;

export interface Layer {
  readonly id: LayerId;
  name: string;
  visible: boolean;
  locked: boolean;
  grid: Grid;
  /** Row-major 0/1 stencil, or null when the layer is unmasked. */
  mask: Uint8Array | null;
  /** Hide the stencil's effect without discarding it. */
  maskEnabled: boolean;
}

let nextLayerSeq = 1;

/** Ids only need to be unique within a document; a counter is enough. */
export function newLayerId(): LayerId {
  return `layer-${nextLayerSeq++}`;
}

/** Reset the id counter. Test-only, so ids are deterministic per case. */
export function resetLayerIds(): void {
  nextLayerSeq = 1;
}

export function createLayer(width: number, height: number, name: string): Layer {
  return {
    id: newLayerId(),
    name,
    visible: true,
    locked: false,
    grid: createGrid(width, height),
    mask: null,
    maskEnabled: true,
  };
}

export function cloneLayer(layer: Layer): Layer {
  return {
    ...layer,
    grid: cloneGrid(layer.grid),
    mask: layer.mask ? layer.mask.slice() : null,
  };
}

/** True when the layer's stencil lets this cell through. */
export function maskAllows(layer: Layer, x: number, y: number): boolean {
  if (!layer.mask || !layer.maskEnabled) return true;
  if (!inBounds(layer.grid, x, y)) return false;
  return layer.mask[cellIndex(layer.grid, x, y)] !== 0;
}

export function resizeLayer(layer: Layer, width: number, height: number): Layer {
  const grid = resizeGrid(layer.grid, width, height);
  let mask: Uint8Array | null = null;
  if (layer.mask) {
    mask = new Uint8Array(width * height);
    const copyW = Math.min(width, layer.grid.width);
    const copyH = Math.min(height, layer.grid.height);
    for (let y = 0; y < copyH; y++) {
      for (let x = 0; x < copyW; x++) {
        mask[y * width + x] = layer.mask[y * layer.grid.width + x]!;
      }
    }
  }
  return { ...layer, grid, mask };
}

/**
 * Flatten a stack of layers into one opaque cell.
 *
 * Grapheme and background resolve independently and top-down, so an emoji
 * on an upper layer can sit over a background painted on a lower one. The
 * foreground always travels with the grapheme that won. A plain space
 * wins nothing: it is a gap, not a glyph (see `coversGlyph`).
 *
 * `hidesGlyph` passes over a layer's grapheme here without passing over
 * its background, for a glyph that is not to be shown whole.
 */
export function compositeCell(
  layers: readonly Layer[],
  x: number,
  y: number,
  defaults: { fg: ColorRef; bg: ColorRef },
  hidesGlyph?: (layer: Layer, x: number, y: number) => boolean,
): Cell {
  let char: string | null = null;
  let fg: ColorRef = COLOR_INHERIT;
  let attrs: CellAttrs = ATTR_NONE;
  let bg: ColorRef | null = null;

  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]!;
    if (!layer.visible) continue;
    if (!maskAllows(layer, x, y)) continue;

    const cell = getCell(layer.grid, x, y);
    if (
      char === null &&
      coversGlyph(cell.char, attrsOf(cell), cell.bg) &&
      !hidesGlyph?.(layer, x, y)
    ) {
      char = cell.char;
      fg = cell.fg;
      // The attributes are the grapheme's, so they come from whichever layer's
      // grapheme shows: a bare cell above cannot change the one below.
      attrs = attrsOf(cell);
    }
    if (bg === null && cell.bg !== COLOR_INHERIT) {
      bg = cell.bg;
    }
    if (char !== null && bg !== null) break;
  }

  return {
    char: char ?? EMPTY,
    fg: fg === COLOR_INHERIT ? defaults.fg : fg,
    bg: bg === null || bg === COLOR_INHERIT ? defaults.bg : bg,
    ...(attrs === ATTR_NONE ? {} : { attrs }),
  };
}
