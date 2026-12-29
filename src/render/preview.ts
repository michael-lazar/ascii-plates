/**
 * Drag previews.
 *
 * Showing what a gesture will do before it commits. The cells it would
 * write are handed to the scene to draw in place of the plate's (see
 * `previewCells`); the chrome round them is drawn after the scene, in
 * editor chrome colours. Previews never touch the plate.
 */

import type { Rect } from "@/core/border";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  defaultHex,
  grayOf,
  resolveColor,
  type Theme,
} from "@/core/colors";
import {
  CROP_HANDLE_SIZE,
  type CropBox,
  cropFrameBox,
  cropHandlePoints,
  cropView,
  framedInside,
  fullFrame,
} from "@/core/crop";
import {
  attrsOf,
  type Cell,
  cellWidth,
  EMPTY,
  type Grid,
  getCell,
  isHole,
  WIDE_CONT,
} from "@/core/grid";
import { expandToNib, lineCells, type Nib, nibOffsets } from "@/core/nib";
import {
  type FillPlan,
  type PaintContext,
  type PasteMode,
  type RunPhase,
  runPositions,
  stampLands,
} from "@/core/paint";
import { findLayer } from "@/core/plate";
import { type RulerMark, spanMiddle } from "@/core/rulerMarks";
import { pointBounds, rectFromPoints } from "@/core/selection";
import { type ShapeStyle, shapeRect, shapeStrokePoints } from "@/core/shapes";
import {
  cellToView,
  pointAt,
  SPLINE_POINT_SIZE,
  type Spline,
  type SplineGrab,
  type SplineId,
  splineAt,
  splinePolyline,
  splineTail,
} from "@/core/spline";
import { type CellMetrics, type GridView, gridView, type Viewport } from "@/render/metrics";
import {
  type Canvas2D,
  CHROME,
  cellGeometry,
  dotsInside,
  fillCheckerCell,
  fillDecorations,
  fillDots,
  fillDrawnGlyph,
  fillGlyph,
  glyphOrigin,
  hairlineX,
  hairlineY,
  isReversed,
  scaledFont,
  snapX,
  snapY,
  styledFont,
} from "@/render/renderer";
import { type DragState, type Floating, marqueeIsClick, type Point } from "@/state/types";

/**
 * Everything a preview needs to show what an edit would actually do.
 *
 * `paint` and `cellFor` are the same pair the gesture layer passes to
 * paintRun, so a preview is laid out by the rule that writes it rather
 * than by a second guess at that rule.
 */
export interface PreviewContext {
  theme: Theme;
  /** The two slots Default resolves to. */
  defaultColors: DefaultColors;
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
  /**
   * What the scene would show at a cell with the layer's own cell there
   * cleared: a write over one half of a wide glyph clears the other half,
   * and the preview shows that half gone. `plateCellCleared`, which in
   * Plaintext is cut down to its character as the scene shows it.
   */
  cleared: (x: number, y: number) => Cell;
  /** Whether a shape drag is drawing an edge or a solid. */
  shapeStyle: ShapeStyle;
  /** The nib a stroke is drawn with. */
  nib: Nib;
  /**
   * The width of the glyph the nib is measured for: two for an emoji,
   * which a nib covers in whole glyphs rather than in columns.
   */
  nibSpan: 1 | 2;
  /**
   * How a block of cells lands on what is already there.
   *
   * Carried here because the block a move drag is holding has to show the
   * cells that will really arrive.
   */
  pasteMode: PasteMode;
  /**
   * Device pixels per unit, so a preview's edges are snapped against the
   * same grid the scene under it was drawn on.
   */
  pixelRatio?: number;
  /** The backdrop the scene is drawn on, which the crop's wash is made of. */
  backdrop: string;
  /**
   * The cells on screen, inclusive. A preview that can reach the whole
   * plate -- a fill over a blank layer -- draws only these, so its cost
   * follows the window rather than the plate. Everything when absent.
   */
  visible?: { x0: number; y0: number; x1: number; y1: number };
  /** Whether the scene under it is drawn in greys, which the cells it lays down follow. */
  grayscale?: boolean;
  /**
   * Whether the scene under it is in Plaintext, which the cells it lays down
   * follow. `under` is then the plain grid the scene was drawn from.
   */
  plain?: boolean;
}

