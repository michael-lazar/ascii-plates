/**
 * Canvas renderer.
 *
 * Backgrounds are painted as runs of equal colour, then glyphs are drawn one
 * cell at a time so the grid stays exact. Everything the renderer needs is
 * passed in; it holds no state of its own, which makes the same code usable
 * for the on-screen canvas and for PNG export.
 */

import type { Rect } from "@/core/border";
import { type ColorRef, resolveColor, type Theme } from "@/core/colors";
import { cellWidth, EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import type { Selection } from "@/core/selection";
import type { CellMetrics, Viewport } from "@/render/metrics";

export interface RenderScene {
  /** The flattened plate. */
  grid: Grid;
  theme: Theme;
  metrics: CellMetrics;
  viewport: Viewport;
  selection: Selection | null;
  /**
   * Dash offset for the selection's marching ants, in pixels. The canvas
   * advances it over time; anything drawing a still frame can leave it out.
   */
  antPhase?: number;
  /** Text cursor position, or null when the canvas is not focused on a cell. */
  cursor: { x: number; y: number } | null;
  /** False during the dark half of the caret's blink. Defaults to shown. */
  cursorVisible?: boolean;
  /** Dashed guide showing where the border sits; drawn when the border is off. */
  guideRect: Rect | null;
  showGrid: boolean;
  /** Outline marking where the plate ends. */
  showCanvasEdge: boolean;
  /**
   * Workspace colour behind the plate. With one set, only the plate's own
   * extent is painted in the theme background, so the sheet reads as a
   * sheet. Null fills everything, which is what PNG export wants.
   */
  backdrop: string | null;
}

/** Width of the text caret, in CSS pixels. */
export const CARET_WIDTH = 2;

/** Colours for the editor's own chrome, kept apart from the plate palette. */
export const CHROME = {
  gridLine: "rgba(128, 128, 128, 0.25)",
  canvasEdge: "#000000",
  backdrop: "#808080",
  cursor: "#0a7cff",
  selection: "#000000",
  /** The ants alternate with this, so the outline reads on dark art too. */
  selectionAlt: "#ffffff",
  /** Wash marking the cells a gesture is about to write. */
  previewFill: "rgba(10, 124, 255, 0.16)",
  /**
   * Marks that must read over artwork of any colour -- the box showing
   * where a tool would land, and the dashed outline of a drag in
   * progress. Drawn as the difference against what is under them, which
   * for white is the inverse of it, so the mark cannot come out the same
   * colour as the thing it is drawn on.
   */
  inverse: "#ffffff",
  guide: "rgba(128, 128, 128, 0.7)",
} as const;

export interface Canvas2D {
  canvas: { width: number; height: number };
  save(): void;
  restore(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  setLineDash(segments: number[]): void;
  lineDashOffset: number;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
}

/** The inclusive range of cells that intersects the visible canvas. */
export function visibleRange(
  scene: RenderScene,
  viewWidth: number,
  viewHeight: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const { metrics, viewport, grid } = scene;
  const cw = metrics.cellWidth * viewport.zoom;
  const ch = metrics.cellHeight * viewport.zoom;
  return {
    x0: Math.max(0, Math.floor(-viewport.offsetX / cw)),
    y0: Math.max(0, Math.floor(-viewport.offsetY / ch)),
    x1: Math.min(grid.width - 1, Math.ceil((viewWidth - viewport.offsetX) / cw)),
    y1: Math.min(grid.height - 1, Math.ceil((viewHeight - viewport.offsetY) / ch)),
  };
}

export function renderScene(
  ctx: Canvas2D,
  scene: RenderScene,
  viewWidth: number,
  viewHeight: number,
): void {
  const { theme, metrics, viewport } = scene;
  const cw = metrics.cellWidth * viewport.zoom;
  const ch = metrics.cellHeight * viewport.zoom;

  ctx.save();
  if (scene.backdrop === null) {
    ctx.fillStyle = theme.defaultBg;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
  } else {
    ctx.fillStyle = scene.backdrop;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    ctx.fillStyle = theme.defaultBg;
    const [plateX, plateW] = snapSpan(viewport.offsetX, 0, scene.grid.width, cw);
    const [plateY, plateH] = snapSpan(viewport.offsetY, 0, scene.grid.height, ch);
    ctx.fillRect(plateX, plateY, plateW, plateH);
  }

  const range = visibleRange(scene, viewWidth, viewHeight);
  if (range.x1 >= range.x0 && range.y1 >= range.y0) {
    drawBackgrounds(ctx, scene, range, cw, ch);
    drawGlyphs(ctx, scene, range, cw, ch);
    if (scene.showGrid) drawGridLines(ctx, scene, range, cw, ch);
  }

  if (scene.guideRect) drawGuide(ctx, scene, scene.guideRect, cw, ch);
  if (scene.showCanvasEdge) drawCanvasEdge(ctx, scene, cw, ch);
  if (scene.selection) drawSelection(ctx, scene, cw, ch);
  if (scene.cursor && scene.cursorVisible !== false) drawCursor(ctx, scene, cw, ch);
  ctx.restore();
}

/**
 * Pixel edges of a span of cells, snapped to whole pixels.
 *
 * Cell sizes are fractional, so filling `x * cw` to `(x + 1) * cw` leaves
 * an antialiased sliver between neighbours -- visible as pale seams once
 * the canvas background is anything but the colour behind it. Rounding
 * both edges makes adjacent spans share one integer boundary, so they meet
 * exactly with nothing showing through.
 */
function snapSpan(offset: number, from: number, to: number, size: number): [number, number] {
  const start = Math.round(offset + from * size);
  return [start, Math.round(offset + to * size) - start];
}

function colorOf(color: ColorRef, theme: Theme, role: "fg" | "bg"): string {
  return resolveColor(color, theme, role);
}

/** Paint backgrounds as horizontal runs so large flat areas stay cheap. */
function drawBackgrounds(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  cw: number,
  ch: number,
): void {
  const { grid, theme, viewport } = scene;

  for (let y = range.y0; y <= range.y1; y++) {
    let runStart = range.x0;
    let runColor = colorOf(getCell(grid, range.x0, y).bg, theme, "bg");

    const flush = (endExclusive: number) => {
      if (endExclusive <= runStart) return;
      if (runColor === theme.defaultBg) return; // already painted by the clear
      const [left, width] = snapSpan(viewport.offsetX, runStart, endExclusive, cw);
      const [top, height] = snapSpan(viewport.offsetY, y, y + 1, ch);
      ctx.fillStyle = runColor;
      ctx.fillRect(left, top, width, height);
    };

    for (let x = range.x0 + 1; x <= range.x1; x++) {
      const color = colorOf(getCell(grid, x, y).bg, theme, "bg");
      if (color === runColor) continue;
      flush(x);
      runStart = x;
      runColor = color;
    }
    flush(range.x1 + 1);
  }
}

/**
 * Draw one glyph per cell, centred in its footprint.
 * A double-width grapheme is centred across both of its columns.
 */
function drawGlyphs(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  cw: number,
  ch: number,
): void {
  const { grid, theme, metrics, viewport } = scene;

  ctx.font = scaledFont(metrics.fontString, viewport.zoom);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  let activeColor = "";
  // Start one column left so a wide glyph anchored just off-screen still draws.
  const from = Math.max(0, range.x0 - 1);

  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = from; x <= range.x1; x++) {
      const cell = getCell(grid, x, y);
      if (cell.char === EMPTY || cell.char === WIDE_CONT) continue;

      const color = colorOf(cell.fg, theme, "fg");
      if (color !== activeColor) {
        ctx.fillStyle = color;
        activeColor = color;
      }

      const span = cellWidth(cell.char);
      ctx.fillText(
        cell.char,
        viewport.offsetX + (x + span / 2) * cw,
        viewport.offsetY + y * ch + metrics.baseline * viewport.zoom,
      );
    }
  }
}

