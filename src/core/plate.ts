/**
 * A plate: the document model.
 *
 * Layers hold the art. The border and the title/caption text are overlays
 * computed on demand rather than painted into a layer, so adjusting the
 * inset or retyping a caption never disturbs the art underneath.
 */

import {
  borderGlyphAt,
  borderInterior,
  borderRect,
  DEFAULT_BORDER_STYLE_ID,
  getBorderStyle,
  type Inset,
  type Rect,
} from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef } from "@/core/colors";
import { cellIndex, createGrid, EMPTY, type Grid, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { cloneLayer, compositeCell, createLayer, type Layer, type LayerId } from "@/core/layer";
import { type Align, alignOffset, wrapText } from "@/core/text";
import { DEFAULT_THEME_ID } from "@/core/themes";
import { graphemeWidth, toGraphemes } from "@/core/unicode";

/** A horizontal sheet, roughly the proportions of a printed plate. */
export const DEFAULT_WIDTH = 50;
export const DEFAULT_HEIGHT = 16;

export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 1000;

export interface BorderSpec {
  enabled: boolean;
  styleId: string;
  /** Distance from each canvas edge to the border line. */
  inset: Inset;
  color: ColorRef;
  background: ColorRef;
}

export interface TextBlock {
  text: string;
  align: Align;
  color: ColorRef;
  background: ColorRef;
}

export interface Plate {
  width: number;
  height: number;
  layers: Layer[];
  activeLayerId: LayerId;
  /** Canvas-wide fallbacks; COLOR_DEFAULT defers to the theme. */
  defaultFg: ColorRef;
  defaultBg: ColorRef;
  border: BorderSpec;
  title: TextBlock;
  caption: TextBlock;
  themeId: string;
}

export function createTextBlock(): TextBlock {
  return {
    text: "",
    align: "center",
    color: COLOR_DEFAULT,
    background: COLOR_INHERIT,
  };
}

export function createPlate(width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT): Plate {
  const layer = createLayer(width, height, "Layer 1");
  return {
    width,
    height,
    layers: [layer],
    activeLayerId: layer.id,
    defaultFg: COLOR_DEFAULT,
    defaultBg: COLOR_DEFAULT,
    border: {
      enabled: true,
      styleId: DEFAULT_BORDER_STYLE_ID,
      // Wider than it is tall, so the margin reads as even on a grid
      // whose cells are about half as wide as they are high.
      inset: { x: 4, y: 2 },
      color: COLOR_DEFAULT,
      background: COLOR_INHERIT,
    },
    title: createTextBlock(),
    caption: createTextBlock(),
    themeId: DEFAULT_THEME_ID,
  };
}

export function clonePlate(plate: Plate): Plate {
  return {
    ...plate,
    layers: plate.layers.map(cloneLayer),
    border: { ...plate.border, inset: { ...plate.border.inset } },
    title: { ...plate.title },
    caption: { ...plate.caption },
  };
}

export function findLayer(plate: Plate, id: LayerId): Layer | undefined {
  return plate.layers.find((l) => l.id === id);
}

export function activeLayer(plate: Plate): Layer {
  return findLayer(plate, plate.activeLayerId) ?? plate.layers[0]!;
}

export function layerIndex(plate: Plate, id: LayerId): number {
  return plate.layers.findIndex((l) => l.id === id);
}

/** The rectangle the border sits on, independent of whether it is shown. */
export function plateBorderRect(plate: Plate): Rect | null {
  return borderRect(plate.width, plate.height, plate.border.inset);
}

/**
 * The region art may occupy.
 *
 * With a border shown, that is strictly inside it: the margin around the
 * border belongs to the title and the caption, and letting a stroke stray
 * into it produces art that collides with the text. With no border there
 * is nothing to stay inside, so the whole canvas is fair game.
 */
export function drawableRect(plate: Plate): Rect {
  const whole = { x: 0, y: 0, width: plate.width, height: plate.height };
  if (!plate.border.enabled) return whole;
  const rect = plateBorderRect(plate);
  if (!rect) return whole;
  const inner = borderInterior(rect);
  return inner.width > 0 && inner.height > 0 ? inner : whole;
}

/**
 * Columns a title or caption wraps to: the border, else the whole canvas.
 * Finer control comes from typing the line breaks you want.
 */
export function textBlockWidth(plate: Plate): number {
  const rect = plateBorderRect(plate);
  return rect ? rect.width : plate.width;
}

/** The span a text block is aligned within: the border, else the whole canvas. */
function textField(plate: Plate): { x: number; width: number } {
  const rect = plateBorderRect(plate);
  return rect ? { x: rect.x, width: rect.width } : { x: 0, width: plate.width };
}

function drawBorder(plate: Plate, overlay: Grid, rect: Rect): void {
  const style = getBorderStyle(plate.border.styleId);
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const glyph = borderGlyphAt(rect, style, x, y);
      if (glyph === null) continue;
      setCell(overlay, x, y, {
        char: glyph,
        fg: plate.border.color,
        bg: plate.border.background,
      });
    }
  }
}