/** A cell colour as the scene under the preview draws it. */
function colorIn(context: PreviewContext, color: ColorRef, role: "fg" | "bg"): string {
  const hex = resolveColor(color, context.theme, role, context.defaultColors);
  return context.grayscale ? grayOf(hex) : hex;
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

/** Whether a cell is on the plate, rather than out on the backdrop. */
function onPlate(context: Pick<PreviewContext, "paint">, x: number, y: number): boolean {
  const { width, height } = context.paint.plate;
  return x >= 0 && x < width && y >= 0 && y < height;
}

/**
 * Draw one cell as the plate would hold it once the edit lands.
 *
 * Every column it covers is repainted first, so the glyph it replaces is
 * gone rather than showing through from behind. A transparent slot is not
 * a colour of its own: it keeps whatever the composited scene already has
 * at that column, which is exactly what compositing the written cell would
 * leave there.
 *
 * A reversed cell is filled with its ink and has its glyph cut out of it
 * in the background, as the renderer draws it. A blinking one is shown
 * lit: a preview is of what is being put down, not of when it shows.
 */
function drawCell(
  ctx: Canvas2D,
  written: Cell,
  x: number,
  y: number,
  context: PreviewContext,
): void {
  if (written.char === WIDE_CONT) return;
  // Plaintext shows a cell's character and nothing else, so a write of only a
  // background shows nothing, and a glyph lands in the default colours.
  if (context.plain && written.char === EMPTY) return;
  const cell: Cell = context.plain
    ? { char: written.char, fg: COLOR_DEFAULT, bg: COLOR_INHERIT }
    : written;
  if (cell.char === EMPTY) {
    // A bare cell still holds a background, and a stroke that only paints
    // the background over bare cells writes nothing else. Compositing lets
    // the glyph from below show through it, so that is drawn on top; with
    // no background of its own the scene already shows what it will be.
    if (cell.bg === COLOR_INHERIT) return;
    const under = context.under(x, y);
    const showing = under.char !== EMPTY && under.char !== WIDE_CONT;
    drawCell(
      ctx,
      showing ? { ...under, bg: cell.bg } : { char: " ", fg: under.fg, bg: cell.bg },
      x,
      y,
      context,
    );
    return;
  }
  const { metrics, viewport } = context;
  const geom = cellGeometry(metrics, viewport, context.pixelRatio);
  const span = cellWidth(cell.char);
  const fg = cell.fg === COLOR_INHERIT ? context.under(x, y).fg : cell.fg;
  const reversed = isReversed(cell);

  for (let dx = 0; dx < span; dx++) {
    const under = context.under(x + dx, y);
    const bg = cell.bg === COLOR_INHERIT ? under.bg : cell.bg;
    if (reversed) {
      const [left, width] = snapX(geom, x + dx, x + dx + 1);
      const [top, height] = snapY(geom, y, y + 1);
      ctx.fillStyle = colorIn(context, fg, "fg");
      ctx.fillRect(left, top, width, height);
      continue;
    }
    // Still transparent after the write: the Background is hidden and nothing
    // under this cell has a background either, so what shows is the
    // checker, and the preview draws that rather than the paper it stands
    // in for. Off the plate there is no ground to be hidden, and the
    // backdrop is left to show.
    if (bg === COLOR_INHERIT) {
      if (!onPlate(context, x + dx, y)) continue;
      const paper = defaultHex(context.theme, "bg", context.defaultColors);
      fillCheckerCell(ctx, x + dx, y, geom, context.grayscale ? grayOf(paper) : paper);
      continue;
    }
    // Snapped the way the renderer snaps its background runs, so
    // neighbouring cells meet without a seam between them.
    const [left, width] = snapX(geom, x + dx, x + dx + 1);
    const [top, height] = snapY(geom, y, y + 1);
    ctx.fillStyle = colorIn(context, bg, "bg");
    ctx.fillRect(left, top, width, height);
  }

  // Under reverse a background that is still transparent resolves to the
  // paper's colour, which is what the glyph is cut out in.
  const bg = cell.bg === COLOR_INHERIT ? context.under(x, y).bg : cell.bg;
  ctx.fillStyle = reversed ? colorIn(context, bg, "bg") : colorIn(context, fg, "fg");
  if (fillDrawnGlyph(ctx, cell.char, x, y, geom)) return;
  const style = attrsOf(cell);
  const font = ctx.font;
  ctx.font = styledFont(scaledFont(metrics.fontString, viewport.zoom), style);
  const [gx, gy] = glyphOrigin(geom, metrics, viewport.zoom, x, y, span);
  fillGlyph(ctx, cell.char, gx, gy, context.grayscale);
  ctx.font = font;
  fillDecorations(ctx, style, x, y, span, geom, metrics, viewport.zoom);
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

/** Segments in the traced ellipse outline. Smooth enough at any zoom. */
const ELLIPSE_STEPS = 72;

/**
 * Trace the ellipse through the centres of its outermost glyphs.
 *
 * Not round the outside of the cells: a cell stands at its own centre, so
 * a curve round the outside sits half a cell clear of every glyph it is
 * meant to describe. A glyph two cells wide stands a whole cell in.
 *
 * Stepped round as a polyline rather than drawn as an arc: the renderer's
 * context is a small hand-written interface, and a path of line segments
 * is indistinguishable from an arc at this size.
 */
function strokeCellEllipse(
  ctx: Canvas2D,
  rect: Rect,
  span: 1 | 2,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const origin = cellBox({ x: rect.x, y: rect.y }, metrics, viewport);
  const rx = Math.max(0, ((rect.width - span) * origin.w) / 2);
  const ry = Math.max(0, ((rect.height - 1) * origin.h) / 2);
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

/** The size tag's face: small, and in the chrome's sans rather than the plate's font. */
const SIZE_TAG_FONT = "11px system-ui, 'Segoe UI', Tahoma, sans-serif";
/** Room round the size tag's text, and its height, in pixels. */
const SIZE_TAG_PAD = 3;
const SIZE_TAG_HEIGHT = 15;

/**
 * A box's size, "5×7", tagged on its top-left corner: a shape, a marquee
 * or a lasso as it is dragged, and the crop area while the tool is in hand.
 *
 * Sat just above the box, where it covers nothing the shape is made of,
 * and tucked inside the top edge instead when the box runs too close to
 * the top of the view for it to fit. Drawn at a fixed pixel size: it is
 * chrome, and chrome does not zoom with the artwork.
 */
function drawSizeTag(
  ctx: Canvas2D,
  rect: { x: number; y: number; width: number; height: number },
  metrics: CellMetrics,
  viewport: Viewport,
  /** Further room under the tag, to clear what sits on the corner: the crop's handle. */
  clearance = 0,
): void {
  const text = `${rect.width}×${rect.height}`;
  const origin = cellBox({ x: rect.x, y: rect.y }, metrics, viewport);
  ctx.font = SIZE_TAG_FONT;
  const width = Math.ceil(ctx.measureText(text).width) + SIZE_TAG_PAD * 2;
  const left = Math.round(origin.x);
  const above = Math.round(origin.y) - SIZE_TAG_HEIGHT - 1 - clearance;
  const top = above >= 0 ? above : Math.round(origin.y) + 2 + clearance;

  ctx.fillStyle = CHROME.sizeTag;
  ctx.fillRect(left, top, width, SIZE_TAG_HEIGHT);
  ctx.fillStyle = CHROME.sizeTagText;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + SIZE_TAG_PAD, top + SIZE_TAG_HEIGHT / 2);
}

/**
 * The cell the active layer holds at a place, which is what the paste
 * modes are asked about.
 *
 * The composited scene is the wrong thing to ask: `stampGrid` looks at the
 * layer it is writing to, so a cell with artwork on a layer below it is
 * still empty as far as "under" is concerned.
 */
function layerCellAt(context: Pick<PreviewContext, "paint">, x: number, y: number): Cell {
  const layer = findLayer(context.paint.plate, context.paint.layerId);
  return layer ? getCell(layer.grid, x, y) : BLANK_CELL;
}

/**
 * Draw a block of cells where it would land, as it would land.
 *
 * What the move drag shows of the block it carries. Every cell is run
 * past the rule that will write it: in `transparent` the blanks are skipped, in `under`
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
      // Outside a lasso's shape, which lands nowhere and so shows nothing.
      if (isHole(source, x, y)) continue;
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
 * Draw what the scene cannot of the block a move is holding.
 *
 * It was lifted off the layer when the move began and is not written back
 * until the move is committed, so the preview is the only thing showing
 * it -- between drags as well as during one. Drawing it rather than
 * stamping it is what stops a move from ploughing a furrow through
 * whatever it is carried over.
 *
 * Its glyphs on the plate are drawn by the scene (see `previewCells`).
 * This draws the rest: the part hanging off the plate, where the scene
 * draws nothing and there is no art for stray ink to show against, and
 * the wash on blanks that will clear what they cover.
 */
export function drawFloating(ctx: Canvas2D, floating: Floating, context: PreviewContext): void {
  const { metrics, viewport } = context;
  ctx.save();
  applyGlyphFont(ctx, metrics, viewport);
  drawBlock(
    ctx,
    floating.grid,
    floating.at,
    context,
    (x, y, cell) => drawnByScene(cell) && onPlate(context, x, y),
  );
  ctx.restore();
}

/**
 * The dashed box round the Stamp's block where it would land, or round
 * the cells it is picking up. Drawn as the difference against the art,
 * as the shapes' boxes are, so it shows on any colour.
 */
export function drawStampOutline(ctx: Canvas2D, rect: Rect, context: PreviewContext): void {
  const { metrics, viewport } = context;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  inverted(ctx, () => {
    strokeCellRect(
      ctx,
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.width - 1, y: rect.y + rect.height - 1 },
      metrics,
      viewport,
    );
  });
  ctx.setLineDash([]);
  ctx.restore();
}

/** Where a painting tool would land, and what it would leave there. */
export interface ToolCursor {
  x: number;
  y: number;
  /** The cell that would be written, or null when the tool writes nothing. */
  cell: Cell | null;
  /** The nib that would be put down here. */
  nib: Nib;
  /** The width of the glyph the nib is measured for. */
  nibSpan: 1 | 2;
  /**
   * Whether to outline the whole of the glyph under the pointer rather
   * than the nib: the dropper's, which picks a glyph up whole.
   */
  wholeGlyph: boolean;
  /**
   * The lattice the mark would land on.
   *
   * Mid-stroke this is the stroke's own rather than a fresh one: a nib
   * dragged along lays its next glyphs in the columns the stroke has been
   * using, and an outline phased anywhere else would stand a column off
   * what arrives.
   */
  phase: RunPhase;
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
 *
 * Where the brush lays wide glyphs of its own, the silhouette is taken
 * from them rather than from the nib: a wide glyph only starts on every
 * second column, so a block of eight columns holds four of them and
 * covers eight columns, not the nine a cell-by-cell spill would draw.
 *
 * Otherwise it is the nib where the pointer is, less the cells that would
 * refuse the write, and it does not bend round what is already there. A
 * brush that keeps the character recolours a wide glyph whole from either
 * half, and Erase clears one whole, but widening the outline to say so
 * put bumps in the side of a large nib wherever its edge crossed one:
 * the preview shows what the brush will do, and the outline only where
 * it is. Erase has no preview, and is left to its rule. The dropper is
 * the exception, outlining the whole glyph it would pick up.
 */
export function drawToolCursor(
  ctx: Canvas2D,
  cursor: ToolCursor | null,
  context: PreviewContext,
): void {
  if (!cursor) return;

  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;

  const marked = new Set<string>();
  if (cursor.cell) {
    // A narrow brush is outlined within its nib: a glyph it keeps may
    // stand half outside it.
    const nib =
      cursor.nibSpan === 1
        ? new Set(nibOffsets(cursor.nib).map((offset) => `${offset.x},${offset.y}`))
        : null;
    for (const spot of toolCursorSpots(cursor, context)) {
      for (let column = 0; column < cellWidth(spot.cell.char); column++) {
        const key = `${spot.x - cursor.x + column},${spot.y - cursor.y}`;
        if (!nib || nib.has(key)) marked.add(key);
      }
    }
  } else if (cursor.wholeGlyph) {
    const char = context.under(cursor.x, cursor.y).char;
    // A right half reaches back to its glyph's left half, and a wide
    // glyph on to its right one.
    const [from, to] = char === WIDE_CONT ? [-1, 0] : [0, cellWidth(char) - 1];
    for (let column = from; column <= to; column++) marked.add(`${column},0`);
  } else {
    for (const offset of nibOffsets(cursor.nib)) marked.add(`${offset.x},${offset.y}`);
  }

  outlineCells(ctx, marked, cursor, context);
  ctx.restore();
}

/** The glyphs the tool cursor's brush would lay, and where. */
function toolCursorSpots(
  cursor: ToolCursor,
  context: Pick<PreviewContext, "paint" | "cellFor">,
): Array<{ x: number; y: number; cell: Cell }> {
  const covered = expandToNib([{ x: cursor.x, y: cursor.y }], cursor.nib, cursor.nibSpan);
  return runPositions(context.paint, covered, context.cellFor, cursor.phase);
}

/**
 * What working out the cells a preview would leave reads. The rest of a
 * PreviewContext is for drawing, which the scene does for these.
 */
export type PreviewCellContext = Pick<
  PreviewContext,
  | "paint"
  | "cellFor"
  | "under"
  | "cleared"
  | "plain"
  | "pasteMode"
  | "nib"
  | "nibSpan"
  | "shapeStyle"
  | "visible"
>;

/** Everything on its way into the plate but not in it yet. */
export interface PreviewSources {
  /** The block a move is holding. */
  floating?: Floating | null;
  /** A line or shape in flight. Any other drag lays nothing. */
  drag?: DragState | null;
  /** What a fill from the cell under the pointer would write. */
  plan?: FillPlan | null;
  /** The brush under the pointer. */
  cursor?: ToolCursor | null;
}

/**
 * The cells everything on its way into the plate would leave, as the
 * scene would hold them, keyed by `y * width + x` for the renderer's
 * overlay. Null when nothing would be laid.
 *
 * The glyphs themselves, drawn solid, as they will land: a
 * half-transparent preview of a character is a preview of something the
 * plate will never show. And drawn by the scene in place of the cells
 * they cover rather than laid over them, so the glyph a cell would lose
 * is gone, even where its ink ran past the cell's edges, and a
 * neighbour's ink that runs into the cell still shows, as it will once
 * the edit lands.
 *
 * Where they meet, the later sources win: a line, a fill or the brush is
 * written on top of a held block.
 */
export function previewCells(
  sources: PreviewSources,
  context: PreviewCellContext,
): Map<number, Cell> | null {
  const cells = new Map<number, Cell>();
  const land = (spot: { x: number; y: number; cell: Cell }) =>
    landCell(cells, spot.cell, spot.x, spot.y, context);

  if (sources.floating) floatingCells(cells, sources.floating, context);
  const { drag } = sources;
  // An erasing drag clears cells rather than laying glyphs, which the
  // preview washes instead.
  if (drag && (drag.kind === "line" || drag.kind === "shape") && !drag.erasing) {
    for (const spot of runPositions(context.paint, dragCells(drag, context)!, context.cellFor)) {
      land(spot);
    }
  }
  if (sources.plan) {
    for (const spot of rowsNear(sources.plan.spots, context.visible)) {
      if (nearScreen(spot, context.visible)) land(spot);
    }
  }
  if (sources.cursor?.cell) {
    for (const spot of toolCursorSpots(sources.cursor, context)) land(spot);
  }
  return cells.size > 0 ? cells : null;
}

/**
 * Whether the scene draws a held cell that lands on the plate: a glyph,
 * or a blank with a background of its own to show.
 */
function drawnByScene(cell: Cell): boolean {
  return cell.char !== EMPTY || cell.bg !== COLOR_INHERIT;
}

/**
 * Put the cells of a held block into an overlay, each run past the rule
 * that will write it, as drawBlock runs them. A blank with no background
 * clears what it covers and has nothing to show, so drawFloating washes it.
 */
function floatingCells(
  cells: Map<number, Cell>,
  floating: Floating,
  context: PreviewCellContext,
): void {
  const { grid, at } = floating;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const cell = getCell(grid, x, y);
      if (!drawnByScene(cell) || isHole(grid, x, y)) continue;
      const dx = at.x + x;
      const dy = at.y + y;
      if (!stampLands(cell, layerCellAt(context, dx, dy), context.pasteMode)) continue;
      landCell(cells, cell, dx, dy, context);
    }
  }
}

