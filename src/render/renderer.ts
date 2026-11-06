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
  /** Text cursor position, or null when the canvas is not focused on a cell. */
  cursor: { x: number; y: number } | null;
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

/** Colours for the editor's own chrome, kept apart from the plate palette. */
export const CHROME = {
  gridLine: "rgba(128, 128, 128, 0.25)",
  canvasEdge: "#000000",
  backdrop: "#808080",
  cursor: "#0a7cff",
  selection: "#0a7cff",
  selectionFill: "rgba(10, 124, 255, 0.16)",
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
    ctx.fillRect(viewport.offsetX, viewport.offsetY, scene.grid.width * cw, scene.grid.height * ch);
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
  if (scene.cursor) drawCursor(ctx, scene, cw, ch);
  ctx.restore();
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
      ctx.fillStyle = runColor;
      ctx.fillRect(
        viewport.offsetX + runStart * cw,
        viewport.offsetY + y * ch,
        (endExclusive - runStart) * cw,
        ch,
      );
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
function scaledFont(font: string, zoom: number): string {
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
function drawSelection(ctx: Canvas2D, scene: RenderScene, cw: number, ch: number): void {
  const selection = scene.selection!;
  const { viewport } = scene;
  const { bounds } = selection;

  ctx.fillStyle = CHROME.selectionFill;
  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      if (selection.mask[y * selection.width + x] === 0) continue;
      ctx.fillRect(viewport.offsetX + x * cw, viewport.offsetY + y * ch, cw, ch);
    }
  }

  ctx.strokeStyle = CHROME.selection;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.beginPath();

  const isSet = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= selection.width || y >= selection.height) return false;
    return selection.mask[y * selection.width + x] !== 0;
  };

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
  ctx.stroke();
}

/** Box the cell under the cursor, widened when it holds a wide grapheme. */
function drawCursor(ctx: Canvas2D, scene: RenderScene, cw: number, ch: number): void {
  const { x, y } = scene.cursor!;
  const { viewport, grid } = scene;
  const span = cellWidth(getCell(grid, x, y).char);

  ctx.strokeStyle = CHROME.cursor;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.strokeRect(
    Math.round(viewport.offsetX + x * cw) + 1,
    Math.round(viewport.offsetY + y * ch) + 1,
    Math.round(span * cw) - 2,
    Math.round(ch) - 2,
  );
}