function drawTextBlock(
  plate: Plate,
  overlay: Grid,
  block: TextBlock,
  side: "above" | "below",
): void {
  if (block.text === "") return;

  const lines = wrapText(block.text, textBlockWidth(plate));
  if (lines.length === 0) return;

  const rect = plateBorderRect(plate);
  const field = textField(plate);

  // Stack upward from just above the border, or downward from just below it.
  const firstRow =
    side === "above"
      ? (rect ? rect.y : plate.height) - lines.length
      : rect
        ? rect.y + rect.height
        : 0;

  for (let i = 0; i < lines.length; i++) {
    const row = firstRow + i;
    if (row < 0 || row >= plate.height) continue;
    drawCenteredLine(overlay, lines[i]!, row, field, block);
  }
}

function drawCenteredLine(
  overlay: Grid,
  line: string,
  row: number,
  field: { x: number; width: number },
  block: TextBlock,
): void {
  if (line === "") return;
  const graphemes = toGraphemes(line);

  let lineWidth = 0;
  for (const g of graphemes) lineWidth += graphemeWidth(g);

  let cursor = field.x + alignOffset(lineWidth, field.width, block.align);
  for (const g of graphemes) {
    if (!setCell(overlay, cursor, row, { char: g, fg: block.color, bg: block.background })) break;
    cursor += graphemeWidth(g);
  }
}

/**
 * Paint the border and the title/caption into a fresh transparent grid.
 *
 * Cells the overlay does not draw stay transparent, so the result
 * composites cleanly on top of the layer stack.
 */
export function buildOverlay(plate: Plate): Grid {
  const overlay = createGrid(plate.width, plate.height);
  const rect = plateBorderRect(plate);
  if (plate.border.enabled && rect) drawBorder(plate, overlay, rect);
  drawTextBlock(plate, overlay, plate.title, "above");
  drawTextBlock(plate, overlay, plate.caption, "below");
  return overlay;
}

/**
 * Flatten layers and overlay into a single opaque grid.
 *
 * Every cell comes back with a concrete grapheme and a palette reference
 * that is never COLOR_INHERIT, though it may still be COLOR_DEFAULT for the
 * theme to resolve at paint time.
 */
export function compositePlate(plate: Plate): Grid {
  const out = createGrid(plate.width, plate.height);
  const defaults = { fg: plate.defaultFg, bg: plate.defaultBg };

  // Layers first. setCell keeps double-width footprints intact.
  for (let y = 0; y < plate.height; y++) {
    for (let x = 0; x < plate.width; x++) {
      const cell = compositeCell(plate.layers, x, y, defaults);
      if (cell.char === WIDE_CONT) continue; // written by its anchor
      setCell(out, x, y, cell);
    }
  }

  // Then the overlay, which draws over the art wherever it has a grapheme.
  const overlay = buildOverlay(plate);
  for (let y = 0; y < plate.height; y++) {
    for (let x = 0; x < plate.width; x++) {
      const i = cellIndex(overlay, x, y);
      const char = overlay.chars[i]!;
      if (char === EMPTY || char === WIDE_CONT) continue;
      const bg = overlay.bg[i]!;
      setCell(out, x, y, {
        char,
        fg: overlay.fg[i]!,
        bg: bg === COLOR_INHERIT ? getCell(out, x, y).bg : bg,
      });
    }
  }

  // Nothing transparent survives into a flattened plate.
  for (let i = 0; i < out.chars.length; i++) {
    if (out.fg[i] === COLOR_INHERIT) out.fg[i] = plate.defaultFg;
    if (out.bg[i] === COLOR_INHERIT) out.bg[i] = plate.defaultBg;
  }
  return out;
}