/**
 * Put one written cell into an overlay as the composited plate would show
 * it, the way drawCell draws one: a transparent slot keeps what is
 * underneath, and a wide glyph's second column becomes its tail. A wide
 * glyph on the layer that the write covers only half of loses its other
 * half too, as the write will take it.
 *
 * Only the plate's cells: the scene draws nothing past its edges, and a
 * key worked out from out there would wrap round onto another row.
 */
function landCell(
  cells: Map<number, Cell>,
  written: Cell,
  x: number,
  y: number,
  context: Pick<PreviewContext, "paint" | "under" | "cleared" | "plain">,
): void {
  const { width, height } = context.paint.plate;
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  if (written.char === WIDE_CONT) return;
  clearOtherHalves(cells, x, Math.min(cellWidth(written.char), width - x), y, context);
  if (context.plain && written.char === EMPTY) return;
  const cell: Cell = context.plain
    ? { char: written.char, fg: COLOR_DEFAULT, bg: COLOR_INHERIT }
    : written;
  const under = context.under(x, y);
  if (cell.char === EMPTY) {
    if (cell.bg !== COLOR_INHERIT) cells.set(y * width + x, { ...under, bg: cell.bg });
    return;
  }
  const fg = cell.fg === COLOR_INHERIT ? under.fg : cell.fg;
  const span = Math.min(cellWidth(cell.char), width - x);
  for (let dx = 0; dx < span; dx++) {
    const bg = cell.bg === COLOR_INHERIT ? context.under(x + dx, y).bg : cell.bg;
    cells.set(y * width + x + dx, dx === 0 ? { ...cell, fg, bg } : { char: WIDE_CONT, fg, bg });
  }
}

