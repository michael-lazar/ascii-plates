/**
 * Drag previews.
 *
 * Drawn after the scene, in editor chrome colours, showing what a gesture
 * will do before it commits. Previews never touch the plate.
 */

import { COLOR_INHERIT, resolveColor, type Theme } from "@/core/colors";
import { type Cell, cellWidth, EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import { expandToNib, type NibShape, nibOffsets, strokeCells } from "@/core/nib";
import {
  canPlace,
  type PaintContext,
  type PasteMode,
  runPositions,
  stampLands,
} from "@/core/paint";
import { findLayer } from "@/core/plate";
import { type ShapeStyle, shapeRect, shapeStrokePoints } from "@/core/shapes";
import type { CellMetrics, Viewport } from "@/render/metrics";
import {
  type Canvas2D,
  CHROME,
  cellGeometry,
  fillBlockGlyph,
  scaledFont,
  snapX,
  snapY,
} from "@/render/renderer";
import type { DragState, Floating, Point } from "@/state/types";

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
  /**
   * What the scene already shows at a cell: the flattened plate.
   *
   * A preview is meant to be what the edit will leave behind, and a cell
   * that carries no colour of its own carries the one underneath it. That
   * is this. It is also how a preview glyph covers the glyph it replaces
   * rather than being drawn on top of it.
   */
  under: (x: number, y: number) => Cell;
  /** Whether a shape drag is drawing an edge or a solid. */
  shapeStyle: ShapeStyle;
  /** The nib a stroke is drawn with, in cells across. */
  toolSize: number;
  /** Which cells of that block the nib covers. */
  nibShape: NibShape;
  /**
   * How a block of cells lands on what is already there.
   *
   * Carried here because two previews show one being put down -- the
   * stamp's ghost and the block a move drag is holding -- and both have to
   * show the cells that will really arrive.
   */
  pasteMode: PasteMode;
  /**
   * Device pixels per unit, so a preview's edges are snapped against the
   * same grid the scene under it was drawn on.
   */
  pixelRatio?: number;
}

/** What a place holds when there is nothing there at all. */
const BLANK_CELL: Cell = { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT };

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

/**
 * Draw one cell as the plate would hold it once the edit lands.
 *
 * Every column it covers is repainted first, so the glyph it replaces is
 * gone rather than showing through from behind. A transparent slot is not
 * a colour of its own: it keeps whatever the composited scene already has
 * at that column, which is exactly what compositing the written cell would
 * leave there.
 */