/** Scale the px size inside a font string without reparsing the family. */
export function scaledFont(font: string, zoom: number): string {
  if (zoom === 1) return font;
  return font.replace(/^(\d+(?:\.\d+)?)px/, (_, size: string) => `${Number(size) * zoom}px`);
}

function drawGridLines(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  cw: number,
  ch: number,
): void {
  const { viewport, grid } = scene;
  ctx.strokeStyle = CHROME.gridLine;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.beginPath();

  const top = viewport.offsetY;
  const bottom = viewport.offsetY + grid.height * ch;
  for (let x = range.x0; x <= range.x1 + 1; x++) {
    const px = Math.round(viewport.offsetX + x * cw) + 0.5;
    ctx.moveTo(px, top);
    ctx.lineTo(px, bottom);
  }

  const left = viewport.offsetX;
  const right = viewport.offsetX + grid.width * cw;
  for (let y = range.y0; y <= range.y1 + 1; y++) {
    const py = Math.round(viewport.offsetY + y * ch) + 0.5;
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
  }
  ctx.stroke();
}

function drawCanvasEdge(ctx: Canvas2D, scene: RenderScene, cw: number, ch: number): void {
  const { viewport, grid } = scene;
  ctx.strokeStyle = CHROME.canvasEdge;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.strokeRect(
    Math.round(viewport.offsetX) + 0.5,
    Math.round(viewport.offsetY) + 0.5,
    Math.round(grid.width * cw),
    Math.round(grid.height * ch),
  );
}