/**
 * Show the half a write leaves of a wide glyph on the layer as cleared,
 * as `setCell` clears it: the left half when the write starts on a right
 * one, the right half when it ends on a left one.
 *
 * Not where the preview has already written that column, or the one the
 * glyph was cut at, since then the glyph is gone already: a stroke over
 * both halves writes the left first, and the right half it leaves is no
 * longer a half of anything when the stroke reaches it.
 */
function clearOtherHalves(
  cells: Map<number, Cell>,
  x: number,
  span: number,
  y: number,
  context: Pick<PreviewContext, "paint" | "under" | "cleared" | "plain">,
): void {
  const grid = findLayer(context.paint.plate, context.paint.layerId)?.grid;
  if (!grid) return;
  const at = (column: number) => y * grid.width + column;
  const clear = (column: number, cut: number) => {
    if (cells.has(at(column)) || cells.has(at(cut))) return;
    const cell = context.cleared(column, y);
    cells.set(
      at(column),
      context.plain
        ? { char: cell.char, fg: COLOR_DEFAULT, bg: context.under(column, y).bg }
        : cell,
    );
  };
  if (x > 0 && grid.chars[at(x)] === WIDE_CONT) clear(x - 1, x);
  const last = x + span - 1;
  if (last + 1 < grid.width && cellWidth(grid.chars[at(last)]!) === 2) clear(last + 1, last);
}

/**
 * Trace the outside edge of a set of cells: every edge of a marked cell
 * that faces one that is not. `marked` holds "x,y" keys measured from
 * `origin`.
 *
 * Dotted, as the character picker marks the cell under the pointer: see
 * dotsAcross for why the dots are placed by pixel and filled together.
 */
