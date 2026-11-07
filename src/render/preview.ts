/**
 * Drag previews.
 *
 * Drawn after the scene, in editor chrome colours, showing what a gesture
 * will do before it commits. Previews never touch the plate.
 */

import { COLOR_INHERIT, resolveColor, type Theme } from "@/core/colors";
import { type Cell, cellWidth, EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import { expandToNib, nibRect, strokeCells } from "@/core/nib";
import { canPlace, type PaintContext, runPositions } from "@/core/paint";
import { type ShapeStyle, shapeRect, shapeStrokePoints } from "@/core/shapes";
import type { CellMetrics, Viewport } from "@/render/metrics";
import { type Canvas2D, CHROME, scaledFont } from "@/render/renderer";
import type { DragState, Point } from "@/state/types";

/**
 * Everything a preview needs to show what an edit would actually do.
 *
 * `paint` and `cellFor` are the same pair the gesture layer passes to
 * paintRun, so a preview is laid out by the rule that writes it rather
 * than by a second guess at that rule.
 */
export interface PreviewContext {
  theme: Theme;
  metrics: CellMetrics;
  viewport: Viewport;
  paint: PaintContext;
  cellFor: (x: number, y: number) => Cell;
  /** Whether a shape drag is drawing an edge or a solid. */
  shapeStyle: ShapeStyle;
  /** The nib a stroke is drawn with, in cells across. */
  toolSize: number;
}

/** How solid a preview glyph is against the artwork behind it. */
const GHOST_ALPHA = 0.65;

/**
 * Draw a mark as the inverse of whatever it lands on.
 *
 * A preview is drawn over artwork of no known colour, and a fixed ink can
 * always be the colour of the thing beneath it. Differencing white against
 * the canvas gives 255 minus the backdrop, so the mark is always the
 * opposite of what it covers -- the one exception being a backdrop of
 * exactly mid grey, which has no opposite.
 *
 * The composite mode is put back by hand as well as by `restore`, since a
 * mode left set would invert everything drawn after it.
 */
function inverted(ctx: Canvas2D, draw: () => void): void {
  ctx.save();
  ctx.globalCompositeOperation = "difference";
  ctx.strokeStyle = CHROME.inverse;
  ctx.fillStyle = CHROME.inverse;
  draw();
  ctx.globalCompositeOperation = "source-over";
  ctx.restore();
}

/** Segments in the traced ellipse outline. Smooth enough at any zoom. */
const ELLIPSE_STEPS = 72;

/** Draw one cell's background and glyph, as the renderer would. */
function drawCell(
  ctx: Canvas2D,
  cell: Cell,
  x: number,
  y: number,
  theme: Theme,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  if (cell.char === EMPTY || cell.char === WIDE_CONT) return;
  const box = cellBox({ x, y }, metrics, viewport);
  const span = cellWidth(cell.char);

  if (cell.bg !== COLOR_INHERIT) {
    ctx.fillStyle = resolveColor(cell.bg, theme, "bg");
    ctx.fillRect(box.x, box.y, span * box.w, box.h);
  }
  ctx.fillStyle = resolveColor(cell.fg, theme, "fg");
  ctx.fillText(cell.char, box.x + (span / 2) * box.w, box.y + metrics.baseline * viewport.zoom);
}

/** Put the context into the text state the renderer uses for glyphs. */
function applyGlyphFont(ctx: Canvas2D, metrics: CellMetrics, viewport: Viewport): void {
  ctx.font = scaledFont(metrics.fontString, viewport.zoom);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
}

function cellBox(
  point: Point,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number; w: number; h: number } {
  const w = metrics.cellWidth * viewport.zoom;
  const h = metrics.cellHeight * viewport.zoom;
  return { x: viewport.offsetX + point.x * w, y: viewport.offsetY + point.y * h, w, h };
}

function strokeCellRect(
  ctx: Canvas2D,
  from: Point,
  to: Point,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const a = cellBox({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) }, metrics, viewport);
  const cols = Math.abs(to.x - from.x) + 1;
  const rows = Math.abs(to.y - from.y) + 1;
  ctx.strokeRect(
    Math.round(a.x) + 0.5,
    Math.round(a.y) + 0.5,
    Math.round(cols * a.w),
    Math.round(rows * a.h),
  );
}

/**
 * Trace the ellipse inscribed in a run of cells.
 *
 * Stepped round as a polyline rather than drawn as an arc: the renderer's
 * context is a small hand-written interface, and a path of line segments
 * is indistinguishable from an arc at this size.
 */