function drawCell(ctx: Canvas2D, cell: Cell, x: number, y: number, context: PreviewContext): void {
  if (cell.char === EMPTY || cell.char === WIDE_CONT) return;
  const { theme, metrics, viewport } = context;
  const box = cellBox({ x, y }, metrics, viewport);
  const geom = cellGeometry(metrics, viewport, context.pixelRatio);
  const span = cellWidth(cell.char);

  for (let dx = 0; dx < span; dx++) {
    const under = context.under(x + dx, y);
    const bg = cell.bg === COLOR_INHERIT ? under.bg : cell.bg;
    // Snapped the way the renderer snaps its background runs, so
    // neighbouring cells meet without a seam between them.
    const [left, width] = snapX(geom, x + dx, x + dx + 1);
    const [top, height] = snapY(geom, y, y + 1);
    ctx.fillStyle = resolveColor(bg, theme, "bg");
    ctx.fillRect(left, top, width, height);
  }

  const fg = cell.fg === COLOR_INHERIT ? context.under(x, y).fg : cell.fg;
  ctx.fillStyle = resolveColor(fg, theme, "fg");
  if (fillBlockGlyph(ctx, cell.char, x, y, geom)) return;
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
 * The guideline for a shape, which runs through the middle of its cells.
 *
 * Not round the outside of them. The cells a shape writes are a coarse
 * sample of a smooth curve, and a cell stands at its own centre -- so a
 * guide drawn round the outside of the box sits half a cell clear of every
 * glyph it is meant to be describing, and reads as a second, larger shape
 * hung around the first. Through the centres it passes along the marks
 * themselves, which is what the line tool's dashed run already does.
 *
 * `inset` is that half cell on each side, in the box's own coordinates.
 */
const GUIDE_INSET = 0.5;

/** The box through the centres of the outermost cells a shape covers. */
function strokeCellGuideRect(
  ctx: Canvas2D,
  rect: { x: number; y: number; width: number; height: number },
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const origin = cellBox({ x: rect.x, y: rect.y }, metrics, viewport);
  const left = Math.round(origin.x + GUIDE_INSET * origin.w) + 0.5;
  const top = Math.round(origin.y + GUIDE_INSET * origin.h) + 0.5;
  const right = Math.round(origin.x + (rect.width - GUIDE_INSET) * origin.w) + 0.5;
  const bottom = Math.round(origin.y + (rect.height - GUIDE_INSET) * origin.h) + 0.5;
  ctx.strokeRect(left, top, right - left, bottom - top);
}

/**
 * Trace the ellipse through the centres of a run of cells.
 *
 * Half a cell in from the bounding box on every side, for the reason above:
 * the radius wanted is the one from the middle cell to the middle of the
 * outermost one, not to the far edge of it.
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
  const rx = ((rect.width - GUIDE_INSET * 2) * origin.w) / 2;
  const ry = ((rect.height - GUIDE_INSET * 2) * origin.h) / 2;
  const cx = origin.x + (rect.width * origin.w) / 2;
  const cy = origin.y + (rect.height * origin.h) / 2;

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
 * The cell the active layer holds at a place, which is what the paste
 * modes are asked about.
 *
 * The composited scene is the wrong thing to ask: `stampGrid` looks at the
 * layer it is writing to, so a cell with artwork on a layer below it is
 * still empty as far as "under" is concerned.
 */
function layerCellAt(context: PreviewContext, x: number, y: number): Cell {
  const layer = findLayer(context.paint.plate, context.paint.layerId);
  return layer ? getCell(layer.grid, x, y) : BLANK_CELL;
}

/**
 * Draw a block of cells where it would land, as it would land.
 *
 * Shared by the move drag and the stamp's ghost, which are two ways of
 * putting the same kind of block down. Every cell is run past the rule
 * that will write it: in `transparent` the blanks are skipped, in `under`
 * anything with a grapheme already beneath it is skipped -- so a block
 * dragged across artwork visibly dissolves, because that is what dropping
 * it there would do -- and in `over` the blanks land too, clearing what
 * they cover, which is drawn as the wash the eraser's preview uses, since
 * a cleared cell has no glyph to show.
 */
function drawBlock(
  ctx: Canvas2D,
  source: Grid,
  at: Point,
  context: PreviewContext,
  skip?: (x: number, y: number, cell: Cell) => boolean,
): void {
  const { metrics, viewport, pasteMode } = context;
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const cell = getCell(source, x, y);
      const dx = at.x + x;
      const dy = at.y + y;
      if (skip?.(dx, dy, cell)) continue;
      const under = layerCellAt(context, dx, dy);
      if (!stampLands(cell, under, pasteMode)) continue;

      if (cell.char === EMPTY) {
        // A blank that lands takes with it whatever it covers, which is
        // worth marking -- but only where there is something to take. Over
        // an empty place it changes nothing, and a wash there would be a
        // preview of an edit that is not going to happen.
        if (under.char === EMPTY) continue;
        const box = cellBox({ x: dx, y: dy }, metrics, viewport);
        ctx.fillStyle = CHROME.previewFill;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        continue;
      }
      drawCell(ctx, cell, dx, dy, context);
    }
  }
}

/**
 * Draw the block a move is holding.
 *
 * It was lifted off the layer when the move began and is not written back
 * until the move is committed, so this is the only thing showing it --
 * between drags as well as during one. Drawing it rather than stamping it
 * is what stops a move from ploughing a furrow through whatever it is
 * carried over.
 */
export function drawFloating(ctx: Canvas2D, floating: Floating, context: PreviewContext): void {
  const { metrics, viewport } = context;
  ctx.save();
  applyGlyphFont(ctx, metrics, viewport);
  drawBlock(ctx, floating.grid, floating.at, context);
  ctx.restore();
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
  /** Which cells of that block the nib covers. */
  nibShape: NibShape;
}

/**
 * Outline the cells a painting tool would act on.
 *
 * The canvas has no pointer cursor of its own to say where a stroke will
 * go, and with a double-width brush the answer is not even one cell wide.
 * So the nib's own silhouette is traced -- every edge of a covered cell
 * that faces a cell the nib misses -- rather than the box it is cut from.
 * A round or cross nib in a rectangle would be a cursor that promises
 * corners the stroke will not fill, which is the one thing this mark is
 * here to be right about.
 */