function outlineCells(
  ctx: Canvas2D,
  marked: ReadonlySet<string>,
  origin: Point,
  context: PreviewContext,
): void {
  const { metrics, viewport } = context;
  const geom = cellGeometry(metrics, viewport, context.pixelRatio);
  const dots = new Set<string>();
  for (const key of marked) {
    const [x, y] = key.split(",").map(Number) as [number, number];
    // The cell's edges where its fills end, and the line just inside
    // each, so it sits within the cell.
    const [left, width] = snapX(geom, origin.x + x, origin.x + x + 1);
    const [top, height] = snapY(geom, origin.y + y, origin.y + y + 1);
    dotsInside(dots, { left, top, width, height }, geom.ratio, {
      top: !marked.has(`${x},${y - 1}`),
      bottom: !marked.has(`${x},${y + 1}`),
      left: !marked.has(`${x - 1},${y}`),
      right: !marked.has(`${x + 1},${y}`),
    });
  }
  inverted(ctx, () => {
    fillDots(ctx, dots, geom.ratio);
  });
}

/**
 * The run of a row-major list that lies within a row of the visible
 * rows, found by halving rather than by walking the rows above them.
 */
function rowsNear<T extends Point>(
  points: readonly T[],
  view: PreviewContext["visible"],
): Iterable<T> {
  if (!view) return points;
  const firstAtOrBelow = (row: number) => {
    let lo = 0;
    let hi = points.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[mid]!.y < row) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return points.slice(firstAtOrBelow(view.y0 - 1), firstAtOrBelow(view.y1 + 2));
}

/**
 * Whether a cell is on screen or just past it: a cell past each edge, and
 * two past the left, where a wide glyph can start that reaches onto the
 * screen. A preview that can reach the whole plate keeps to these, so it
 * is cut to the window without being cut at the window's edge.
 */
function nearScreen(p: Point, view: PreviewContext["visible"]): boolean {
  return (
    !view || (p.x >= view.x0 - 2 && p.x <= view.x1 + 1 && p.y >= view.y0 - 1 && p.y <= view.y1 + 1)
  );
}

/**
 * Show how far a fill from the cell under the pointer would reach: the
 * edge of its region, traced as the painting tools trace their nib. The
 * cells it would write are drawn by the scene (see `previewCells`).
 *
 * Whether a fill leaks through a gap, or stops short at a cell that only
 * looks the same, is otherwise found out by filling and undoing.
 *
 * The outline is of the region rather than of the glyphs, so a fill that
 * would change nothing -- the clicked cell already holds the brush --
 * still shows how far it reaches.
 */
export function drawFillPreview(ctx: Canvas2D, plan: FillPlan, context: PreviewContext): void {
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  // Past the edge of the screen too, so the region's outline is not
  // traced along the screen's edge where it runs on.
  const view = context.visible;
  // A wide glyph is one cell of the region but covers two columns.
  const marked = new Set<string>();
  for (const p of rowsNear(plan.region, view)) {
    if (!nearScreen(p, view)) continue;
    for (let column = 0; column < cellWidth(layerCellAt(context, p.x, p.y).char); column++) {
      marked.add(`${p.x + column},${p.y}`);
    }
  }
  outlineCells(ctx, marked, { x: 0, y: 0 }, context);
  ctx.restore();
}

/**
 * The cells a line or shape drag would write, or null for any other drag.
 *
 * Only what lands on the plate: the rest of a shape this big is off the
 * sheet, and the dashed outline is what shows where it runs.
 */
function dragCells(
  drag: DragState,
  context: Pick<PreviewContext, "paint" | "nib" | "nibSpan" | "shapeStyle">,
): Point[] | null {
  // An erasing drag clears cells rather than laying glyphs, so it is
  // measured in columns whatever the brush is loaded with.
  if (drag.kind === "line") {
    return lineCells(drag.from, drag.to, drag.run, context.nib, drag.erasing ? 1 : context.nibSpan);
  }
  if (drag.kind !== "shape") return null;
  const { plate } = context.paint;
  return shapeStrokePoints(
    drag.shape,
    context.shapeStyle,
    shapeDragRect(drag, context),
    context.nib,
    { x: 0, y: 0, width: plate.width, height: plate.height },
    drag.erasing ? 1 : context.nibSpan,
  );
}

/** The box a shape drag fills, in whole glyphs of the brush it lays. */
function shapeDragRect(
  drag: Extract<DragState, { kind: "shape" }>,
  context: Pick<PreviewContext, "nibSpan">,
): Rect {
  const span = drag.erasing ? 1 : context.nibSpan;
  return shapeRect(drag.shape, drag.from, drag.to, drag.square, drag.aspect, span);
}