function strokeCellEllipse(
  ctx: Canvas2D,
  rect: { x: number; y: number; width: number; height: number },
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const origin = cellBox({ x: rect.x, y: rect.y }, metrics, viewport);
  const rx = (rect.width * origin.w) / 2;
  const ry = (rect.height * origin.h) / 2;
  const cx = origin.x + rx;
  const cy = origin.y + ry;

  ctx.beginPath();
  for (let i = 0; i <= ELLIPSE_STEPS; i++) {
    const angle = (i / ELLIPSE_STEPS) * Math.PI * 2;
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * Draw the cells a move is carrying.
 *
 * They were lifted off the layer when the drag began and are not written
 * back until it ends, so this is the only thing showing them. Drawing them
 * rather than stamping them is what stops a drag from ploughing a furrow
 * through whatever it passes over.
 */
function drawFloating(
  ctx: Canvas2D,
  drag: Extract<DragState, { kind: "move" }>,
  theme: Theme,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const { floating, at } = drag;
  for (let y = 0; y < floating.height; y++) {
    for (let x = 0; x < floating.width; x++) {
      drawCell(ctx, getCell(floating, x, y), at.x + x, at.y + y, theme, metrics, viewport);
    }
  }
}

/** Where a painting tool would land, and what it would leave there. */
export interface ToolCursor {
  x: number;
  y: number;
  /** Columns one mark covers: two for a double-width grapheme. */
  span: number;
  /** The cell that would be written, or null when the tool writes nothing. */
  cell: Cell | null;
  /** The nib, in cells across. */
  size: number;
}

/**
 * Outline the cell a painting tool would act on.
 *
 * The canvas has no pointer cursor of its own to say where a stroke will
 * go, and with a double-width brush the answer is not even one cell wide.
 * Two rectangles, pale outside and dark inside, so the box reads over
 * light and dark artwork alike.
 */
export function drawToolCursor(
  ctx: Canvas2D,
  cursor: ToolCursor | null,
  context: PreviewContext,
): void {
  if (!cursor) return;
  const { theme, metrics, viewport } = context;

  // The nib's footprint, not just the cell under the pointer. The last
  // column of it still holds a whole glyph, so a double-width brush reaches
  // one column further than the nib is wide.
  const nib = nibRect(cursor.size);
  const box = cellBox({ x: cursor.x + nib.x, y: cursor.y + nib.y }, metrics, viewport);
  const left = Math.round(box.x) + 0.5;
  const top = Math.round(box.y) + 0.5;
  const width = Math.round((nib.width + cursor.span - 1) * box.w) - 1;
  const height = Math.round(nib.height * box.h) - 1;

  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;

  // The glyphs themselves, ghosted, so the outline is not an empty promise.
  if (cursor.cell) {
    applyGlyphFont(ctx, metrics, viewport);
    ctx.globalAlpha = GHOST_ALPHA;
    const covered = expandToNib([{ x: cursor.x, y: cursor.y }], cursor.size);
    for (const spot of runPositions(context.paint, covered, context.cellFor)) {
      drawCell(ctx, spot.cell, spot.x, spot.y, theme, metrics, viewport);
    }
    ctx.globalAlpha = 1;
  }

  inverted(ctx, () => {
    ctx.strokeRect(left, top, width, height);
  });

  ctx.restore();
}

/**
 * Ghost the clipboard where the stamp tool would put it.
 *
 * The stamp writes a whole block from one click, so unlike the painting
 * tools there is no single cell to outline; the block itself is the cursor.
 */
export function drawStampPreview(
  ctx: Canvas2D,
  source: Grid,
  at: Point,
  context: PreviewContext,
): void {
  if (source.width === 0 || source.height === 0) return;
  const { theme, metrics, viewport } = context;

  ctx.save();
  applyGlyphFont(ctx, metrics, viewport);
  ctx.globalAlpha = GHOST_ALPHA;
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const cell = getCell(source, x, y);
      // Skip what the stamp itself would refuse, so the ghost is not a
      // promise of cells that land outside the border or off the plate.
      if (!canPlace(context.paint, at.x + x, at.y + y, cell)) continue;
      drawCell(ctx, cell, at.x + x, at.y + y, theme, metrics, viewport);
    }
  }
  ctx.globalAlpha = 1;

  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  inverted(ctx, () => {
    strokeCellRect(
      ctx,
      at,
      { x: at.x + source.width - 1, y: at.y + source.height - 1 },
      metrics,
      viewport,
    );
  });
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawDragPreview(
  ctx: Canvas2D,
  drag: DragState | null,
  context: PreviewContext,
): void {
  if (!drag) return;
  const { theme, metrics, viewport } = context;
  ctx.save();
  ctx.lineWidth = 1;

  switch (drag.kind) {
    case "move": {
      applyGlyphFont(ctx, metrics, viewport);
      drawFloating(ctx, drag, theme, metrics, viewport);
      break;
    }

    case "line": {
      const points = strokeCells(drag.from, drag.to, context.toolSize);

      if (drag.erasing) {
        // Nothing to show but which cells go, so wash them.
        ctx.fillStyle = CHROME.previewFill;
        for (const p of points) {
          const box = cellBox(p, metrics, viewport);
          ctx.fillRect(box.x, box.y, box.w, box.h);
        }
      } else {
        // The glyphs themselves, in the positions they will land, so the
        // stroke is judged on how it reads rather than on a wash.
        applyGlyphFont(ctx, metrics, viewport);
        ctx.globalAlpha = GHOST_ALPHA;
        for (const spot of runPositions(context.paint, points, context.cellFor)) {
          drawCell(ctx, spot.cell, spot.x, spot.y, theme, metrics, viewport);
        }
        ctx.globalAlpha = 1;
      }

      // A dashed run through the cell centres, so the true path of a
      // shallow line is readable even where the glyphs are sparse.
      ctx.setLineDash([3, 3]);
      const first = cellBox(drag.from, metrics, viewport);
      const last = cellBox(drag.to, metrics, viewport);
      inverted(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(first.x + first.w / 2, first.y + first.h / 2);
        ctx.lineTo(last.x + last.w / 2, last.y + last.h / 2);
        ctx.stroke();
      });
      break;
    }

    case "shape": {
      const { plate } = context.paint;
      const rect = shapeRect(drag.from, drag.to, drag.square, drag.aspect);
      // Only what lands on the plate: the rest of a shape this big is off
      // the sheet, and the dashed outline is what shows where it runs.
      const points = shapeStrokePoints(drag.shape, context.shapeStyle, rect, context.toolSize, {
        x: 0,
        y: 0,
        width: plate.width,
        height: plate.height,
      });

      if (drag.erasing) {
        // Nothing to show but which cells go, so wash them.
        ctx.fillStyle = CHROME.previewFill;
        for (const p of points) {
          const box = cellBox(p, metrics, viewport);
          ctx.fillRect(box.x, box.y, box.w, box.h);
        }
      } else {
        applyGlyphFont(ctx, metrics, viewport);
        ctx.globalAlpha = GHOST_ALPHA;
        for (const spot of runPositions(context.paint, points, context.cellFor)) {
          drawCell(ctx, spot.cell, spot.x, spot.y, theme, metrics, viewport);
        }
        ctx.globalAlpha = 1;
      }

      // The shape the drag is describing, dashed, the way the line tool
      // shows its run: the glyphs are a coarse sample of it, and the
      // outline is what is actually being aimed at.
      ctx.setLineDash([3, 3]);
      const far = { x: rect.x + rect.width - 1, y: rect.y + rect.height - 1 };
      inverted(ctx, () => {
        if (drag.shape === "box") strokeCellRect(ctx, rect, far, metrics, viewport);
        else strokeCellEllipse(ctx, rect, metrics, viewport);
      });
      break;
    }

    case "marquee": {
      ctx.strokeStyle = CHROME.selectionAlt;
      ctx.setLineDash([]);
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      ctx.strokeStyle = CHROME.selection;
      ctx.setLineDash([4, 4]);
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      break;
    }

    case "crop": {
      ctx.strokeStyle = CHROME.cursor;
      ctx.setLineDash([4, 2]);
      ctx.lineWidth = 2;
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      break;
    }

    case "lasso": {
      ctx.strokeStyle = CHROME.selection;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i < drag.points.length; i++) {
        const box = cellBox(drag.points[i]!, metrics, viewport);
        const x = box.x + box.w / 2;
        const y = box.y + box.h / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      // Close back to the start, which is where the fill will close it too.
      const first = drag.points[0];
      if (first && drag.points.length > 1) {
        const box = cellBox(first, metrics, viewport);
        ctx.lineTo(box.x + box.w / 2, box.y + box.h / 2);
      }
      ctx.stroke();
      break;
    }

    default:
      break;
  }

  ctx.setLineDash([]);
  ctx.restore();
}