export function drawToolCursor(
  ctx: Canvas2D,
  cursor: ToolCursor | null,
  context: PreviewContext,
): void {
  if (!cursor) return;
  const { metrics, viewport } = context;

  // The nib's footprint, not just the cell under the pointer. The last
  // column of each row still holds a whole glyph, so a double-width brush
  // reaches one column further than the nib does.
  const offsets = nibOffsets(cursor.size, cursor.nibShape);
  const marked = new Set<string>();
  for (const offset of offsets) {
    for (let spill = 0; spill < cursor.span; spill++) {
      marked.add(`${offset.x + spill},${offset.y}`);
    }
  }

  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;

  // The glyphs themselves, so the outline is not an empty promise. Drawn
  // solid, as they will land: a half-transparent preview of a character
  // is a preview of something the plate will never show.
  if (cursor.cell) {
    applyGlyphFont(ctx, metrics, viewport);
    const covered = expandToNib([{ x: cursor.x, y: cursor.y }], cursor.size, cursor.nibShape);
    for (const spot of runPositions(context.paint, covered, context.cellFor)) {
      drawCell(ctx, spot.cell, spot.x, spot.y, context);
    }
  }

  inverted(ctx, () => {
    ctx.beginPath();
    for (const key of marked) {
      const [x, y] = key.split(",").map(Number) as [number, number];
      const box = cellBox({ x: cursor.x + x, y: cursor.y + y }, metrics, viewport);
      const left = Math.round(box.x) + 0.5;
      const top = Math.round(box.y) + 0.5;
      const right = Math.round(box.x + box.w) - 0.5;
      const bottom = Math.round(box.y + box.h) - 0.5;

      if (!marked.has(`${x},${y - 1}`)) {
        ctx.moveTo(left, top);
        ctx.lineTo(right, top);
      }
      if (!marked.has(`${x},${y + 1}`)) {
        ctx.moveTo(left, bottom);
        ctx.lineTo(right, bottom);
      }
      if (!marked.has(`${x - 1},${y}`)) {
        ctx.moveTo(left, top);
        ctx.lineTo(left, bottom);
      }
      if (!marked.has(`${x + 1},${y}`)) {
        ctx.moveTo(right, top);
        ctx.lineTo(right, bottom);
      }
    }
    ctx.stroke();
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
  const { metrics, viewport } = context;

  ctx.save();
  applyGlyphFont(ctx, metrics, viewport);
  // Skip what the stamp itself would refuse, so the ghost is not a promise
  // of cells that land outside the border or off the plate.
  drawBlock(ctx, source, at, context, (x, y, cell) => !canPlace(context.paint, x, y, cell));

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
  const { metrics, viewport } = context;
  ctx.save();
  ctx.lineWidth = 1;

  switch (drag.kind) {
    // A move holds its block on the state rather than on the drag, and it
    // is drawn whether or not a drag is in progress, so there is nothing
    // for this to add.
    case "move":
      break;

    case "line": {
      const points = strokeCells(drag.from, drag.to, context.toolSize, context.nibShape);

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
        for (const spot of runPositions(context.paint, points, context.cellFor)) {
          drawCell(ctx, spot.cell, spot.x, spot.y, context);
        }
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
      const rect = shapeRect(drag.shape, drag.from, drag.to, drag.square, drag.aspect);
      // Only what lands on the plate: the rest of a shape this big is off
      // the sheet, and the dashed outline is what shows where it runs.
      const points = shapeStrokePoints(
        drag.shape,
        context.shapeStyle,
        rect,
        context.toolSize,
        context.nibShape,
        { x: 0, y: 0, width: plate.width, height: plate.height },
      );

      if (drag.erasing) {
        // Nothing to show but which cells go, so wash them.
        ctx.fillStyle = CHROME.previewFill;
        for (const p of points) {
          const box = cellBox(p, metrics, viewport);
          ctx.fillRect(box.x, box.y, box.w, box.h);
        }
      } else {
        applyGlyphFont(ctx, metrics, viewport);
        for (const spot of runPositions(context.paint, points, context.cellFor)) {
          drawCell(ctx, spot.cell, spot.x, spot.y, context);
        }
      }

      // The shape the drag is describing, dashed, the way the line tool
      // shows its run: the glyphs are a coarse sample of it, and the
      // outline is what is actually being aimed at.
      ctx.setLineDash([3, 3]);
      inverted(ctx, () => {
        if (drag.shape === "box") strokeCellGuideRect(ctx, rect, metrics, viewport);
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