/**
 * The chrome round a drag in flight. The glyphs a line or shape will set
 * down are drawn by the scene (see `previewCells`).
 */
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

    // The Stamp's box is drawn by `drawStampOutline`, which also draws it
    // round a loaded block, and a stroke with one lays it as it goes.
    case "stampGrab":
    case "stamp":
      break;

    case "line": {
      if (drag.erasing) {
        // Nothing to show but which cells go, so wash them.
        ctx.fillStyle = CHROME.previewFill;
        for (const p of dragCells(drag, context)!) {
          const box = cellBox(p, metrics, viewport);
          ctx.fillRect(box.x, box.y, box.w, box.h);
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
      ctx.setLineDash([]);
      break;
    }

    case "shape": {
      const rect = shapeDragRect(drag, context);

      if (drag.erasing) {
        // Nothing to show but which cells go, so wash them.
        ctx.fillStyle = CHROME.previewFill;
        for (const p of dragCells(drag, context)!) {
          const box = cellBox(p, metrics, viewport);
          ctx.fillRect(box.x, box.y, box.w, box.h);
        }
      }

      ctx.setLineDash([3, 3]);
      if (drag.shape === "ellipse") {
        // The curve itself, which is what is being aimed at: the glyphs
        // are a coarse sample of it, and say little about the curve.
        const span = drag.erasing ? 1 : context.nibSpan;
        inverted(ctx, () => strokeCellEllipse(ctx, rect, span, metrics, viewport));
        ctx.setLineDash([]);
        break;
      }

      // The box the shape fills, dashed round the outside of its cells.
      // It says how far the shape reaches, which the glyphs of an outline
      // leave to be guessed.
      inverted(ctx, () => {
        strokeCellRect(
          ctx,
          { x: rect.x, y: rect.y },
          { x: rect.x + rect.width - 1, y: rect.y + rect.height - 1 },
          metrics,
          viewport,
        );
      });
      ctx.setLineDash([]);
      drawSizeTag(ctx, rect, metrics, viewport);
      break;
    }

    case "marquee": {
      if (marqueeIsClick(drag)) break;
      ctx.strokeStyle = CHROME.selectionAlt;
      ctx.setLineDash([]);
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      ctx.strokeStyle = CHROME.selection;
      ctx.setLineDash([4, 4]);
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      drawSizeTag(
        ctx,
        rectFromPoints(drag.from.x, drag.from.y, drag.to.x, drag.to.y),
        metrics,
        viewport,
      );
      break;
    }

    // The crop frame stands between gestures rather than belonging to one,
    // so it is drawn from the state by `drawCropFrame` whether or not a
    // handle is in hand, and there is nothing for this to add.
    case "crop":
      break;

    case "lasso": {
      const centre = (p: { x: number; y: number }) => {
        const box = cellBox(p, metrics, viewport);
        return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      };
      const traced = drag.points.map(centre);
      const first = traced[0];
      const last = traced.at(-1);

      // What has been traced, solid and inverted as the line and shape
      // previews are, so it shows on dark art and light.
      inverted(ctx, () => {
        ctx.beginPath();
        for (const [i, p] of traced.entries()) {
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      });

      // Back to the start, which is where the fill will close it too.
      // The same line dashed, since this part is only proposed.
      if (first && last && traced.length > 1) {
        ctx.setLineDash([4, 4]);
        inverted(ctx, () => {
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(first.x, first.y);
          ctx.stroke();
        });
        ctx.setLineDash([]);
      }
      const bounds = pointBounds(drag.points);
      if (bounds) drawSizeTag(ctx, bounds, metrics, viewport);
      break;
    }

    default:
      break;
  }

  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * The crop frame: the canvas as it would be, and what that would cost.
 *
 * Three things, and each answers a different question. The wash is what
 * the crop would cut away, so the frame is judged against the art rather
 * than in the abstract; it is the backdrop's own colour, so what goes
 * fades into the surround. The outline is where the new edges fall, drawn
 * solid because this is a standing object and not a gesture in flight --
 * every drag outline but a lasso's traced path is dashed. The
 * handles say the thing can be taken hold of, which is the whole of the
 * tool's affordance, and they are drawn at a fixed pixel size: a handle is
 * chrome, and chrome does not zoom with the artwork.
 *
 * Nothing is washed outside the canvas. A frame that reaches past the
 * sheet is the sheet with room added on that side, and the scene has
 * already drawn that room as paper, under the frame's shadow
 * (`RenderScene.sheet`).
 *
 * With the plate's frame on, a second outline inside marks where the
 * frame's inside will fall on the cropped canvas, the margin keeping its
 * distance from the new edges. It is the crop edge's own line, and the
 * margin between the two is left clear: a tint there coloured the art
 * the framing is judged against. It has no handles: it is not taken hold
 * of, only judged by.
 */
export function drawCropFrame(ctx: Canvas2D, rect: Rect, context: PreviewContext): void {
  const { metrics, viewport } = context;
  const { plate } = context.paint;
  const view = cropView(metrics, viewport);
  // Snapped as the scene's own fills are, so the wash meets the paper
  // edge for edge: unsnapped, it fell short of the canvas's right and
  // bottom by up to half a dot, and its bands met on a fractional row
  // where the two soft edges let a light seam through.
  const geom = cellGeometry(metrics, viewport, context.pixelRatio);
  const snapped = (r: Rect): CropBox => {
    const [left, width] = snapX(geom, r.x, r.x + r.width);
    const [top, height] = snapY(geom, r.y, r.y + r.height);
    return { left, top, right: left + width, bottom: top + height };
  };
  const frame = snapped(rect);
  const canvas = snapped(fullFrame(plate.width, plate.height));

  ctx.save();
  ctx.setLineDash([]);

  ctx.save();
  ctx.globalAlpha = CHROME.cropShade;
  ctx.fillStyle = context.backdrop;
  for (const band of shadeBands(canvas, frame)) {
    if (band.w > 0 && band.h > 0) ctx.fillRect(band.x, band.y, band.w, band.h);
  }
  ctx.restore();

  const inside = framedInside(rect, plate);
  if (inside) strokeOutline(ctx, inside, view);
  strokeFrame(ctx, rect, view);
  drawSizeTag(ctx, rect, metrics, viewport, Math.ceil(CROP_HANDLE_SIZE / 2));
  ctx.restore();
}

/**
 * A frame's outline: the crop's edge, the reference's, and the line
 * where the plate's frame will have its inside.
 */
function strokeOutline(ctx: Canvas2D, rect: Rect, view: GridView): void {
  const frame = cropFrameBox(rect, view);
  const left = Math.round(frame.left) + 0.5;
  const top = Math.round(frame.top) + 0.5;
  const width = Math.round(frame.right - frame.left);
  const height = Math.round(frame.bottom - frame.top);

  // White under blue, the way the marching ants are drawn in two colours:
  // one ink alone can always come out the colour of what it lands on.
  ctx.strokeStyle = CHROME.selectionAlt;
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, width, height);
  ctx.strokeStyle = CHROME.frame;
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, width, height);
}

/** A frame's outline and its eight handles, which the crop and the reference share. */
function strokeFrame(ctx: Canvas2D, rect: Rect, view: GridView): void {
  strokeOutline(ctx, rect, view);

  const half = CROP_HANDLE_SIZE / 2;
  for (const point of Object.values(cropHandlePoints(rect, view))) {
    const x = Math.round(point.x - half) + 0.5;
    const y = Math.round(point.y - half) + 0.5;
    ctx.fillStyle = CHROME.selectionAlt;
    ctx.fillRect(x, y, CROP_HANDLE_SIZE, CROP_HANDLE_SIZE);
    ctx.strokeStyle = CHROME.frame;
    ctx.strokeRect(x, y, CROP_HANDLE_SIZE, CROP_HANDLE_SIZE);
  }
}

/**
 * The reference image's frame and its eight handles.
 *
 * The crop frame's outline and handles exactly, without its shade: the
 * same marks for the same gesture, so a handle is one thing in this
 * editor. Drawn only while the Reference tool is in hand -- under the
 * other tools the picture is something to trace from, and handles on it
 * would be clutter promising a drag those tools do not offer.
 */