/** Dashed outline showing where the border sits when it is not drawn. */
function drawGuide(ctx: Canvas2D, scene: RenderScene, rect: Rect, cw: number, ch: number): void {
  const { viewport } = scene;
  ctx.strokeStyle = CHROME.guide;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(
    Math.round(viewport.offsetX + rect.x * cw) + 0.5,
    Math.round(viewport.offsetY + rect.y * ch) + 0.5,
    Math.round(rect.width * cw),
    Math.round(rect.height * ch),
  );
  ctx.setLineDash([]);
}

/**
 * Outline the selection by stroking only the edges where a selected cell
 * meets an unselected one, so a lasso reads as its actual shape.
 */
/**
 * Outline the selection with marching ants.
 *
 * Only the boundary is drawn -- no tint over the cells -- so the artwork's
 * own colours read true inside a selection. The outline goes down twice,
 * white then black on an offset dash, which is what makes it legible over
 * light and dark art alike and what makes it appear to crawl as the phase
 * advances.
 */
const ANT_DASH = 4;

function drawSelection(ctx: Canvas2D, scene: RenderScene, cw: number, ch: number): void {
  const selection = scene.selection!;
  const { viewport } = scene;
  const { bounds } = selection;

  const isSet = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= selection.width || y >= selection.height) return false;
    return selection.mask[y * selection.width + x] !== 0;
  };

  ctx.strokeStyle = CHROME.selection;
  ctx.beginPath();
  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      if (!isSet(x, y)) continue;
      const left = Math.round(viewport.offsetX + x * cw) + 0.5;
      const top = Math.round(viewport.offsetY + y * ch) + 0.5;
      const right = Math.round(viewport.offsetX + (x + 1) * cw) + 0.5;
      const bottom = Math.round(viewport.offsetY + (y + 1) * ch) + 0.5;

      if (!isSet(x, y - 1)) {
        ctx.moveTo(left, top);
        ctx.lineTo(right, top);
      }
      if (!isSet(x, y + 1)) {
        ctx.moveTo(left, bottom);
        ctx.lineTo(right, bottom);
      }
      if (!isSet(x - 1, y)) {
        ctx.moveTo(left, top);
        ctx.lineTo(left, bottom);
      }
      if (!isSet(x + 1, y)) {
        ctx.moveTo(right, top);
        ctx.lineTo(right, bottom);
      }
    }
  }

  ctx.lineWidth = 1;

  // The pale underlay fills the gaps the dashes leave.
  ctx.strokeStyle = CHROME.selectionAlt;
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.stroke();

  ctx.strokeStyle = CHROME.selection;
  ctx.setLineDash([ANT_DASH, ANT_DASH]);
  // Negative, so a rising phase walks the dashes forward.
  ctx.lineDashOffset = scene.antPhase ? -scene.antPhase : 0;
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

/** Box the cell under the cursor, widened when it holds a wide grapheme. */
/**
 * The text caret: a thin bar down the leading edge of the cell.
 *
 * A box around the whole cell competed with the artwork and hid the glyph
 * underneath it. A caret sits beside the cell instead, the way a text
 * cursor does, and a double-width cell still reads correctly because the
 * caret marks where the next grapheme starts.
 */
function drawCursor(ctx: Canvas2D, scene: RenderScene, cw: number, ch: number): void {
  const { x, y } = scene.cursor!;
  const { viewport } = scene;

  const left = Math.round(viewport.offsetX + x * cw);
  const [top, height] = snapSpan(viewport.offsetY, y, y + 1, ch);

  ctx.fillStyle = CHROME.cursor;
  ctx.fillRect(left, top, CARET_WIDTH, height);
}
