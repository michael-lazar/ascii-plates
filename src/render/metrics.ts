/**
 * Cell geometry.
 *
 * Glyphs are positioned per cell rather than laid out as runs of text, so
 * the grid stays exact no matter what the font does with kerning, and
 * letter spacing becomes a plain adjustment to the cell width.
 */

export interface FontSpec {
  family: string;
  /** Glyph size in CSS pixels. */
  size: number;
  /** Extra width added to every cell, in pixels. May be negative. */
  letterSpacing: number;
  /** Cell height as a multiple of the font size. */
  lineHeight: number;
}

export interface CellMetrics {
  cellWidth: number;
  cellHeight: number;
  /** Baseline offset from the top of the cell. */
  baseline: number;
  /** A ready-to-assign canvas font string. */
  fontString: string;
}

export const DEFAULT_FONT: FontSpec = {
  family: "Menlo, Consolas, monospace",
  size: 16,
  letterSpacing: 0,
  lineHeight: 1.2,
};

export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 96;
export const MIN_LETTER_SPACING = -4;
export const MAX_LETTER_SPACING = 16;
export const MIN_LINE_HEIGHT = 0.6;
export const MAX_LINE_HEIGHT = 3;

export function fontString(font: FontSpec): string {
  return `${font.size}px ${font.family}`;
}

/** The glyph measured to derive the cell width; any ASCII one will do. */
const REFERENCE_GLYPH = "0";

export interface TextMeasurer {
  font: string;
  measureText(text: string): { width: number };
}

/**
 * Derive cell geometry by measuring one reference glyph.
 *
 * Falls back to a ratio of the font size when measurement is unavailable,
 * so metrics are always usable even before a canvas exists.
 */
export function measureCell(font: FontSpec, measurer?: TextMeasurer | null): CellMetrics {
  let advance = font.size * 0.6;
  if (measurer) {
    measurer.font = fontString(font);
    const measured = measurer.measureText(REFERENCE_GLYPH).width;
    if (Number.isFinite(measured) && measured > 0) advance = measured;
  }

  const cellHeight = Math.max(1, font.size * font.lineHeight);
  return {
    cellWidth: Math.max(1, advance + font.letterSpacing),
    cellHeight,
    // Sit the glyph on a baseline that leaves even room above and below.
    baseline: cellHeight / 2 + font.size * 0.35,
    fontString: fontString(font),
  };
}

export function clampFont(font: FontSpec): FontSpec {
  return {
    family: font.family,
    size: clamp(font.size, MIN_FONT_SIZE, MAX_FONT_SIZE),
    letterSpacing: clamp(font.letterSpacing, MIN_LETTER_SPACING, MAX_LETTER_SPACING),
    lineHeight: clamp(font.lineHeight, MIN_LINE_HEIGHT, MAX_LINE_HEIGHT),
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Where the viewport is looking: a scale and a top-left offset in pixels. */
export interface Viewport {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 12;

export function clampZoom(zoom: number): number {
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}

export const IDENTITY_VIEWPORT: Viewport = { zoom: 1, offsetX: 0, offsetY: 0 };

/** Pixel position of a cell's top-left corner. */
export function cellToPixel(
  x: number,
  y: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: viewport.offsetX + x * metrics.cellWidth * viewport.zoom,
    y: viewport.offsetY + y * metrics.cellHeight * viewport.zoom,
  };
}

/**
 * The cell under a pixel position. Coordinates may fall outside the grid;
 * callers decide whether to clamp or ignore.
 */
export function pixelToCell(
  px: number,
  py: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: Math.floor((px - viewport.offsetX) / (metrics.cellWidth * viewport.zoom)),
    y: Math.floor((py - viewport.offsetY) / (metrics.cellHeight * viewport.zoom)),
  };
}

/** Total pixel size of a grid at the current zoom. */
export function gridPixelSize(
  width: number,
  height: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { width: number; height: number } {
  return {
    width: width * metrics.cellWidth * viewport.zoom,
    height: height * metrics.cellHeight * viewport.zoom,
  };
}

/**
 * Zoom about a fixed pixel, keeping whatever is under it in place.
 * This is what a touchpad pinch or a ctrl-wheel should feel like.
 */
export function zoomAt(viewport: Viewport, nextZoom: number, px: number, py: number): Viewport {
  const zoom = clampZoom(nextZoom);
  const ratio = zoom / viewport.zoom;
  return {
    zoom,
    offsetX: px - (px - viewport.offsetX) * ratio,
    offsetY: py - (py - viewport.offsetY) * ratio,
  };
}

/** Centre a grid of the given cell size inside a viewport of pixel size. */
export function centerViewport(
  gridWidth: number,
  gridHeight: number,
  metrics: CellMetrics,
  zoom: number,
  viewWidth: number,
  viewHeight: number,
): Viewport {
  const size = gridPixelSize(gridWidth, gridHeight, metrics, { zoom, offsetX: 0, offsetY: 0 });
  return {
    zoom,
    offsetX: Math.round((viewWidth - size.width) / 2),
    offsetY: Math.round((viewHeight - size.height) / 2),
  };
}

/** The largest zoom at which a grid fits inside the viewport, with margin. */
export function fitZoom(
  gridWidth: number,
  gridHeight: number,
  metrics: CellMetrics,
  viewWidth: number,
  viewHeight: number,
  margin = 32,
): number {
  const usableWidth = Math.max(1, viewWidth - margin * 2);
  const usableHeight = Math.max(1, viewHeight - margin * 2);
  return clampZoom(
    Math.min(
      usableWidth / (gridWidth * metrics.cellWidth),
      usableHeight / (gridHeight * metrics.cellHeight),
    ),
  );
}