export function drawReferenceFrame(ctx: Canvas2D, rect: Rect, context: PreviewContext): void {
  ctx.save();
  ctx.setLineDash([]);
  strokeFrame(ctx, rect, cropView(context.metrics, context.viewport));
  ctx.restore();
}

/**
 * An outline around part of the canvas, to show where something just
 * happened: what the agent bridge changed, with no pointer there to say.
 * In the colours of the crop area's frame, which is already the editor's
 * mark for "this rectangle", and with none of its handles: there is
 * nothing here to take hold of.
 */
export function drawHighlight(ctx: Canvas2D, rect: Rect, context: PreviewContext): void {
  const frame = cropFrameBox(rect, cropView(context.metrics, context.viewport));
  const left = Math.round(frame.left) + 0.5;
  const top = Math.round(frame.top) + 0.5;
  const width = Math.round(frame.right - frame.left);
  const height = Math.round(frame.bottom - frame.top);
  ctx.save();
  ctx.setLineDash([]);
  ctx.strokeStyle = CHROME.selectionAlt;
  ctx.lineWidth = 4;
  ctx.strokeRect(left, top, width, height);
  ctx.strokeStyle = CHROME.frame;
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, width, height);
  ctx.restore();
}

/**
 * The canvas with the frame taken out of it, as four bands.
 *
 * Clipped to the canvas on both counts: a frame reaching past an edge
 * shades nothing on that side, and one entirely outside the canvas shades
 * all of it.
 */
function shadeBands(
  canvas: CropBox,
  frame: CropBox,
): Array<{ x: number; y: number; w: number; h: number }> {
  const clampX = (value: number) => Math.max(canvas.left, Math.min(value, canvas.right));
  const clampY = (value: number) => Math.max(canvas.top, Math.min(value, canvas.bottom));
  const left = clampX(frame.left);
  const right = clampX(frame.right);
  const top = clampY(frame.top);
  const bottom = clampY(frame.bottom);
  const across = canvas.right - canvas.left;

  return [
    { x: canvas.left, y: canvas.top, w: across, h: top - canvas.top },
    { x: canvas.left, y: bottom, w: across, h: canvas.bottom - bottom },
    { x: canvas.left, y: top, w: left - canvas.left, h: bottom - top },
    { x: right, y: top, w: canvas.right - right, h: bottom - top },
  ];
}

/**
 * The guides, drawn over the artwork and never into it.
 *
 * This is the whole of why a spline cannot reach an export: it is drawn
 * here, in the preview layer, and `png.ts` builds a scene and never runs
 * the preview layer. There is no flag to remember to turn off.
 *
 * Two states, and the tool in hand decides which. While the Spline tool
 * is live the guides are what is being worked on, so they are drawn in
 * their own colour, given an underlay to be found by, and their control
 * points are shown. Under every other tool a guide is a line to draw
 * along: a grey hairline, no handles, nothing competing with the glyph
 * about to be placed beside it.
 */
export interface SplineChrome {
  /** The guides on the plate. */
  splines: readonly Spline[];
  /** The path being drawn, which is not on the plate yet. */
  draft: Spline | null;
  /** The one being worked on, which may be the draft. */
  activeId: SplineId | null;
  /** Which of its points is in hand, or null. */
  activePoint: number | null;
  /** True while the Spline tool is live. */
  editing: boolean;
  /** The guide being carried whole by a drag on its line, or null. */
  carried: SplineId | null;
  /**
   * Where the pointer is, in cells, or null when it is away.
   *
   * Two marks come off it: the stretch of path trailing behind it while
   * one is being drawn, and the handle lighting up under it.
   */
  pointer: Point | null;
}

export function drawSplines(ctx: Canvas2D, chrome: SplineChrome, context: PreviewContext): void {
  const all = chrome.draft ? [...chrome.splines, chrome.draft] : chrome.splines;
  if (all.length === 0) return;
  const view = gridView(context.metrics, context.viewport);

  // What the pointer is over, which is only ever asked while the tool
  // that can do anything about it is live, and not while a drag has hold
  // of something already. While a path is being drawn every press adds a
  // point, so nothing answers but its first point, once a press there
  // would close it.
  const under =
    chrome.editing && chrome.pointer && chrome.carried === null
      ? cellToView(chrome.pointer, view)
      : null;
  const hovered = !under
    ? null
    : chrome.draft
      ? closingGrip(chrome.draft, under, view)
      : splineAt(all, under.x, under.y, view);
  // The guide a press would take hold of by its line, or the one carried:
  // drawn heavier, so the reach of a hairline shows before the press.
  const held = chrome.carried ?? (hovered?.grip.kind === "curve" ? hovered.id : null);

  ctx.save();
  ctx.setLineDash([]);
  for (const spline of all) {
    strokeSpline(ctx, spline, view, chrome.editing, spline.id === held);
  }

  // The stretch the next press would add, trailing the pointer. Dashed,
  // because everything in this editor that is still being dragged is.
  if (chrome.draft && chrome.pointer) {
    strokeTail(ctx, splineTail(chrome.draft, chrome.pointer), view);
  }

  if (chrome.editing) {
    for (const spline of all) {
      const active = spline.id === chrome.activeId;
      drawSplinePoints(ctx, spline, view, active, active ? chrome.activePoint : null, {
        hovered:
          hovered?.id === spline.id && hovered.grip.kind === "point" ? hovered.grip.index : null,
      });
    }
  }
  ctx.restore();
}

/** The draft's first point, as a grip, while a press on it would close the path. */
function closingGrip(draft: Spline, under: Point, view: GridView): SplineGrab | null {
  if (draft.points.length < 3) return null;
  return pointAt(draft, under.x, under.y, view) === 0
    ? { id: draft.id, grip: { kind: "point", index: 0 } }
    : null;
}

/** The ruler marks as the canvas draws them. */
export interface RulerMarkChrome {
  marks: readonly RulerMark[];
  /** The one a drag on a ruler has in hand, by its place in `marks`, or null. */
  active: number | null;
  /** The one selected for Delete, by its place in `marks`, or null. Washed as one in hand is. */
  selected?: number | null;
  /** Whether letting go now deletes the one in hand. */
  deleting: boolean;
  /** The plate's size in cells, which a span's wash stays inside. */
  width: number;
  height: number;
  /** How much of the view to draw the lines across, in CSS pixels. */
  viewWidth: number;
  viewHeight: number;
}

/**
 * The marks and spans set on the rulers, as lines across the canvas.
 *
 * Each line runs the whole height or width of the view, out over the
 * backdrop and up to the ruler it came from, so it reads as the ruler's.
 * They are hairlines on the cell edges, where the grid's own lines go.
 * A span is its two edges; while it is dragged or selected its cells are
 * washed and its middle is dotted in, so what it covers shows as it is
 * set, and which one Delete would take.
 */
export function drawRulerMarks(
  ctx: Canvas2D,
  chrome: RulerMarkChrome,
  context: PreviewContext,
): void {
  if (chrome.marks.length === 0) return;
  const geom = cellGeometry(context.metrics, context.viewport, context.pixelRatio);
  const line = (axis: "x" | "y", edge: number) => {
    if (axis === "x") {
      const x = hairlineX(geom, edge);
      ctx.moveTo(x, 0);
      ctx.lineTo(x, chrome.viewHeight);
    } else {
      const y = hairlineY(geom, edge);
      ctx.moveTo(0, y);
      ctx.lineTo(chrome.viewWidth, y);
    }
  };

  ctx.save();
  ctx.lineWidth = 1;
  const shown = chrome.active ?? chrome.selected ?? null;
  const held = shown === null ? null : (chrome.marks[shown] ?? null);
  if (held?.kind === "span" && !chrome.deleting) {
    ctx.fillStyle = CHROME.rulerSpanWash;
    if (held.axis === "x") {
      const [left, width] = snapX(geom, held.start, held.end);
      const [top, height] = snapY(geom, 0, chrome.height);
      ctx.fillRect(left, top, width, height);
    } else {
      const [top, height] = snapY(geom, held.start, held.end);
      const [left, width] = snapX(geom, 0, chrome.width);
      ctx.fillRect(left, top, width, height);
    }
    const middle = spanMiddle(held);
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = CHROME.rulerMark;
    ctx.beginPath();
    line(held.axis, middle.at);
    if (middle.kind === "cell") line(held.axis, middle.at + 1);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  for (const [index, mark] of chrome.marks.entries()) {
    ctx.strokeStyle =
      chrome.deleting && index === chrome.active ? CHROME.rulerMarkFaded : CHROME.rulerMark;
    ctx.beginPath();
    if (mark.kind === "mark") line(mark.axis, mark.at);
    else {
      line(mark.axis, mark.start);
      line(mark.axis, mark.end);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The path trailing the pointer, dashed.
 *
 * Drawn the way the marching ants are: a pale line underneath fills the
 * gaps the dashes leave, so the trail reads over art of any colour
 * without the dashes having to be heavy.
 */
function strokeTail(ctx: Canvas2D, samples: Point[], view: GridView): void {
  if (samples.length < 2) return;
  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const at = cellToView(samples[i]!, view);
      if (i === 0) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
    }
  };

  ctx.setLineDash([]);
  ctx.strokeStyle = CHROME.splineAlt;
  ctx.lineWidth = 2;
  trace();
  ctx.stroke();

  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = CHROME.spline;
  ctx.lineWidth = 1;
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * One guide, as thin as a line can be drawn.
 *
 * A guide is something to judge a composition against, so it has to be
 * the least insistent mark on the canvas: one pixel, at every zoom. The
 * one exception is `heavy`, two pixels, for the guide the Spline tool's
 * pointer is over or carrying: a press takes the line from a few pixels
 * off it, and a hairline gives no sign of that reach until it answers. The
 * white underlay is laid down only while the tool is live -- it is what
 * makes a hairline findable over art of any colour, and it is also extra
 * weight, which is exactly what is not wanted the rest of the time.
 */
function strokeSpline(
  ctx: Canvas2D,
  spline: Spline,
  view: GridView,
  editing: boolean,
  heavy: boolean,
): void {
  const samples = splinePolyline(spline);
  if (samples.length < 2) return;

  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const at = cellToView(samples[i]!, view);
      if (i === 0) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
    }
  };

  if (editing) {
    ctx.strokeStyle = CHROME.splineAlt;
    ctx.lineWidth = heavy ? 4 : 2;
    trace();
    ctx.stroke();
  }
  ctx.strokeStyle = editing ? CHROME.spline : CHROME.splineIdle;
  ctx.lineWidth = heavy ? 2 : 1;
  trace();
  ctx.stroke();
}

/**
 * The control points, at a fixed pixel size: they are chrome, and chrome
 * does not zoom with the artwork -- the same argument the crop handles
 * are drawn by, and the same one that has them hit-tested in pixels.
 */
function drawSplinePoints(
  ctx: Canvas2D,
  spline: Spline,
  view: GridView,
  active: boolean,
  held: number | null,
  { hovered }: { hovered: number | null },
): void {
  ctx.lineWidth = 1;
  spline.points.forEach((point, index) => {
    const at = cellToView(point, view);
    const centreX = Math.round(at.x) + 0.5;
    const centreY = Math.round(at.y) + 0.5;
    // The handle under the pointer grows and fills, which is the whole of
    // what says it can be taken hold of. A handle is a small target, and
    // one that answers before it is pressed is a much larger one.
    const lit = index === hovered;
    const size = lit ? SPLINE_POINT_SIZE + 3 : SPLINE_POINT_SIZE;
    const half = size / 2;

    ctx.fillStyle = active || lit ? CHROME.spline : CHROME.splineAlt;
    ctx.strokeStyle = CHROME.spline;
    ctx.fillRect(centreX - half, centreY - half, size, size);
    ctx.strokeRect(centreX - half, centreY - half, size, size);

    // The one in hand gets a ring, which is the only mark here that says
    // "this is the thing the keyboard and the options bar are about".
    if (index === held) {
      ctx.strokeStyle = CHROME.splineAlt;
      ctx.strokeRect(centreX - half - 2, centreY - half - 2, size + 4, size + 4);
    }
  });
}
